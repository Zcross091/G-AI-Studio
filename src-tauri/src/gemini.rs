use std::collections::{HashMap, HashSet, VecDeque};
use std::sync::{Arc, Mutex as StdMutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use futures_util::StreamExt;
use serde_json::{json, Map, Value};
use tauri::{AppHandle, Emitter};
use tokio::sync::{oneshot, Mutex};

use crate::mcp::{self, McpSessionPool, SharedRobloxRelay};
use crate::models::{
    CredentialHealthInfo, FreellmapiModelInfo, GeminiStreamEvent, GeminiStreamRequest,
    McpServerConfig, QuotaUsageSnapshot, ToolCallRecord,
};
use crate::{oauth, storage};

pub struct QuotaTrackerInner {
    request_timestamps_ms: VecDeque<u64>,
    token_events: VecDeque<(u64, u64)>,
    session_prompt_tokens: u64,
    session_output_tokens: u64,
    session_thought_tokens: u64,
    total_requests: u64,
    rate_limited_count: u32,
    last_status_code: Option<u16>,
    last_error: Option<String>,
    last_updated_at: u64,
}

impl QuotaTrackerInner {
    fn new() -> Self {
        Self {
            request_timestamps_ms: VecDeque::new(),
            token_events: VecDeque::new(),
            session_prompt_tokens: 0,
            session_output_tokens: 0,
            session_thought_tokens: 0,
            total_requests: 0,
            rate_limited_count: 0,
            last_status_code: None,
            last_error: None,
            last_updated_at: 0,
        }
    }

    fn prune(&mut self, now_ms: u64) {
        let cutoff = now_ms.saturating_sub(60_000);
        while self
            .request_timestamps_ms
            .front()
            .is_some_and(|t| *t < cutoff)
        {
            self.request_timestamps_ms.pop_front();
        }
        while self
            .token_events
            .front()
            .is_some_and(|(t, _)| *t < cutoff)
        {
            self.token_events.pop_front();
        }
    }

    pub fn snapshot(&mut self) -> QuotaUsageSnapshot {
        let now_ms = now_epoch_ms();
        self.prune(now_ms);
        let tokens_last_minute = self.token_events.iter().map(|(_, n)| *n).sum();
        QuotaUsageSnapshot {
            requests_last_minute: self.request_timestamps_ms.len() as u32,
            tokens_last_minute,
            session_prompt_tokens: self.session_prompt_tokens,
            session_output_tokens: self.session_output_tokens,
            session_thought_tokens: self.session_thought_tokens,
            total_requests: self.total_requests,
            rate_limited_count: self.rate_limited_count,
            last_status_code: self.last_status_code,
            last_error: self.last_error.clone(),
            last_updated_at: self.last_updated_at,
        }
    }

    pub fn record_request(&mut self, status_code: u16, error: Option<String>) -> QuotaUsageSnapshot {
        let now_ms = now_epoch_ms();
        self.prune(now_ms);
        self.request_timestamps_ms.push_back(now_ms);
        self.total_requests = self.total_requests.saturating_add(1);
        if status_code == 429 {
            self.rate_limited_count = self.rate_limited_count.saturating_add(1);
        }
        self.last_status_code = Some(status_code);
        self.last_error = error;
        self.last_updated_at = now_ms;
        self.snapshot()
    }

    pub fn record_token_delta(
        &mut self,
        prompt_delta: u64,
        output_delta: u64,
        thought_delta: u64,
    ) -> QuotaUsageSnapshot {
        let now_ms = now_epoch_ms();
        self.prune(now_ms);
        let added = prompt_delta
            .saturating_add(output_delta)
            .saturating_add(thought_delta);
        if added > 0 {
            self.token_events.push_back((now_ms, added));
        }
        self.session_prompt_tokens = self.session_prompt_tokens.saturating_add(prompt_delta);
        self.session_output_tokens = self.session_output_tokens.saturating_add(output_delta);
        self.session_thought_tokens = self.session_thought_tokens.saturating_add(thought_delta);
        self.last_updated_at = now_ms;
        self.snapshot()
    }
}

pub type SharedQuotaTracker = Arc<StdMutex<QuotaTrackerInner>>;

pub fn new_quota_tracker() -> SharedQuotaTracker {
    Arc::new(StdMutex::new(QuotaTrackerInner::new()))
}

pub fn get_quota_snapshot(tracker: &SharedQuotaTracker) -> QuotaUsageSnapshot {
    tracker
        .lock()
        .map(|mut g| g.snapshot())
        .unwrap_or_default()
}

fn now_epoch_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn emit_quota_update(app: &AppHandle, snapshot: QuotaUsageSnapshot) {
    let _ = app.emit("gemini:quota", snapshot);
}

pub struct ActiveStreamHandle {
    pub stream_id: String,
    pub cancel_tx: oneshot::Sender<()>,
}

pub type SharedStreamHandle = Arc<Mutex<Option<ActiveStreamHandle>>>;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ToolApprovalDecision {
    AllowOnce,
    AlwaysAllow,
    Deny,
}

pub type PendingToolApprovals = Arc<Mutex<HashMap<String, oneshot::Sender<ToolApprovalDecision>>>>;

pub fn new_pending_approvals() -> PendingToolApprovals {
    Arc::new(Mutex::new(HashMap::new()))
}

enum GeminiCredential {
    ApiKey(String),
    OAuthBearer {
        token: String,
        gcp_project_id: Option<String>,
    },
}

#[derive(Clone)]
struct ToolDispatchTarget {
    server: McpServerConfig,
    tool_name: String,
    auto_allow: bool,
}

struct PendingFunctionCall {
    call_id: Option<String>,
    record_id: String,
    gemini_name: String,
    args: Value,
}

struct ExecutedToolCall {
    call_id: Option<String>,
    record_id: String,
    gemini_name: String,
    outcome: Result<String, String>,
}

struct ToolExecutionCtx<'a> {
    app: &'a AppHandle,
    stream_id: &'a str,
    session_id: &'a str,
    turn_id: &'a str,
    pending_approvals: &'a PendingToolApprovals,
    roblox_relay: &'a SharedRobloxRelay,
    mcp_servers_state: &'a Arc<StdMutex<Vec<McpServerConfig>>>,
}

#[derive(Clone, Copy)]
enum SchemaDialect {
    Gemini,
    OpenAi,
}

fn sanitize_model(model: &str) -> &str {
    match model.trim() {
        "gemini-4-hydrogen"
        | "gemini-4-neon"
        | "gemini-4-carbon"
        | "gemini-3.5-flash-lite" => model.trim(),
        _ => "gemini-4-hydrogen",
    }
}

fn sanitize_thinking_level(model: &str, level: Option<&str>) -> Option<&'static str> {
    let raw = level?.trim().to_uppercase();
    match (model, raw.as_str()) {
        ("gemini-4-hydrogen" | "gemini-4-neon", "XHIGH") => Some("XHIGH"),
        (
            "gemini-4-hydrogen" | "gemini-4-neon" | "gemini-4-carbon" | "gemini-3.5-flash-lite",
            "HIGH",
        ) => Some("HIGH"),
        (
            "gemini-4-hydrogen" | "gemini-4-neon" | "gemini-4-carbon" | "gemini-3.5-flash-lite",
            "MEDIUM",
        ) => Some("MEDIUM"),
        (
            "gemini-4-hydrogen" | "gemini-4-neon" | "gemini-4-carbon" | "gemini-3.5-flash-lite",
            "LOW",
        ) => Some("LOW"),
        ("gemini-3.5-flash-lite", "MINIMAL") => Some("MINIMAL"),
        _ => None,
    }
}

fn format_api_error(status: u16, body: &str, using_oauth: bool) -> String {
    if let Ok(parsed) = serde_json::from_str::<Value>(body) {
        let msg = parsed
            .pointer("/error/message")
            .and_then(|v| v.as_str())
            .unwrap_or("");
        let api_status = parsed
            .pointer("/error/status")
            .and_then(|v| v.as_str())
            .unwrap_or("");

        if status == 401 || (using_oauth && status == 403) {
            return format!(
                "Google OAuth authorization error ({status} {api_status}). Verify that Generative Language API is enabled on your Google Cloud project (or use the AI Studio / Gemini Pro tabs directly). {msg}"
            );
        }

        if (status == 400
            && api_status == "INVALID_ARGUMENT"
            && msg.to_lowercase().contains("api key"))
            || msg.to_lowercase().contains("api_key_invalid")
            || status == 403
        {
            return format!(
                "Gemini API rejected the key ({status} {api_status}). Check your personal Gemini API key in Settings. {msg}"
            );
        }
        if status == 429 {
            return format!(
                "Rate limit or quota reached (429 RESOURCE_EXHAUSTED). Switch to the Gemini Pro tab or wait briefly. {msg}"
            );
        }
        if status == 404 {
            return format!(
                "Requested model was not found (404 NOT_FOUND). Try switching to gemini-4-hydrogen. {msg}"
            );
        }
        if !msg.is_empty() {
            return format!("Gemini API error ({status}): {msg}");
        }
    }
    format!("Gemini API request failed with HTTP {status}.")
}

fn format_openai_error(status: u16, body: &str, base_url: &str) -> String {
    if let Ok(parsed) = serde_json::from_str::<Value>(body) {
        let msg = parsed
            .pointer("/error/message")
            .and_then(Value::as_str)
            .or_else(|| parsed.get("message").and_then(Value::as_str))
            .unwrap_or("");
        if status == 401 || status == 403 {
            return format!(
                "FreeLLMAPI gateway rejected authentication ({status}). Add or verify your FreeLLMAPI Bearer key in Settings. {msg}"
            );
        }
        if status == 429 {
            return format!(
                "FreeLLMAPI gateway reported upstream free-tier providers are currently rate-limited (429). Retry shortly or select 'auto' routing. {msg}"
            );
        }
        if status == 404 {
            return format!(
                "FreeLLMAPI endpoint or model was not found (404) at {base_url}. Ensure the base URL ends with /v1 and try model 'auto'. {msg}"
            );
        }
        if !msg.is_empty() {
            return format!("FreeLLMAPI error ({status}): {msg}");
        }
    }
    format!("FreeLLMAPI request to {base_url} failed with HTTP {status}.")
}

fn emit_stream_event(app: &AppHandle, event: GeminiStreamEvent) {
    let _ = app.emit("gemini:stream", event);
}

async fn clear_active_stream_if_matching(active_stream: &SharedStreamHandle, stream_id: &str) {
    let mut guard = active_stream.lock().await;
    if guard
        .as_ref()
        .map(|h| h.stream_id == stream_id)
        .unwrap_or(false)
    {
        *guard = None;
    }
}

async fn register_active_stream(
    active_stream: &SharedStreamHandle,
    stream_id: &str,
) -> oneshot::Receiver<()> {
    let mut guard = active_stream.lock().await;
    if let Some(prev) = guard.take() {
        let _ = prev.cancel_tx.send(());
    }
    let (cancel_tx, cancel_rx) = oneshot::channel::<()>();
    *guard = Some(ActiveStreamHandle {
        stream_id: stream_id.to_string(),
        cancel_tx,
    });
    cancel_rx
}

fn map_schema_type(raw: &Value, dialect: SchemaDialect) -> &'static str {
    let s = if let Some(str_val) = raw.as_str() {
        str_val.to_lowercase()
    } else if let Some(arr) = raw.as_array() {
        arr.iter()
            .filter_map(|v| v.as_str())
            .find(|t| *t != "null")
            .unwrap_or("string")
            .to_lowercase()
    } else {
        "object".to_string()
    };

    match (dialect, s.as_str()) {
        (SchemaDialect::Gemini, "string") => "STRING",
        (SchemaDialect::Gemini, "number") => "NUMBER",
        (SchemaDialect::Gemini, "integer") => "INTEGER",
        (SchemaDialect::Gemini, "boolean") => "BOOLEAN",
        (SchemaDialect::Gemini, "array") => "ARRAY",
        (SchemaDialect::Gemini, _) => "OBJECT",
        (SchemaDialect::OpenAi, "string") => "string",
        (SchemaDialect::OpenAi, "number") => "number",
        (SchemaDialect::OpenAi, "integer") => "integer",
        (SchemaDialect::OpenAi, "boolean") => "boolean",
        (SchemaDialect::OpenAi, "array") => "array",
        (SchemaDialect::OpenAi, _) => "object",
    }
}

fn sanitize_schema_node(node: &Value, dialect: SchemaDialect) -> Option<Value> {
    let Some(obj) = node.as_object() else {
        return match dialect {
            SchemaDialect::Gemini => None,
            SchemaDialect::OpenAi => Some(json!({ "type": "object", "properties": {} })),
        };
    };

    let schema_type = map_schema_type(obj.get("type").unwrap_or(&json!("object")), dialect);
    let mut out = Map::new();
    out.insert("type".to_string(), json!(schema_type));

    if let Some(desc) = obj.get("description").and_then(|v| v.as_str()) {
        if !desc.trim().is_empty() {
            out.insert("description".to_string(), json!(desc));
        }
    }

    if schema_type.eq_ignore_ascii_case("string") {
        if let Some(enums) = obj.get("enum").and_then(|v| v.as_array()) {
            let strs: Vec<Value> = enums
                .iter()
                .filter_map(|v| v.as_str().map(|s| json!(s)))
                .collect();
            if !strs.is_empty() {
                out.insert("enum".to_string(), Value::Array(strs));
            }
        }
    }

    if schema_type.eq_ignore_ascii_case("array") {
        let default_item_type = match dialect {
            SchemaDialect::Gemini => "STRING",
            SchemaDialect::OpenAi => "string",
        };
        let items = obj
            .get("items")
            .and_then(|n| sanitize_schema_node(n, dialect))
            .unwrap_or_else(|| json!({ "type": default_item_type }));
        out.insert("items".to_string(), items);
    }

    if schema_type.eq_ignore_ascii_case("object") {
        let mut clean_props = Map::new();
        if let Some(props) = obj.get("properties").and_then(|v| v.as_object()) {
            for (k, v) in props {
                if let Some(clean_v) = sanitize_schema_node(v, dialect) {
                    clean_props.insert(k.clone(), clean_v);
                }
            }
        }

        if clean_props.is_empty() && matches!(dialect, SchemaDialect::Gemini) {
            return None;
        }
        out.insert("properties".to_string(), Value::Object(clean_props));

        if let Some(req) = obj.get("required").and_then(|v| v.as_array()) {
            let valid_req: Vec<Value> = req
                .iter()
                .filter_map(|v| v.as_str().map(|s| json!(s)))
                .collect();
            if !valid_req.is_empty() {
                out.insert("required".to_string(), Value::Array(valid_req));
            }
        }
    }

    Some(Value::Object(out))
}

fn make_gemini_fn_name(used: &mut HashSet<String>, server_id: &str, tool_name: &str) -> String {
    let clean = |s: &str| -> String {
        s.chars()
            .map(|c| if c.is_ascii_alphanumeric() { c } else { '_' })
            .collect()
    };
    let srv_part: String = clean(server_id).chars().take(16).collect();
    let tool_part: String = clean(tool_name).chars().take(40).collect();
    let mut candidate = format!("mcp_{srv_part}_{tool_part}");
    if candidate.is_empty() {
        candidate = "mcp_tool".to_string();
    }
    if candidate.len() > 64 {
        candidate.truncate(64);
    }
    let base = candidate.clone();
    let mut counter = 2usize;
    while used.contains(&candidate) {
        let suffix = format!("_{counter}");
        let max_base = 64 - suffix.len();
        let prefix: String = base.chars().take(max_base).collect();
        candidate = format!("{prefix}{suffix}");
        counter += 1;
    }
    used.insert(candidate.clone());
    candidate
}

fn build_tool_declarations_for_dialect(
    servers: &[McpServerConfig],
    dialect: SchemaDialect,
) -> (Vec<Value>, HashMap<String, ToolDispatchTarget>) {
    let mut decls = Vec::new();
    let mut map = HashMap::new();
    let mut used_names = HashSet::new();

    for srv in servers.iter().filter(|s| s.enabled) {
        for tool in &srv.discovered_tools {
            let explicit = srv.tool_policies.get(&tool.name).map(|s| s.as_str());
            if explicit == Some("deny") {
                continue;
            }
            let fn_name = make_gemini_fn_name(&mut used_names, &srv.id, &tool.name);
            let auto_allow = mcp::effective_tool_auto_allow(srv, tool);

            let description = if tool.description.trim().is_empty() {
                format!(
                    "{} tool {} ({})",
                    srv.name,
                    tool.name,
                    if auto_allow {
                        "read-only"
                    } else {
                        "edit action - requires user approval"
                    }
                )
            } else {
                format!("[{}] {}", srv.name, tool.description.trim())
            };

            match dialect {
                SchemaDialect::Gemini => {
                    let mut decl = json!({
                        "name": fn_name,
                        "description": description,
                    });
                    if let Some(params) = sanitize_schema_node(&tool.input_schema, dialect) {
                        decl["parameters"] = params;
                    }
                    decls.push(decl);
                }
                SchemaDialect::OpenAi => {
                    let parameters = sanitize_schema_node(&tool.input_schema, dialect)
                        .unwrap_or_else(|| json!({ "type": "object", "properties": {} }));
                    decls.push(json!({
                        "type": "function",
                        "function": {
                            "name": fn_name,
                            "description": description,
                            "parameters": parameters,
                        }
                    }));
                }
            }

            map.insert(
                fn_name,
                ToolDispatchTarget {
                    server: srv.clone(),
                    tool_name: tool.name.clone(),
                    auto_allow,
                },
            );
        }
    }

    (decls, map)
}

async fn prepare_mcp_servers(
    app: &AppHandle,
    mcp_servers_state: &Arc<StdMutex<Vec<McpServerConfig>>>,
    roblox_relay: &SharedRobloxRelay,
    use_mcp_tools: bool,
) -> Vec<McpServerConfig> {
    if !use_mcp_tools {
        return Vec::new();
    }

    let mut servers = mcp_servers_state
        .lock()
        .map(|s| s.clone())
        .unwrap_or_default();

    let mut updated_any = false;
    for srv in servers.iter_mut().filter(|s| s.enabled) {
        if srv.preset_kind == "roblox" && srv.transport == "http" {
            let port = url::Url::parse(srv.url.trim())
                .ok()
                .and_then(|u| u.port_or_known_default())
                .unwrap_or(44755);
            let _ = mcp::ensure_roblox_relay(roblox_relay, port).await;
        }
        if srv.discovered_tools.is_empty() {
            let res = mcp::test_server_connection(srv, roblox_relay).await;
            if res.ok {
                srv.discovered_tools = res.tools;
                srv.last_status = "connected".to_string();
                srv.last_error = None;
                srv.last_latency_ms = Some(res.latency_ms);
                updated_any = true;
            }
        }
    }

    if updated_any {
        if let Ok(mut guard) = mcp_servers_state.lock() {
            *guard = servers.clone();
        }
        let _ = storage::save_mcp_servers(app, &servers);
    }

    servers
}

/// Shared MCP approval gate + persistent session tool dispatcher used by both
/// Gemini native function calling and FreeLLMAPI OpenAI-compatible tool calling.
async fn execute_pending_tool_calls(
    ctx: &ToolExecutionCtx<'_>,
    dispatch_map: &HashMap<String, ToolDispatchTarget>,
    session_pool: &mut McpSessionPool,
    pending_calls: Vec<PendingFunctionCall>,
    cancel_rx: &mut oneshot::Receiver<()>,
) -> (Vec<ExecutedToolCall>, bool) {
    let mut results = Vec::with_capacity(pending_calls.len());
    let mut aborted = false;

    for call in pending_calls {
        let Some(target) = dispatch_map.get(&call.gemini_name) else {
            let err_msg = format!("Unknown MCP tool '{}'.", call.gemini_name);
            emit_stream_event(
                ctx.app,
                GeminiStreamEvent {
                    stream_id: ctx.stream_id.to_string(),
                    session_id: ctx.session_id.to_string(),
                    turn_id: ctx.turn_id.to_string(),
                    kind: "tool_result".to_string(),
                    text: None,
                    error: Some(err_msg.clone()),
                    tool_call: Some(ToolCallRecord {
                        id: call.record_id.clone(),
                        server_id: "unknown".to_string(),
                        server_name: "Unknown".to_string(),
                        tool_name: call.gemini_name.clone(),
                        gemini_name: call.gemini_name.clone(),
                        args: call.args.clone(),
                        status: "error".to_string(),
                        is_read_only: false,
                        output: None,
                        error: Some(err_msg.clone()),
                    }),
                },
            );
            results.push(ExecutedToolCall {
                call_id: call.call_id,
                record_id: call.record_id,
                gemini_name: call.gemini_name,
                outcome: Err(err_msg),
            });
            continue;
        };

        // Re-check latest policy in case user clicked Always Allow during an earlier call in the same turn
        let latest_auto = ctx
            .mcp_servers_state
            .lock()
            .ok()
            .and_then(|list| {
                list.iter()
                    .find(|s| s.id == target.server.id)
                    .and_then(|s| s.tool_policies.get(&target.tool_name).cloned())
            })
            .map(|p| p == "auto_allow")
            .unwrap_or(target.auto_allow);

        let allow_execution = if latest_auto {
            emit_stream_event(
                ctx.app,
                GeminiStreamEvent {
                    stream_id: ctx.stream_id.to_string(),
                    session_id: ctx.session_id.to_string(),
                    turn_id: ctx.turn_id.to_string(),
                    kind: "tool_call".to_string(),
                    text: None,
                    error: None,
                    tool_call: Some(ToolCallRecord {
                        id: call.record_id.clone(),
                        server_id: target.server.id.clone(),
                        server_name: target.server.name.clone(),
                        tool_name: target.tool_name.clone(),
                        gemini_name: call.gemini_name.clone(),
                        args: call.args.clone(),
                        status: "running".to_string(),
                        is_read_only: true,
                        output: None,
                        error: None,
                    }),
                },
            );
            true
        } else {
            let (tx, rx) = oneshot::channel();
            {
                let mut guard = ctx.pending_approvals.lock().await;
                guard.insert(call.record_id.clone(), tx);
            }

            emit_stream_event(
                ctx.app,
                GeminiStreamEvent {
                    stream_id: ctx.stream_id.to_string(),
                    session_id: ctx.session_id.to_string(),
                    turn_id: ctx.turn_id.to_string(),
                    kind: "tool_approval".to_string(),
                    text: None,
                    error: None,
                    tool_call: Some(ToolCallRecord {
                        id: call.record_id.clone(),
                        server_id: target.server.id.clone(),
                        server_name: target.server.name.clone(),
                        tool_name: target.tool_name.clone(),
                        gemini_name: call.gemini_name.clone(),
                        args: call.args.clone(),
                        status: "pending_approval".to_string(),
                        is_read_only: false,
                        output: None,
                        error: None,
                    }),
                },
            );

            let decision = tokio::select! {
                _ = &mut *cancel_rx => {
                    aborted = true;
                    ToolApprovalDecision::Deny
                }
                res = rx => res.unwrap_or(ToolApprovalDecision::Deny)
            };

            {
                let mut guard = ctx.pending_approvals.lock().await;
                guard.remove(&call.record_id);
            }

            if aborted {
                break;
            }

            if decision == ToolApprovalDecision::AlwaysAllow {
                if let Ok(mut guard) = ctx.mcp_servers_state.lock() {
                    if let Some(srv) = guard.iter_mut().find(|s| s.id == target.server.id) {
                        srv.tool_policies
                            .insert(target.tool_name.clone(), "auto_allow".to_string());
                    }
                    let _ = storage::save_mcp_servers(ctx.app, &guard);
                }
            }

            if decision == ToolApprovalDecision::Deny {
                false
            } else {
                emit_stream_event(
                    ctx.app,
                    GeminiStreamEvent {
                        stream_id: ctx.stream_id.to_string(),
                        session_id: ctx.session_id.to_string(),
                        turn_id: ctx.turn_id.to_string(),
                        kind: "tool_call".to_string(),
                        text: None,
                        error: None,
                        tool_call: Some(ToolCallRecord {
                            id: call.record_id.clone(),
                            server_id: target.server.id.clone(),
                            server_name: target.server.name.clone(),
                            tool_name: target.tool_name.clone(),
                            gemini_name: call.gemini_name.clone(),
                            args: call.args.clone(),
                            status: "running".to_string(),
                            is_read_only: false,
                            output: None,
                            error: None,
                        }),
                    },
                );
                true
            }
        };

        if !allow_execution {
            let denied_msg = "User denied permission to run this edit tool.".to_string();
            emit_stream_event(
                ctx.app,
                GeminiStreamEvent {
                    stream_id: ctx.stream_id.to_string(),
                    session_id: ctx.session_id.to_string(),
                    turn_id: ctx.turn_id.to_string(),
                    kind: "tool_result".to_string(),
                    text: None,
                    error: Some(denied_msg.clone()),
                    tool_call: Some(ToolCallRecord {
                        id: call.record_id.clone(),
                        server_id: target.server.id.clone(),
                        server_name: target.server.name.clone(),
                        tool_name: target.tool_name.clone(),
                        gemini_name: call.gemini_name.clone(),
                        args: call.args.clone(),
                        status: "denied".to_string(),
                        is_read_only: false,
                        output: None,
                        error: Some(denied_msg.clone()),
                    }),
                },
            );
            results.push(ExecutedToolCall {
                call_id: call.call_id,
                record_id: call.record_id,
                gemini_name: call.gemini_name,
                outcome: Err(denied_msg),
            });
            continue;
        }

        let exec_res = tokio::select! {
            _ = &mut *cancel_rx => {
                aborted = true;
                break;
            }
            res = session_pool.call_tool(
                &target.server,
                ctx.roblox_relay,
                &target.tool_name,
                call.args.clone(),
            ) => res
        };

        match exec_res {
            Ok(output) => {
                emit_stream_event(
                    ctx.app,
                    GeminiStreamEvent {
                        stream_id: ctx.stream_id.to_string(),
                        session_id: ctx.session_id.to_string(),
                        turn_id: ctx.turn_id.to_string(),
                        kind: "tool_result".to_string(),
                        text: None,
                        error: None,
                        tool_call: Some(ToolCallRecord {
                            id: call.record_id.clone(),
                            server_id: target.server.id.clone(),
                            server_name: target.server.name.clone(),
                            tool_name: target.tool_name.clone(),
                            gemini_name: call.gemini_name.clone(),
                            args: call.args.clone(),
                            status: "completed".to_string(),
                            is_read_only: latest_auto,
                            output: Some(output.clone()),
                            error: None,
                        }),
                    },
                );
                results.push(ExecutedToolCall {
                    call_id: call.call_id,
                    record_id: call.record_id,
                    gemini_name: call.gemini_name,
                    outcome: Ok(output),
                });
            }
            Err(err_msg) => {
                emit_stream_event(
                    ctx.app,
                    GeminiStreamEvent {
                        stream_id: ctx.stream_id.to_string(),
                        session_id: ctx.session_id.to_string(),
                        turn_id: ctx.turn_id.to_string(),
                        kind: "tool_result".to_string(),
                        text: None,
                        error: Some(err_msg.clone()),
                        tool_call: Some(ToolCallRecord {
                            id: call.record_id.clone(),
                            server_id: target.server.id.clone(),
                            server_name: target.server.name.clone(),
                            tool_name: target.tool_name.clone(),
                            gemini_name: call.gemini_name.clone(),
                            args: call.args.clone(),
                            status: "error".to_string(),
                            is_read_only: latest_auto,
                            output: None,
                            error: Some(err_msg.clone()),
                        }),
                    },
                );
                results.push(ExecutedToolCall {
                    call_id: call.call_id,
                    record_id: call.record_id,
                    gemini_name: call.gemini_name,
                    outcome: Err(err_msg),
                });
            }
        }
    }

    (results, aborted)
}

pub async fn start_stream(
    app: AppHandle,
    active_stream: SharedStreamHandle,
    pending_approvals: PendingToolApprovals,
    roblox_relay: SharedRobloxRelay,
    mcp_servers_state: Arc<StdMutex<Vec<McpServerConfig>>>,
    quota_tracker: SharedQuotaTracker,
    req: GeminiStreamRequest,
    auth_mode: String,
    gcp_project_id: String,
    freellmapi_base_url: String,
) -> Result<(), String> {
    if auth_mode == "freellmapi" {
        return start_freellmapi_stream(
            app,
            active_stream,
            pending_approvals,
            roblox_relay,
            mcp_servers_state,
            quota_tracker,
            req,
            freellmapi_base_url,
        )
        .await;
    }

    let using_oauth = auth_mode == "oauth" || auth_mode == "serviceAccount";
    let credential = if auth_mode == "serviceAccount" {
        let token = oauth::get_valid_service_account_token().await?;
        let trimmed_proj = gcp_project_id.trim().to_string();
        let effective_proj = if !trimmed_proj.is_empty() {
            Some(trimmed_proj)
        } else {
            storage::load_service_account().and_then(|sa| sa.project_id)
        };
        GeminiCredential::OAuthBearer {
            token,
            gcp_project_id: effective_proj,
        }
    } else if auth_mode == "oauth" {
        let token = oauth::get_valid_access_token().await?;
        let trimmed_proj = gcp_project_id.trim().to_string();
        GeminiCredential::OAuthBearer {
            token,
            gcp_project_id: if trimmed_proj.is_empty() {
                None
            } else {
                Some(trimmed_proj)
            },
        }
    } else {
        GeminiCredential::ApiKey(storage::read_api_key()?)
    };

    let model = sanitize_model(&req.model).to_string();

    let mut contents: Vec<Value> = req
        .history
        .iter()
        .filter(|turn| !turn.text.trim().is_empty())
        .map(|turn| {
            let role = if turn.role == "model" { "model" } else { "user" };
            json!({
                "role": role,
                "parts": [{ "text": turn.text }]
            })
        })
        .collect();

    if contents.is_empty() {
        return Err("Cannot send an empty prompt.".to_string());
    }

    let mut cancel_rx = register_active_stream(&active_stream, &req.stream_id).await;

    let initial_servers =
        prepare_mcp_servers(&app, &mcp_servers_state, &roblox_relay, req.use_mcp_tools).await;
    let (tool_decls, dispatch_map) =
        build_tool_declarations_for_dialect(&initial_servers, SchemaDialect::Gemini);

    let stream_id = req.stream_id.clone();
    let session_id = req.session_id.clone();
    let turn_id = req.turn_id.clone();
    let system_instruction = req.system_instruction.clone();
    let thinking_level = req.thinking_level.clone();

    tauri::async_runtime::spawn(async move {
        let mut session_pool = McpSessionPool::new();
        let client = match reqwest::Client::builder()
            .timeout(Duration::from_secs(180))
            .build()
        {
            Ok(c) => c,
            Err(e) => {
                emit_stream_event(
                    &app,
                    GeminiStreamEvent {
                        stream_id: stream_id.clone(),
                        session_id,
                        turn_id,
                        kind: "error".to_string(),
                        text: None,
                        error: Some(format!("Failed to initialize HTTPS client: {e}")),
                        tool_call: None,
                    },
                );
                clear_active_stream_if_matching(&active_stream, &stream_id).await;
                return;
            }
        };

        let url = format!(
            "https://generativelanguage.googleapis.com/v1beta/models/{model}:streamGenerateContent?alt=sse"
        );

        let mut aborted = false;
        let mut tool_call_seq = 0usize;

        for _step in 0..10 {
            let mut payload = json!({
                "contents": contents
            });

            if !system_instruction.trim().is_empty() {
                payload["systemInstruction"] = json!({
                    "parts": [{ "text": system_instruction.trim() }]
                });
            }

            let mut thinking_cfg = json!({
                "includeThoughts": true
            });
            if let Some(level) = sanitize_thinking_level(&model, thinking_level.as_deref()) {
                thinking_cfg["thinkingLevel"] = json!(level);
            }
            payload["generationConfig"] = json!({
                "thinkingConfig": thinking_cfg
            });

            if !tool_decls.is_empty() {
                payload["tools"] = json!([{ "functionDeclarations": tool_decls }]);
            }

            let mut request_builder = client
                .post(&url)
                .header("Content-Type", "application/json")
                .json(&payload);

            match &credential {
                GeminiCredential::ApiKey(key) => {
                    request_builder = request_builder.header("x-goog-api-key", key);
                }
                GeminiCredential::OAuthBearer {
                    token,
                    gcp_project_id,
                } => {
                    request_builder = request_builder.bearer_auth(token);
                    if let Some(proj) = gcp_project_id {
                        request_builder = request_builder.header("x-goog-user-project", proj);
                    }
                }
            }

            let response = tokio::select! {
                _ = &mut cancel_rx => {
                    aborted = true;
                    break;
                }
                res = request_builder.send() => res
            };

            let response = match response {
                Ok(resp) => resp,
                Err(e) => {
                    emit_stream_event(
                        &app,
                        GeminiStreamEvent {
                            stream_id: stream_id.clone(),
                            session_id,
                            turn_id,
                            kind: "error".to_string(),
                            text: None,
                            error: Some(format!(
                                "Could not reach Google Gemini API. Check your internet connection. ({e})"
                            )),
                            tool_call: None,
                        },
                    );
                    session_pool.shutdown().await;
                    clear_active_stream_if_matching(&active_stream, &stream_id).await;
                    return;
                }
            };

            if !response.status().is_success() {
                let status = response.status().as_u16();
                let err_body = response.text().await.unwrap_or_default();
                let formatted_err = format_api_error(status, &err_body, using_oauth);
                if let Ok(mut qt) = quota_tracker.lock() {
                    let snap = qt.record_request(status, Some(formatted_err.clone()));
                    emit_quota_update(&app, snap);
                }
                emit_stream_event(
                    &app,
                    GeminiStreamEvent {
                        stream_id: stream_id.clone(),
                        session_id,
                        turn_id,
                        kind: "error".to_string(),
                        text: None,
                        error: Some(formatted_err),
                        tool_call: None,
                    },
                );
                session_pool.shutdown().await;
                clear_active_stream_if_matching(&active_stream, &stream_id).await;
                return;
            }

            if let Ok(mut qt) = quota_tracker.lock() {
                let snap = qt.record_request(response.status().as_u16(), None);
                emit_quota_update(&app, snap);
            }

            let mut bytes_stream = response.bytes_stream();
            let mut buffer = String::new();
            let mut raw_model_parts: Vec<Value> = Vec::new();
            let mut pending_calls: Vec<PendingFunctionCall> = Vec::new();
            let mut step_prompt_tokens: u64 = 0;
            let mut step_output_tokens: u64 = 0;
            let mut step_thought_tokens: u64 = 0;

            loop {
                let next_chunk = tokio::select! {
                    _ = &mut cancel_rx => {
                        aborted = true;
                        break;
                    }
                    chunk = bytes_stream.next() => chunk
                };

                let Some(chunk_res) = next_chunk else {
                    break;
                };

                match chunk_res {
                    Ok(bytes) => {
                        let chunk_str = String::from_utf8_lossy(&bytes);
                        buffer.push_str(&chunk_str);

                        while let Some(newline_idx) = buffer.find('\n') {
                            let line = buffer[..newline_idx].trim_end_matches('\r').to_string();
                            buffer.drain(..=newline_idx);

                            let Some(raw_json) = line.strip_prefix("data:") else {
                                continue;
                            };
                            let raw_json = raw_json.trim();
                            if raw_json.is_empty() || raw_json == "[DONE]" {
                                continue;
                            }

                            if let Ok(parsed) = serde_json::from_str::<Value>(raw_json) {
                                if let Some(usage) = parsed.get("usageMetadata") {
                                    let p = usage
                                        .get("promptTokenCount")
                                        .and_then(Value::as_u64)
                                        .unwrap_or(step_prompt_tokens);
                                    let o = usage
                                        .get("candidatesTokenCount")
                                        .and_then(Value::as_u64)
                                        .unwrap_or(step_output_tokens);
                                    let th = usage
                                        .get("thoughtsTokenCount")
                                        .and_then(Value::as_u64)
                                        .unwrap_or(step_thought_tokens);
                                    let dp = p.saturating_sub(step_prompt_tokens);
                                    let do_ = o.saturating_sub(step_output_tokens);
                                    let dth = th.saturating_sub(step_thought_tokens);
                                    step_prompt_tokens = p;
                                    step_output_tokens = o;
                                    step_thought_tokens = th;
                                    if dp > 0 || do_ > 0 || dth > 0 {
                                        if let Ok(mut qt) = quota_tracker.lock() {
                                            let snap = qt.record_token_delta(dp, do_, dth);
                                            emit_quota_update(&app, snap);
                                        }
                                    }
                                }

                                if let Some(parts) = parsed
                                    .pointer("/candidates/0/content/parts")
                                    .and_then(|v| v.as_array())
                                {
                                    for part in parts {
                                        raw_model_parts.push(part.clone());

                                        if let Some(fc) = part.get("functionCall") {
                                            let gemini_name = fc
                                                .get("name")
                                                .and_then(|v| v.as_str())
                                                .unwrap_or("")
                                                .to_string();
                                            let args =
                                                fc.get("args").cloned().unwrap_or_else(|| json!({}));
                                            let call_id = fc
                                                .get("id")
                                                .and_then(|v| v.as_str())
                                                .map(|s| s.to_string());
                                            tool_call_seq += 1;
                                            let record_id =
                                                format!("{stream_id}-tc-{tool_call_seq}");
                                            pending_calls.push(PendingFunctionCall {
                                                call_id,
                                                record_id,
                                                gemini_name,
                                                args,
                                            });
                                            continue;
                                        }

                                        let Some(text) = part.get("text").and_then(|t| t.as_str())
                                        else {
                                            continue;
                                        };
                                        if text.is_empty() {
                                            continue;
                                        }
                                        let is_thought = part
                                            .get("thought")
                                            .and_then(|v| v.as_bool())
                                            .unwrap_or(false);
                                        emit_stream_event(
                                            &app,
                                            GeminiStreamEvent {
                                                stream_id: stream_id.clone(),
                                                session_id: session_id.clone(),
                                                turn_id: turn_id.clone(),
                                                kind: if is_thought {
                                                    "thought".to_string()
                                                } else {
                                                    "delta".to_string()
                                                },
                                                text: Some(text.to_string()),
                                                error: None,
                                                tool_call: None,
                                            },
                                        );
                                    }
                                }
                            }
                        }
                    }
                    Err(e) => {
                        emit_stream_event(
                            &app,
                            GeminiStreamEvent {
                                stream_id: stream_id.clone(),
                                session_id,
                                turn_id,
                                kind: "error".to_string(),
                                text: None,
                                error: Some(format!("Stream interrupted: {e}")),
                                tool_call: None,
                            },
                        );
                        session_pool.shutdown().await;
                        clear_active_stream_if_matching(&active_stream, &stream_id).await;
                        return;
                    }
                }
            }

            if aborted || pending_calls.is_empty() {
                break;
            }

            // Preserve the exact model content parts (including thoughtSignature & functionCall)
            contents.push(json!({
                "role": "model",
                "parts": raw_model_parts
            }));

            let exec_ctx = ToolExecutionCtx {
                app: &app,
                stream_id: &stream_id,
                session_id: &session_id,
                turn_id: &turn_id,
                pending_approvals: &pending_approvals,
                roblox_relay: &roblox_relay,
                mcp_servers_state: &mcp_servers_state,
            };
            let (executed, exec_aborted) = execute_pending_tool_calls(
                &exec_ctx,
                &dispatch_map,
                &mut session_pool,
                pending_calls,
                &mut cancel_rx,
            )
            .await;

            if exec_aborted {
                aborted = true;
                break;
            }

            let response_parts: Vec<Value> = executed
                .into_iter()
                .map(|item| {
                    let response_payload = match item.outcome {
                        Ok(output) => json!({ "result": output }),
                        Err(err) => json!({ "error": err }),
                    };
                    let mut resp_obj = json!({
                        "functionResponse": {
                            "name": item.gemini_name,
                            "response": response_payload,
                        }
                    });
                    if let Some(cid) = item.call_id {
                        resp_obj["functionResponse"]["id"] = json!(cid);
                    }
                    resp_obj
                })
                .collect();

            contents.push(json!({
                "role": "user",
                "parts": response_parts
            }));
        }

        session_pool.shutdown().await;
        clear_active_stream_if_matching(&active_stream, &stream_id).await;

        emit_stream_event(
            &app,
            GeminiStreamEvent {
                stream_id,
                session_id,
                turn_id,
                kind: if aborted {
                    "aborted".to_string()
                } else {
                    "done".to_string()
                },
                text: None,
                error: None,
                tool_call: None,
            },
        );
    });

    Ok(())
}

fn normalize_freellmapi_base_url(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim().trim_end_matches('/');
    let effective = if trimmed.is_empty() {
        "http://localhost:3001/v1"
    } else {
        trimmed
    };
    let parsed = url::Url::parse(effective)
        .map_err(|e| format!("Invalid FreeLLMAPI gateway URL '{effective}': {e}"))?;
    match parsed.scheme() {
        "http" | "https" => Ok(effective.to_string()),
        scheme => Err(format!(
            "FreeLLMAPI gateway URL must use http:// or https:// (got '{scheme}://')."
        )),
    }
}

pub async fn fetch_freellmapi_models(base_url: &str) -> Result<Vec<FreellmapiModelInfo>, String> {
    let base = normalize_freellmapi_base_url(base_url)?;
    let url = format!("{base}/models");

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(15))
        .build()
        .map_err(|e| format!("Failed to initialize HTTP client: {e}"))?;

    let mut req = client.get(&url);
    if let Some(key) = storage::read_freellmapi_key() {
        req = req.bearer_auth(key);
    }

    let res = req.send().await.map_err(|e| {
        format!("Could not reach FreeLLMAPI at {base}. Is FreeLLMAPI running? ({e})")
    })?;

    if !res.status().is_success() {
        let status = res.status().as_u16();
        let body = res.text().await.unwrap_or_default();
        return Err(format_openai_error(status, &body, &base));
    }

    let parsed: Value = res
        .json()
        .await
        .map_err(|e| format!("Failed parsing /models response from FreeLLMAPI: {e}"))?;

    let mut models: Vec<FreellmapiModelInfo> = Vec::new();
    let mut seen: HashSet<String> = HashSet::new();

    models.push(FreellmapiModelInfo {
        id: "auto".to_string(),
        owned_by: Some("FreeLLMAPI Smart Router".to_string()),
    });
    seen.insert("auto".to_string());

    if let Some(data) = parsed.get("data").and_then(Value::as_array) {
        for item in data {
            let Some(id) = item
                .get("id")
                .and_then(Value::as_str)
                .map(str::trim)
                .filter(|s| !s.is_empty())
            else {
                continue;
            };
            if seen.insert(id.to_string()) {
                let owned_by = item
                    .get("owned_by")
                    .and_then(Value::as_str)
                    .map(|s| s.trim().to_string())
                    .filter(|s| !s.is_empty());
                models.push(FreellmapiModelInfo {
                    id: id.to_string(),
                    owned_by,
                });
            }
        }
    }

    Ok(models)
}

pub async fn check_freellmapi_health(base_url: &str) -> Result<CredentialHealthInfo, String> {
    let base = normalize_freellmapi_base_url(base_url)?;
    match fetch_freellmapi_models(&base).await {
        Ok(models) => Ok(CredentialHealthInfo {
            ok: true,
            auth_mode: "freellmapi".to_string(),
            summary: format!(
                "FreeLLMAPI gateway reachable ({} model{} ready).",
                models.len(),
                if models.len() == 1 { "" } else { "s" }
            ),
            expires_at: None,
            scope: Some(base.clone()),
            account_label: Some(if storage::has_freellmapi_key() {
                format!("{base} (Bearer key configured)")
            } else {
                format!("{base} (no key)")
            }),
        }),
        Err(err) => Ok(CredentialHealthInfo {
            ok: false,
            auth_mode: "freellmapi".to_string(),
            summary: err,
            expires_at: None,
            scope: Some(base),
            account_label: None,
        }),
    }
}

#[derive(Default, Debug, Clone)]
struct OpenAiToolCallAcc {
    id: String,
    name: String,
    arguments: String,
}

/// Resilient OpenAI-compatible streaming tool-call accumulator that handles:
/// - Standard indexed parallel tool calls (`index: 0, 1, ...`)
/// - Providers that omit `index` while sending distinct `id` values
/// - Providers that reset `index: 0` for each parallel tool call with distinct `id`s
/// - Providers that omit both `index` and `id` between sequential tool calls
#[derive(Default)]
struct OpenAiToolCallAccumulator {
    slots: Vec<OpenAiToolCallAcc>,
    by_index: HashMap<usize, usize>,
    by_id: HashMap<String, usize>,
    last_slot: Option<usize>,
}

impl OpenAiToolCallAccumulator {
    fn is_empty(&self) -> bool {
        self.slots
            .iter()
            .all(|s| s.name.trim().is_empty() && s.arguments.trim().is_empty())
    }

    fn alloc_slot(&mut self) -> usize {
        let pos = self.slots.len();
        self.slots.push(OpenAiToolCallAcc::default());
        pos
    }

    fn push_delta(&mut self, tc: &Value) {
        let raw_index = tc
            .get("index")
            .and_then(Value::as_u64)
            .map(|v| v as usize);
        let raw_id = tc
            .get("id")
            .and_then(Value::as_str)
            .map(str::trim)
            .filter(|s| !s.is_empty());
        let name_piece = tc
            .pointer("/function/name")
            .and_then(Value::as_str)
            .filter(|s| !s.is_empty());
        let args_piece = tc
            .pointer("/function/arguments")
            .and_then(Value::as_str)
            .filter(|s| !s.is_empty());

        let slot_idx = if let Some(id) = raw_id {
            if let Some(&existing) = self.by_id.get(id) {
                existing
            } else if let Some(idx) = raw_index {
                match self.by_index.get(&idx).copied() {
                    Some(existing)
                        if self.slots[existing].id.is_empty() || self.slots[existing].id == id =>
                    {
                        existing
                    }
                    _ => {
                        let new_pos = self.alloc_slot();
                        self.by_index.insert(idx, new_pos);
                        new_pos
                    }
                }
            } else {
                self.alloc_slot()
            }
        } else if let Some(idx) = raw_index {
            if let Some(&existing) = self.by_index.get(&idx) {
                existing
            } else {
                let new_pos = self.alloc_slot();
                self.by_index.insert(idx, new_pos);
                new_pos
            }
        } else if let Some(last) = self.last_slot {
            let start_new_without_meta = name_piece.is_some()
                && !self.slots[last].name.is_empty()
                && !self.slots[last].arguments.trim().is_empty()
                && serde_json::from_str::<Value>(&self.slots[last].arguments)
                    .map(|v| v.is_object())
                    .unwrap_or(false);
            if start_new_without_meta {
                self.alloc_slot()
            } else {
                last
            }
        } else {
            self.alloc_slot()
        };

        self.last_slot = Some(slot_idx);
        let entry = &mut self.slots[slot_idx];

        if let Some(id) = raw_id {
            if entry.id.is_empty() {
                entry.id = id.to_string();
            }
            self.by_id.insert(id.to_string(), slot_idx);
        }

        if let Some(name) = name_piece {
            // Guard against providers that repeat the full tool name on every delta chunk
            let repeated_full_name =
                !entry.name.is_empty() && entry.name == name && !entry.arguments.is_empty();
            if !repeated_full_name {
                entry.name.push_str(name);
            }
        }

        if let Some(args) = args_piece {
            entry.arguments.push_str(args);
        }
    }

    fn into_calls(
        self,
        stream_id: &str,
        tool_call_seq: &mut usize,
    ) -> (Vec<Value>, Vec<PendingFunctionCall>) {
        let mut assistant_tool_calls_json = Vec::new();
        let mut pending_calls = Vec::new();

        for acc in self.slots {
            if acc.name.trim().is_empty() {
                continue;
            }
            *tool_call_seq += 1;
            let record_id = format!("{stream_id}-tc-{}", *tool_call_seq);
            let call_id = if acc.id.trim().is_empty() {
                format!("call_{}", *tool_call_seq)
            } else {
                acc.id
            };
            let args: Value = if acc.arguments.trim().is_empty() {
                json!({})
            } else {
                serde_json::from_str(&acc.arguments).unwrap_or_else(|_| json!({}))
            };
            assistant_tool_calls_json.push(json!({
                "id": call_id,
                "type": "function",
                "function": {
                    "name": acc.name,
                    "arguments": if acc.arguments.trim().is_empty() {
                        "{}".to_string()
                    } else {
                        acc.arguments
                    }
                }
            }));
            pending_calls.push(PendingFunctionCall {
                call_id: Some(call_id),
                record_id,
                gemini_name: acc.name,
                args,
            });
        }

        (assistant_tool_calls_json, pending_calls)
    }
}

fn should_retry_without_stream_options(status: u16, body: &str) -> bool {
    if status != 400 && status != 422 {
        return false;
    }
    let lower = body.to_lowercase();
    lower.contains("stream_options")
        || lower.contains("include_usage")
        || lower.contains("extra_forbidden")
        || lower.contains("unrecognized")
        || lower.contains("unknown field")
        || lower.contains("additional properties")
}

async fn start_freellmapi_stream(
    app: AppHandle,
    active_stream: SharedStreamHandle,
    pending_approvals: PendingToolApprovals,
    roblox_relay: SharedRobloxRelay,
    mcp_servers_state: Arc<StdMutex<Vec<McpServerConfig>>>,
    quota_tracker: SharedQuotaTracker,
    req: GeminiStreamRequest,
    freellmapi_base_url: String,
) -> Result<(), String> {
    let base_url = normalize_freellmapi_base_url(&freellmapi_base_url)?;
    let api_key = storage::read_freellmapi_key();
    let model = {
        let trimmed = req.model.trim();
        if trimmed.is_empty() {
            "auto".to_string()
        } else {
            trimmed.to_string()
        }
    };

    let mut messages: Vec<Value> = Vec::new();
    if !req.system_instruction.trim().is_empty() {
        messages.push(json!({
            "role": "system",
            "content": req.system_instruction.trim()
        }));
    }

    let mut non_empty_turns = 0usize;
    for turn in &req.history {
        if turn.text.trim().is_empty() {
            continue;
        }
        non_empty_turns += 1;
        let role = if turn.role == "model" {
            "assistant"
        } else {
            "user"
        };
        messages.push(json!({
            "role": role,
            "content": turn.text
        }));
    }

    if non_empty_turns == 0 {
        return Err("Cannot send an empty prompt.".to_string());
    }

    let mut cancel_rx = register_active_stream(&active_stream, &req.stream_id).await;

    let initial_servers =
        prepare_mcp_servers(&app, &mcp_servers_state, &roblox_relay, req.use_mcp_tools).await;
    let (openai_tools, dispatch_map) =
        build_tool_declarations_for_dialect(&initial_servers, SchemaDialect::OpenAi);

    let stream_id = req.stream_id.clone();
    let session_id = req.session_id.clone();
    let turn_id = req.turn_id.clone();

    tauri::async_runtime::spawn(async move {
        let mut session_pool = McpSessionPool::new();
        let client = match reqwest::Client::builder()
            .timeout(Duration::from_secs(180))
            .build()
        {
            Ok(c) => c,
            Err(e) => {
                emit_stream_event(
                    &app,
                    GeminiStreamEvent {
                        stream_id: stream_id.clone(),
                        session_id,
                        turn_id,
                        kind: "error".to_string(),
                        text: None,
                        error: Some(format!("Failed to initialize HTTP client: {e}")),
                        tool_call: None,
                    },
                );
                clear_active_stream_if_matching(&active_stream, &stream_id).await;
                return;
            }
        };

        let url = format!("{base_url}/chat/completions");
        let is_auto_model = model.eq_ignore_ascii_case("auto");
        let mut include_stream_options = true;
        let mut aborted = false;
        let mut tool_call_seq = 0usize;

        for _step in 0..10 {
            let mut retry_attempt: u8 = 0;

            let maybe_response = loop {
                let mut payload = json!({
                    "model": model,
                    "messages": messages,
                    "stream": true,
                });

                if include_stream_options {
                    payload["stream_options"] = json!({ "include_usage": true });
                }

                if !openai_tools.is_empty() {
                    payload["tools"] = Value::Array(openai_tools.clone());
                    payload["tool_choice"] = json!("auto");
                }

                let mut request_builder = client
                    .post(&url)
                    .header("Content-Type", "application/json")
                    .json(&payload);

                if let Some(ref key) = api_key {
                    request_builder = request_builder.bearer_auth(key);
                }

                let send_res = tokio::select! {
                    _ = &mut cancel_rx => {
                        aborted = true;
                        break None;
                    }
                    res = request_builder.send() => res
                };

                let resp = match send_res {
                    Ok(r) => r,
                    Err(e) => {
                        emit_stream_event(
                            &app,
                            GeminiStreamEvent {
                                stream_id: stream_id.clone(),
                                session_id: session_id.clone(),
                                turn_id: turn_id.clone(),
                                kind: "error".to_string(),
                                text: None,
                                error: Some(format!(
                                    "Could not reach FreeLLMAPI at {base_url}. Ensure the gateway is running. ({e})"
                                )),
                                tool_call: None,
                            },
                        );
                        session_pool.shutdown().await;
                        clear_active_stream_if_matching(&active_stream, &stream_id).await;
                        return;
                    }
                };

                if resp.status().is_success() {
                    break Some(resp);
                }

                let status = resp.status().as_u16();
                let err_body = resp.text().await.unwrap_or_default();

                // Gracefully drop `stream_options` if an OpenAI-compatible endpoint rejects it
                if include_stream_options && should_retry_without_stream_options(status, &err_body)
                {
                    include_stream_options = false;
                    continue;
                }

                let formatted_err = format_openai_error(status, &err_body, &base_url);
                if let Ok(mut qt) = quota_tracker.lock() {
                    let snap = qt.record_request(status, Some(formatted_err.clone()));
                    emit_quota_update(&app, snap);
                }

                // Light bounded retry on `auto` routing when upstream free-tier providers blip with 429/5xx
                let transient = matches!(status, 429 | 500 | 502 | 503 | 504);
                if is_auto_model && transient && retry_attempt < 2 {
                    let delay_ms = if retry_attempt == 0 { 600 } else { 1500 };
                    retry_attempt += 1;
                    let sleep_aborted = tokio::select! {
                        _ = &mut cancel_rx => true,
                        _ = tokio::time::sleep(Duration::from_millis(delay_ms)) => false,
                    };
                    if sleep_aborted {
                        aborted = true;
                        break None;
                    }
                    continue;
                }

                emit_stream_event(
                    &app,
                    GeminiStreamEvent {
                        stream_id: stream_id.clone(),
                        session_id: session_id.clone(),
                        turn_id: turn_id.clone(),
                        kind: "error".to_string(),
                        text: None,
                        error: Some(formatted_err),
                        tool_call: None,
                    },
                );
                session_pool.shutdown().await;
                clear_active_stream_if_matching(&active_stream, &stream_id).await;
                return;
            };

            let Some(response) = maybe_response else {
                break;
            };

            if let Ok(mut qt) = quota_tracker.lock() {
                let snap = qt.record_request(response.status().as_u16(), None);
                emit_quota_update(&app, snap);
            }

            let mut bytes_stream = response.bytes_stream();
            let mut buffer = String::new();
            let mut assistant_text_accum = String::new();
            let mut tool_calls_acc = OpenAiToolCallAccumulator::default();
            let mut step_prompt_tokens: u64 = 0;
            let mut step_output_tokens: u64 = 0;
            let mut step_thought_tokens: u64 = 0;

            loop {
                let next_chunk = tokio::select! {
                    _ = &mut cancel_rx => {
                        aborted = true;
                        break;
                    }
                    chunk = bytes_stream.next() => chunk
                };

                let Some(chunk_res) = next_chunk else {
                    break;
                };

                match chunk_res {
                    Ok(bytes) => {
                        let chunk_str = String::from_utf8_lossy(&bytes);
                        buffer.push_str(&chunk_str);

                        while let Some(newline_idx) = buffer.find('\n') {
                            let line = buffer[..newline_idx].trim_end_matches('\r').to_string();
                            buffer.drain(..=newline_idx);

                            let Some(raw_json) = line.strip_prefix("data:") else {
                                continue;
                            };
                            let raw_json = raw_json.trim();
                            if raw_json.is_empty() || raw_json == "[DONE]" {
                                continue;
                            }

                            let Ok(parsed) = serde_json::from_str::<Value>(raw_json) else {
                                continue;
                            };

                            if let Some(usage) = parsed.get("usage").filter(|v| v.is_object()) {
                                let p = usage
                                    .get("prompt_tokens")
                                    .and_then(Value::as_u64)
                                    .unwrap_or(step_prompt_tokens);
                                let o = usage
                                    .get("completion_tokens")
                                    .and_then(Value::as_u64)
                                    .unwrap_or(step_output_tokens);
                                let th = usage
                                    .pointer("/completion_tokens_details/reasoning_tokens")
                                    .and_then(Value::as_u64)
                                    .unwrap_or(step_thought_tokens);
                                let dp = p.saturating_sub(step_prompt_tokens);
                                let do_ = o.saturating_sub(step_output_tokens);
                                let dth = th.saturating_sub(step_thought_tokens);
                                step_prompt_tokens = p;
                                step_output_tokens = o;
                                step_thought_tokens = th;
                                if dp > 0 || do_ > 0 || dth > 0 {
                                    if let Ok(mut qt) = quota_tracker.lock() {
                                        let snap = qt.record_token_delta(dp, do_, dth);
                                        emit_quota_update(&app, snap);
                                    }
                                }
                            }

                            if let Some(delta) = parsed.pointer("/choices/0/delta") {
                                if let Some(thought) = delta
                                    .get("reasoning_content")
                                    .or_else(|| delta.get("reasoning"))
                                    .and_then(Value::as_str)
                                {
                                    if !thought.is_empty() {
                                        emit_stream_event(
                                            &app,
                                            GeminiStreamEvent {
                                                stream_id: stream_id.clone(),
                                                session_id: session_id.clone(),
                                                turn_id: turn_id.clone(),
                                                kind: "thought".to_string(),
                                                text: Some(thought.to_string()),
                                                error: None,
                                                tool_call: None,
                                            },
                                        );
                                    }
                                }

                                if let Some(content) = delta.get("content").and_then(Value::as_str)
                                {
                                    if !content.is_empty() {
                                        assistant_text_accum.push_str(content);
                                        emit_stream_event(
                                            &app,
                                            GeminiStreamEvent {
                                                stream_id: stream_id.clone(),
                                                session_id: session_id.clone(),
                                                turn_id: turn_id.clone(),
                                                kind: "delta".to_string(),
                                                text: Some(content.to_string()),
                                                error: None,
                                                tool_call: None,
                                            },
                                        );
                                    }
                                }

                                if let Some(tcs) = delta.get("tool_calls").and_then(Value::as_array)
                                {
                                    for tc in tcs {
                                        tool_calls_acc.push_delta(tc);
                                    }
                                }
                            }
                        }
                    }
                    Err(e) => {
                        emit_stream_event(
                            &app,
                            GeminiStreamEvent {
                                stream_id: stream_id.clone(),
                                session_id: session_id.clone(),
                                turn_id: turn_id.clone(),
                                kind: "error".to_string(),
                                text: None,
                                error: Some(format!("FreeLLMAPI stream interrupted: {e}")),
                                tool_call: None,
                            },
                        );
                        session_pool.shutdown().await;
                        clear_active_stream_if_matching(&active_stream, &stream_id).await;
                        return;
                    }
                }
            }

            if aborted || tool_calls_acc.is_empty() {
                break;
            }

            let (assistant_tool_calls_json, pending_calls) =
                tool_calls_acc.into_calls(&stream_id, &mut tool_call_seq);
            if pending_calls.is_empty() {
                break;
            }

            messages.push(json!({
                "role": "assistant",
                "content": if assistant_text_accum.is_empty() {
                    Value::Null
                } else {
                    json!(assistant_text_accum)
                },
                "tool_calls": assistant_tool_calls_json
            }));

            let exec_ctx = ToolExecutionCtx {
                app: &app,
                stream_id: &stream_id,
                session_id: &session_id,
                turn_id: &turn_id,
                pending_approvals: &pending_approvals,
                roblox_relay: &roblox_relay,
                mcp_servers_state: &mcp_servers_state,
            };
            let (executed, exec_aborted) = execute_pending_tool_calls(
                &exec_ctx,
                &dispatch_map,
                &mut session_pool,
                pending_calls,
                &mut cancel_rx,
            )
            .await;

            if exec_aborted {
                aborted = true;
                break;
            }

            for item in executed {
                let tool_call_id = item.call_id.unwrap_or(item.record_id);
                let content = match item.outcome {
                    Ok(output) => output,
                    Err(err_msg) => json!({ "error": err_msg }).to_string(),
                };
                messages.push(json!({
                    "role": "tool",
                    "tool_call_id": tool_call_id,
                    "content": content
                }));
            }
        }

        session_pool.shutdown().await;
        clear_active_stream_if_matching(&active_stream, &stream_id).await;

        emit_stream_event(
            &app,
            GeminiStreamEvent {
                stream_id,
                session_id,
                turn_id,
                kind: if aborted {
                    "aborted".to_string()
                } else {
                    "done".to_string()
                },
                text: None,
                error: None,
                tool_call: None,
            },
        );
    });

    Ok(())
}

pub async fn abort_stream(active_stream: SharedStreamHandle) {
    let mut guard = active_stream.lock().await;
    if let Some(handle) = guard.take() {
        let _ = handle.cancel_tx.send(());
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn openai_tool_accumulator_handles_missing_and_reset_indices() {
        // Case 1: provider omits `index` but sends distinct `id`s
        let mut acc = OpenAiToolCallAccumulator::default();
        acc.push_delta(&json!({
            "id": "call_a",
            "function": { "name": "mcp_list", "arguments": "{\"path\":" }
        }));
        acc.push_delta(&json!({
            "id": "call_a",
            "function": { "arguments": "\"/\"}" }
        }));
        acc.push_delta(&json!({
            "id": "call_b",
            "function": { "name": "mcp_read", "arguments": "{\"id\":1}" }
        }));
        let mut seq = 0usize;
        let (_json_calls, pending) = acc.into_calls("s1", &mut seq);
        assert_eq!(pending.len(), 2);
        assert_eq!(pending[0].gemini_name, "mcp_list");
        assert_eq!(pending[0].call_id.as_deref(), Some("call_a"));
        assert_eq!(pending[0].args, json!({ "path": "/" }));
        assert_eq!(pending[1].gemini_name, "mcp_read");
        assert_eq!(pending[1].call_id.as_deref(), Some("call_b"));

        // Case 2: provider resets `index: 0` for a second tool call with a new `id`
        let mut acc_reset = OpenAiToolCallAccumulator::default();
        acc_reset.push_delta(&json!({
            "index": 0,
            "id": "call_1",
            "function": { "name": "tool_one", "arguments": "{\"a\":1}" }
        }));
        acc_reset.push_delta(&json!({
            "index": 0,
            "id": "call_2",
            "function": { "name": "tool_two", "arguments": "{\"b\":2}" }
        }));
        let mut seq2 = 0usize;
        let (_json_calls2, pending2) = acc_reset.into_calls("s2", &mut seq2);
        assert_eq!(pending2.len(), 2);
        assert_eq!(pending2[0].gemini_name, "tool_one");
        assert_eq!(pending2[1].gemini_name, "tool_two");
    }

    #[test]
    fn stream_options_rejection_detector_matches_common_400s() {
        assert!(should_retry_without_stream_options(
            400,
            "{\"error\":{\"message\":\"Unrecognized request argument supplied: stream_options\"}}"
        ));
        assert!(should_retry_without_stream_options(
            422,
            "{\"detail\":[{\"type\":\"extra_forbidden\",\"loc\":[\"body\",\"stream_options\"]}]}"
        ));
        assert!(!should_retry_without_stream_options(
            400,
            "{\"error\":{\"message\":\"Invalid model\"}}"
        ));
        assert!(!should_retry_without_stream_options(429, "rate limited"));
    }
}
