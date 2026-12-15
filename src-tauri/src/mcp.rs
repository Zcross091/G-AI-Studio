use std::collections::{HashMap, VecDeque};
use std::process::Stdio;
use std::sync::Arc;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use reqwest::Client;
use serde_json::{json, Value};
use tokio::io::{AsyncBufReadExt, AsyncReadExt, AsyncWriteExt, BufReader};
use tokio::net::TcpListener;
use tokio::process::{Child, ChildStdin, ChildStdout, Command};
use tokio::sync::{oneshot, Mutex};
use url::Url;

use crate::models::{McpServerConfig, McpTestResult, McpToolInfo};

const MCP_CLIENT_VERSION: &str = env!("CARGO_PKG_VERSION");

#[derive(Clone)]
struct RelayJob {
    job_id: String,
    method: String,
    tool_name: Option<String>,
    arguments: Option<Value>,
}

pub struct RobloxRelayState {
    bound_port: Option<u16>,
    last_studio_poll_ms: u64,
    pending_jobs: VecDeque<RelayJob>,
    waiters: HashMap<String, oneshot::Sender<Value>>,
    job_counter: u64,
}

impl RobloxRelayState {
    fn new() -> Self {
        Self {
            bound_port: None,
            last_studio_poll_ms: 0,
            pending_jobs: VecDeque::new(),
            waiters: HashMap::new(),
            job_counter: 0,
        }
    }
}

pub type SharedRobloxRelay = Arc<Mutex<RobloxRelayState>>;

pub fn new_roblox_relay() -> SharedRobloxRelay {
    Arc::new(Mutex::new(RobloxRelayState::new()))
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

pub fn classify_tool_read_only(
    name: &str,
    read_only_hint: Option<bool>,
    destructive_hint: Option<bool>,
) -> bool {
    if destructive_hint == Some(true) {
        return false;
    }
    if let Some(ro) = read_only_hint {
        return ro;
    }
    let lower = name.trim().to_lowercase();
    const READ_PREFIXES: &[&str] = &[
        "get_",
        "list_",
        "read_",
        "find_",
        "inspect_",
        "query_",
        "search_",
        "describe_",
        "check_",
        "ping",
        "status",
    ];
    READ_PREFIXES.iter().any(|p| lower.starts_with(p))
}

pub fn effective_tool_auto_allow(config: &McpServerConfig, tool: &McpToolInfo) -> bool {
    if let Some(policy) = config.tool_policies.get(&tool.name) {
        return match policy.as_str() {
            "auto_allow" => true,
            "ask" | "deny" => false,
            _ => tool.classified_read_only,
        };
    }
    tool.classified_read_only
}

fn parse_tool_info(raw: &Value) -> Option<McpToolInfo> {
    let name = raw.get("name")?.as_str()?.trim().to_string();
    if name.is_empty() {
        return None;
    }
    let description = raw
        .get("description")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    let input_schema = raw
        .get("inputSchema")
        .cloned()
        .unwrap_or_else(|| json!({ "type": "object", "properties": {} }));
    let read_only_hint = raw
        .pointer("/annotations/readOnlyHint")
        .and_then(|v| v.as_bool());
    let destructive_hint = raw
        .pointer("/annotations/destructiveHint")
        .and_then(|v| v.as_bool());
    let classified_read_only = classify_tool_read_only(&name, read_only_hint, destructive_hint);

    Some(McpToolInfo {
        name,
        description,
        input_schema,
        read_only_hint,
        destructive_hint,
        classified_read_only,
    })
}

fn parse_port_from_url(raw_url: &str, fallback: u16) -> u16 {
    Url::parse(raw_url.trim())
        .ok()
        .and_then(|u| u.port_or_known_default())
        .unwrap_or(fallback)
}

fn is_localhost_url(raw_url: &str) -> bool {
    Url::parse(raw_url.trim())
        .ok()
        .and_then(|u| {
            u.host_str()
                .map(|h| h == "127.0.0.1" || h == "localhost" || h == "::1" || h == "[::1]")
        })
        .unwrap_or(false)
}

fn effective_timeout(config: &McpServerConfig) -> Duration {
    let secs = if config.timeout_secs == 0 {
        30
    } else {
        config.timeout_secs.clamp(5, 300)
    };
    Duration::from_secs(secs)
}

fn validate_http_url(raw_url: &str) -> Result<Url, String> {
    let trimmed = raw_url.trim();
    if trimmed.is_empty() {
        return Err("HTTP endpoint URL is required.".to_string());
    }
    let parsed = Url::parse(trimmed).map_err(|e| format!("Invalid MCP URL '{trimmed}': {e}"))?;
    match parsed.scheme() {
        "http" | "https" => {}
        other => {
            return Err(format!(
                "Unsupported MCP URL scheme '{other}'. Use http:// or https://."
            ))
        }
    }
    if parsed.host_str().unwrap_or("").is_empty() {
        return Err(format!("MCP URL '{trimmed}' is missing a host."));
    }
    Ok(parsed)
}

pub async fn ensure_roblox_relay(relay: &SharedRobloxRelay, port: u16) -> Result<(), String> {
    {
        let guard = relay.lock().await;
        if guard.bound_port == Some(port) {
            return Ok(());
        }
    }

    let listener = TcpListener::bind(("127.0.0.1", port))
        .await
        .map_err(|e| format!("Could not start Roblox Studio bridge listener on 127.0.0.1:{port}: {e}"))?;

    {
        let mut guard = relay.lock().await;
        guard.bound_port = Some(port);
    }

    let relay_clone = Arc::clone(relay);
    tauri::async_runtime::spawn(async move {
        loop {
            let Ok((mut socket, _addr)) = listener.accept().await else {
                break;
            };
            let relay_req = Arc::clone(&relay_clone);
            tauri::async_runtime::spawn(async move {
                let mut buf = vec![0u8; 65536];
                let Ok(n) = socket.read(&mut buf).await else {
                    return;
                };
                if n == 0 {
                    return;
                }
                let raw = String::from_utf8_lossy(&buf[..n]).to_string();
                let (head, initial_body) = match raw.split_once("\r\n\r\n") {
                    Some((h, b)) => (h.to_string(), b.to_string()),
                    None => (raw.clone(), String::new()),
                };

                let mut lines = head.lines();
                let request_line = lines.next().unwrap_or("");
                let mut parts = request_line.split_whitespace();
                let method = parts.next().unwrap_or("GET");
                let path = parts.next().unwrap_or("/");

                let content_length: usize = lines
                    .find_map(|line| {
                        let (k, v) = line.split_once(':')?;
                        if k.trim().eq_ignore_ascii_case("Content-Length") {
                            v.trim().parse::<usize>().ok()
                        } else {
                            None
                        }
                    })
                    .unwrap_or(0);

                let mut body_bytes = initial_body.into_bytes();
                while body_bytes.len() < content_length {
                    let mut extra = vec![0u8; (content_length - body_bytes.len()).min(32768)];
                    let Ok(m) = socket.read(&mut extra).await else {
                        break;
                    };
                    if m == 0 {
                        break;
                    }
                    body_bytes.extend_from_slice(&extra[..m]);
                }
                let body_str = String::from_utf8_lossy(&body_bytes).to_string();

                let (status_line, resp_body) = if method == "GET" && path.starts_with("/plugin/poll") {
                    let mut guard = relay_req.lock().await;
                    guard.last_studio_poll_ms = now_ms();
                    if let Some(job) = guard.pending_jobs.pop_front() {
                        let payload = json!({
                            "jobId": job.job_id,
                            "method": job.method,
                            "toolName": job.tool_name,
                            "arguments": job.arguments,
                        });
                        ("200 OK", payload.to_string())
                    } else {
                        ("204 No Content", String::new())
                    }
                } else if method == "POST" && path.starts_with("/plugin/reply") {
                    if let Ok(val) = serde_json::from_str::<Value>(&body_str) {
                        if let Some(job_id) = val.get("jobId").and_then(|v| v.as_str()) {
                            let result = val.get("result").cloned().unwrap_or(Value::Null);
                            let mut guard = relay_req.lock().await;
                            guard.last_studio_poll_ms = now_ms();
                            if let Some(tx) = guard.waiters.remove(job_id) {
                                let _ = tx.send(result);
                            }
                        }
                    }
                    ("200 OK", "{\"ok\":true}".to_string())
                } else {
                    ("404 Not Found", "{\"error\":\"Unknown relay endpoint\"}".to_string())
                };

                let http = format!(
                    "HTTP/1.1 {status_line}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{resp_body}",
                    resp_body.len()
                );
                let _ = socket.write_all(http.as_bytes()).await;
                let _ = socket.shutdown().await;
            });
        }
    });

    Ok(())
}

async fn enqueue_roblox_job(
    relay: &SharedRobloxRelay,
    port: u16,
    timeout: Duration,
    method: &str,
    tool_name: Option<&str>,
    arguments: Option<Value>,
) -> Result<Value, String> {
    ensure_roblox_relay(relay, port).await?;

    let rx = {
        let mut guard = relay.lock().await;
        let age_ms = now_ms().saturating_sub(guard.last_studio_poll_ms);
        if guard.last_studio_poll_ms == 0 || age_ms > 5000 {
            return Err(format!(
                "Roblox Studio plugin is not polling on port {port} yet. Export GAIStudioMCP.server.lua to %LOCALAPPDATA%\\Roblox\\Plugins, enable HTTP Requests in Studio, and keep a place open."
            ));
        }
        guard.job_counter += 1;
        let job_id = format!("rbx-job-{}", guard.job_counter);
        let (tx, rx) = oneshot::channel();
        guard.waiters.insert(job_id.clone(), tx);
        guard.pending_jobs.push_back(RelayJob {
            job_id,
            method: method.to_string(),
            tool_name: tool_name.map(|s| s.to_string()),
            arguments,
        });
        rx
    };

    tokio::time::timeout(timeout, rx)
        .await
        .map_err(|_| "Roblox Studio plugin timed out waiting to execute command.".to_string())?
        .map_err(|_| "Roblox Studio plugin response channel dropped.".to_string())
}

fn parse_http_rpc_response(text: &str, target_id: u64) -> Result<Value, String> {
    let trimmed = text.trim();
    if trimmed.is_empty() {
        return Ok(Value::Null);
    }
    if let Ok(val) = serde_json::from_str::<Value>(trimmed) {
        return Ok(val);
    }
    for line in trimmed.lines() {
        if let Some(data) = line.strip_prefix("data:") {
            let candidate = data.trim();
            if candidate.is_empty() || candidate == "[DONE]" {
                continue;
            }
            if let Ok(val) = serde_json::from_str::<Value>(candidate) {
                if val.get("id").and_then(|v| v.as_u64()) == Some(target_id) || val.get("result").is_some() || val.get("error").is_some() {
                    return Ok(val);
                }
            }
        }
    }
    Err("MCP server returned an unreadable HTTP response.".to_string())
}

async fn http_rpc_call(
    client: &Client,
    config: &McpServerConfig,
    session_id: &mut Option<String>,
    req_id: Option<u64>,
    method: &str,
    params: Value,
) -> Result<Value, String> {
    let parsed_url = validate_http_url(&config.url)?;
    let url = parsed_url.as_str();

    let mut body = json!({
        "jsonrpc": "2.0",
        "method": method,
        "params": params,
    });
    if let Some(id) = req_id {
        body["id"] = json!(id);
    }

    let mut builder = client
        .post(url)
        .header("Content-Type", "application/json")
        .header("Accept", "application/json, text/event-stream");

    if let Some(sid) = session_id.as_ref() {
        builder = builder.header("Mcp-Session-Id", sid);
    }
    for (k, v) in &config.headers {
        if !k.trim().is_empty() {
            builder = builder.header(k.trim(), v);
        }
    }

    let resp = builder
        .json(&body)
        .send()
        .await
        .map_err(|e| format!("Could not reach MCP endpoint '{url}': {e}"))?;

    if let Some(new_sid) = resp
        .headers()
        .get("mcp-session-id")
        .and_then(|v| v.to_str().ok())
    {
        *session_id = Some(new_sid.to_string());
    }

    let status = resp.status();
    let text = resp.text().await.unwrap_or_default();
    if !status.is_success() {
        return Err(format!("MCP HTTP {status}: {text}"));
    }
    if req_id.is_none() {
        return Ok(Value::Null);
    }

    let parsed = parse_http_rpc_response(&text, req_id.unwrap_or(1))?;
    if let Some(err) = parsed.get("error") {
        let msg = err
            .get("message")
            .and_then(|m| m.as_str())
            .unwrap_or("MCP RPC error");
        return Err(msg.to_string());
    }
    Ok(parsed.get("result").cloned().unwrap_or(Value::Null))
}

#[cfg(windows)]
fn normalize_stdio_command(raw: &str) -> String {
    let trimmed = raw.trim();
    match trimmed.to_lowercase().as_str() {
        "npx" => "npx.cmd".to_string(),
        "npm" => "npm.cmd".to_string(),
        "pnpm" => "pnpm.cmd".to_string(),
        "yarn" => "yarn.cmd".to_string(),
        _ => trimmed.to_string(),
    }
}

#[cfg(not(windows))]
fn normalize_stdio_command(raw: &str) -> String {
    raw.trim().to_string()
}

async fn read_stdio_rpc_response(
    lines: &mut tokio::io::Lines<BufReader<ChildStdout>>,
    expected_id: u64,
    timeout: Duration,
) -> Result<Value, String> {
    let fut = async {
        while let Some(line) = lines
            .next_line()
            .await
            .map_err(|e| format!("Failed reading MCP stdout: {e}"))?
        {
            let trimmed = line.trim();
            if trimmed.is_empty() || !trimmed.starts_with('{') {
                continue;
            }
            if let Ok(val) = serde_json::from_str::<Value>(trimmed) {
                if val.get("id").and_then(|v| v.as_u64()) == Some(expected_id) {
                    if let Some(err) = val.get("error") {
                        let msg = err
                            .get("message")
                            .and_then(|m| m.as_str())
                            .unwrap_or("MCP stdio error");
                        return Err(msg.to_string());
                    }
                    return Ok(val.get("result").cloned().unwrap_or(Value::Null));
                }
            }
        }
        Err("MCP server exited before responding.".to_string())
    };
    tokio::time::timeout(timeout, fut)
        .await
        .map_err(|_| "Timed out waiting for stdio MCP server response.".to_string())?
}

struct PersistentStdioClient {
    child: Child,
    stdin: ChildStdin,
    stdout_lines: tokio::io::Lines<BufReader<ChildStdout>>,
    stderr_ring: Arc<Mutex<VecDeque<String>>>,
    next_id: u64,
}

impl PersistentStdioClient {
    async fn spawn_and_init(config: &McpServerConfig) -> Result<(Self, Option<String>), String> {
        let raw_cmd = config.command.trim();
        if raw_cmd.is_empty() {
            return Err("Stdio MCP command is required.".to_string());
        }

        let mut cmd = Command::new(normalize_stdio_command(raw_cmd));
        cmd.args(&config.args)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .kill_on_drop(true);

        if !config.cwd.trim().is_empty() {
            cmd.current_dir(config.cwd.trim());
        }
        for (k, v) in &config.env {
            if !k.trim().is_empty() {
                cmd.env(k.trim(), v);
            }
        }
        #[cfg(windows)]
        {
            cmd.creation_flags(0x0800_0000);
        }

        let mut child = cmd
            .spawn()
            .map_err(|e| format!("Failed to start '{raw_cmd}': {e}"))?;

        let mut stdin = child
            .stdin
            .take()
            .ok_or_else(|| "Failed to attach stdin to MCP process.".to_string())?;
        let stdout = child
            .stdout
            .take()
            .ok_or_else(|| "Failed to attach stdout to MCP process.".to_string())?;
        let stderr = child.stderr.take();

        let stderr_ring: Arc<Mutex<VecDeque<String>>> =
            Arc::new(Mutex::new(VecDeque::with_capacity(25)));
        if let Some(err_stream) = stderr {
            let ring_clone = Arc::clone(&stderr_ring);
            tauri::async_runtime::spawn(async move {
                let mut reader = BufReader::new(err_stream).lines();
                while let Ok(Some(line)) = reader.next_line().await {
                    let mut guard = ring_clone.lock().await;
                    if guard.len() >= 25 {
                        guard.pop_front();
                    }
                    guard.push_back(line);
                }
            });
        }

        let mut stdout_lines = BufReader::new(stdout).lines();
        let timeout = effective_timeout(config);

        let init_req = json!({
            "jsonrpc": "2.0",
            "id": 1,
            "method": "initialize",
            "params": {
                "protocolVersion": "2024-11-05",
                "capabilities": {},
                "clientInfo": { "name": "g-ai-studio", "version": MCP_CLIENT_VERSION }
            }
        });
        stdin
            .write_all(format!("{init_req}\n").as_bytes())
            .await
            .map_err(|e| format!("Failed writing initialize to MCP stdin: {e}"))?;
        let _ = stdin.flush().await;

        let init_res = match read_stdio_rpc_response(&mut stdout_lines, 1, timeout).await {
            Ok(v) => v,
            Err(e) => {
                let tail = stderr_ring
                    .lock()
                    .await
                    .iter()
                    .cloned()
                    .collect::<Vec<_>>()
                    .join("\n");
                let _ = child.kill().await;
                return Err(if tail.is_empty() {
                    e
                } else {
                    format!("{e}\n{tail}")
                });
            }
        };

        let server_info = init_res
            .pointer("/serverInfo/name")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string());

        let initialized_notif = json!({
            "jsonrpc": "2.0",
            "method": "notifications/initialized",
            "params": {}
        });
        let _ = stdin
            .write_all(format!("{initialized_notif}\n").as_bytes())
            .await;
        let _ = stdin.flush().await;

        Ok((
            Self {
                child,
                stdin,
                stdout_lines,
                stderr_ring,
                next_id: 2,
            },
            server_info,
        ))
    }

    async fn send_request(
        &mut self,
        method: &str,
        params: Value,
        timeout: Duration,
    ) -> Result<Value, String> {
        let req_id = self.next_id;
        self.next_id = self.next_id.saturating_add(1);

        let payload = json!({
            "jsonrpc": "2.0",
            "id": req_id,
            "method": method,
            "params": params,
        });
        self.stdin
            .write_all(format!("{payload}\n").as_bytes())
            .await
            .map_err(|e| format!("Failed sending {method} to MCP server: {e}"))?;
        let _ = self.stdin.flush().await;

        read_stdio_rpc_response(&mut self.stdout_lines, req_id, timeout).await
    }

    fn is_exited(&mut self) -> bool {
        matches!(self.child.try_wait(), Ok(Some(_)))
    }

    async fn stderr_tail(&self) -> Option<String> {
        let tail_vec: Vec<String> = self.stderr_ring.lock().await.iter().cloned().collect();
        if tail_vec.is_empty() {
            None
        } else {
            Some(tail_vec.join("\n"))
        }
    }

    async fn shutdown(mut self) {
        drop(self.stdin);
        let _ = self.child.kill().await;
    }
}

struct PersistentHttpSession {
    client: Client,
    session_id: Option<String>,
    next_id: u64,
}

/// Reuses initialized stdio child processes and HTTP MCP sessions across an entire
/// agentic stream so stateful servers (e.g. git, filesystem, databases) preserve state
/// and avoid repeated process cold starts between tool calls.
pub struct McpSessionPool {
    stdio: HashMap<String, PersistentStdioClient>,
    http: HashMap<String, PersistentHttpSession>,
}

impl McpSessionPool {
    pub fn new() -> Self {
        Self {
            stdio: HashMap::new(),
            http: HashMap::new(),
        }
    }

    pub async fn call_tool(
        &mut self,
        config: &McpServerConfig,
        roblox_relay: &SharedRobloxRelay,
        tool_name: &str,
        arguments: Value,
    ) -> Result<String, String> {
        let timeout = effective_timeout(config);

        if config.transport == "stdio" {
            let needs_spawn = match self.stdio.get_mut(&config.id) {
                Some(client) => client.is_exited(),
                None => true,
            };
            if needs_spawn {
                if let Some(dead) = self.stdio.remove(&config.id) {
                    dead.shutdown().await;
                }
                let (client, _) = PersistentStdioClient::spawn_and_init(config).await?;
                self.stdio.insert(config.id.clone(), client);
            }

            let res = {
                let client = self
                    .stdio
                    .get_mut(&config.id)
                    .ok_or_else(|| "MCP stdio session unavailable.".to_string())?;
                client
                    .send_request(
                        "tools/call",
                        json!({ "name": tool_name, "arguments": arguments }),
                        timeout,
                    )
                    .await
            };

            return match res {
                Ok(val) => format_tool_output(&val),
                Err(err) => {
                    let should_drop = self
                        .stdio
                        .get_mut(&config.id)
                        .map(|c| c.is_exited() || err.contains("exited before responding") || err.contains("Failed sending"))
                        .unwrap_or(false);
                    if should_drop {
                        if let Some(dead) = self.stdio.remove(&config.id) {
                            let tail = dead.stderr_tail().await;
                            dead.shutdown().await;
                            if let Some(t) = tail {
                                return Err(format!("{err}\n{t}"));
                            }
                        }
                    }
                    Err(err)
                }
            };
        }

        if config.preset_kind == "roblox" && is_localhost_url(&config.url) {
            let port = parse_port_from_url(&config.url, 44755);
            let res = enqueue_roblox_job(
                roblox_relay,
                port,
                timeout,
                "tools/call",
                Some(tool_name),
                Some(arguments),
            )
            .await?;
            return format_tool_output(&res);
        }

        if !self.http.contains_key(&config.id) {
            let client = Client::builder()
                .timeout(timeout)
                .build()
                .map_err(|e| format!("HTTP client error: {e}"))?;
            let mut session_id: Option<String> = None;
            let _ = http_rpc_call(
                &client,
                config,
                &mut session_id,
                Some(1),
                "initialize",
                json!({
                    "protocolVersion": "2024-11-05",
                    "capabilities": {},
                    "clientInfo": { "name": "g-ai-studio", "version": MCP_CLIENT_VERSION }
                }),
            )
            .await?;

            let _ = http_rpc_call(
                &client,
                config,
                &mut session_id,
                None,
                "notifications/initialized",
                json!({}),
            )
            .await;

            self.http.insert(
                config.id.clone(),
                PersistentHttpSession {
                    client,
                    session_id,
                    next_id: 2,
                },
            );
        }

        let res = {
            let session = self
                .http
                .get_mut(&config.id)
                .ok_or_else(|| "MCP HTTP session unavailable.".to_string())?;
            let req_id = session.next_id;
            session.next_id = session.next_id.saturating_add(1);
            http_rpc_call(
                &session.client,
                config,
                &mut session.session_id,
                Some(req_id),
                "tools/call",
                json!({
                    "name": tool_name,
                    "arguments": arguments,
                }),
            )
            .await
        };

        match res {
            Ok(val) => format_tool_output(&val),
            Err(err) => {
                if err.contains("Could not reach MCP endpoint") || err.contains("MCP HTTP 404") {
                    self.http.remove(&config.id);
                }
                Err(err)
            }
        }
    }

    pub async fn shutdown(&mut self) {
        let stdio_clients: Vec<PersistentStdioClient> =
            self.stdio.drain().map(|(_, c)| c).collect();
        for client in stdio_clients {
            client.shutdown().await;
        }
        self.http.clear();
    }
}

async fn run_stdio_sequence(
    config: &McpServerConfig,
    tool_call: Option<(&str, Value)>,
) -> Result<(Option<String>, Vec<McpToolInfo>, Option<Value>, Option<String>), String> {
    let (mut client, server_info) = PersistentStdioClient::spawn_and_init(config).await?;
    let timeout = effective_timeout(config);

    let mut tools = Vec::new();
    let mut call_result = None;

    let op_res: Result<(), String> = if let Some((t_name, t_args)) = tool_call {
        match client
            .send_request(
                "tools/call",
                json!({ "name": t_name, "arguments": t_args }),
                timeout,
            )
            .await
        {
            Ok(val) => {
                call_result = Some(val);
                Ok(())
            }
            Err(e) => Err(e),
        }
    } else {
        match client.send_request("tools/list", json!({}), timeout).await {
            Ok(list_res) => {
                if let Some(arr) = list_res.get("tools").and_then(|v| v.as_array()) {
                    tools = arr.iter().filter_map(parse_tool_info).collect();
                }
                Ok(())
            }
            Err(e) => Err(e),
        }
    };

    let stderr_tail = client.stderr_tail().await;
    client.shutdown().await;

    op_res?;
    Ok((server_info, tools, call_result, stderr_tail))
}

pub async fn test_server_connection(
    config: &McpServerConfig,
    roblox_relay: &SharedRobloxRelay,
) -> McpTestResult {
    let start = Instant::now();

    if config.transport == "stdio" {
        return match run_stdio_sequence(config, None).await {
            Ok((server_info, tools, _, stderr_tail)) => McpTestResult {
                ok: true,
                latency_ms: start.elapsed().as_millis() as u64,
                server_info,
                tools,
                error: None,
                stderr_tail,
            },
            Err(err) => McpTestResult {
                ok: false,
                latency_ms: start.elapsed().as_millis() as u64,
                server_info: None,
                tools: Vec::new(),
                error: Some(err),
                stderr_tail: None,
            },
        };
    }

    let timeout = effective_timeout(config);

    if config.preset_kind == "roblox" && is_localhost_url(&config.url) {
        let port = parse_port_from_url(&config.url, 44755);
        return match enqueue_roblox_job(roblox_relay, port, timeout, "tools/list", None, None).await {
            Ok(res) => {
                let tools = res
                    .get("tools")
                    .and_then(|v| v.as_array())
                    .map(|arr| arr.iter().filter_map(parse_tool_info).collect())
                    .unwrap_or_default();
                McpTestResult {
                    ok: true,
                    latency_ms: start.elapsed().as_millis() as u64,
                    server_info: Some("Roblox Studio Plugin Bridge".to_string()),
                    tools,
                    error: None,
                    stderr_tail: None,
                }
            }
            Err(err) => McpTestResult {
                ok: false,
                latency_ms: start.elapsed().as_millis() as u64,
                server_info: None,
                tools: Vec::new(),
                error: Some(err),
                stderr_tail: None,
            },
        };
    }

    let client = match Client::builder().timeout(timeout).build() {
        Ok(c) => c,
        Err(e) => {
            return McpTestResult {
                ok: false,
                latency_ms: 0,
                server_info: None,
                tools: Vec::new(),
                error: Some(format!("HTTP client error: {e}")),
                stderr_tail: None,
            };
        }
    };

    let mut session_id: Option<String> = None;
    let init_res = match http_rpc_call(
        &client,
        config,
        &mut session_id,
        Some(1),
        "initialize",
        json!({
            "protocolVersion": "2024-11-05",
            "capabilities": {},
            "clientInfo": { "name": "g-ai-studio", "version": MCP_CLIENT_VERSION }
        }),
    )
    .await
    {
        Ok(v) => v,
        Err(err) => {
            return McpTestResult {
                ok: false,
                latency_ms: start.elapsed().as_millis() as u64,
                server_info: None,
                tools: Vec::new(),
                error: Some(err),
                stderr_tail: None,
            };
        }
    };

    let _ = http_rpc_call(
        &client,
        config,
        &mut session_id,
        None,
        "notifications/initialized",
        json!({}),
    )
    .await;

    let list_res = match http_rpc_call(&client, config, &mut session_id, Some(2), "tools/list", json!({})).await {
        Ok(v) => v,
        Err(err) => {
            return McpTestResult {
                ok: false,
                latency_ms: start.elapsed().as_millis() as u64,
                server_info: None,
                tools: Vec::new(),
                error: Some(err),
                stderr_tail: None,
            };
        }
    };

    let server_info = init_res
        .pointer("/serverInfo/name")
        .and_then(|v| v.as_str())
        .map(|s| s.to_string());
    let tools = list_res
        .get("tools")
        .and_then(|v| v.as_array())
        .map(|arr| arr.iter().filter_map(parse_tool_info).collect())
        .unwrap_or_default();

    McpTestResult {
        ok: true,
        latency_ms: start.elapsed().as_millis() as u64,
        server_info,
        tools,
        error: None,
        stderr_tail: None,
    }
}

fn format_tool_output(result: &Value) -> Result<String, String> {
    let is_error = result
        .get("isError")
        .and_then(|v| v.as_bool())
        .unwrap_or(false);

    let mut chunks = Vec::new();
    if let Some(arr) = result.get("content").and_then(|v| v.as_array()) {
        for item in arr {
            if let Some(t) = item.get("text").and_then(|v| v.as_str()) {
                if !t.is_empty() {
                    chunks.push(t.to_string());
                }
            } else {
                chunks.push(item.to_string());
            }
        }
    } else if !result.is_null() {
        chunks.push(result.to_string());
    }

    let joined = if chunks.is_empty() {
        "(empty tool output)".to_string()
    } else {
        chunks.join("\n")
    };

    if is_error {
        Err(joined)
    } else {
        Ok(joined)
    }
}

pub async fn call_tool(
    config: &McpServerConfig,
    roblox_relay: &SharedRobloxRelay,
    tool_name: &str,
    arguments: Value,
) -> Result<String, String> {
    if config.transport == "stdio" {
        let (_, _, maybe_result, _) =
            run_stdio_sequence(config, Some((tool_name, arguments))).await?;
        let res = maybe_result.unwrap_or(Value::Null);
        return format_tool_output(&res);
    }

    let timeout = effective_timeout(config);

    if config.preset_kind == "roblox" && is_localhost_url(&config.url) {
        let port = parse_port_from_url(&config.url, 44755);
        let res = enqueue_roblox_job(
            roblox_relay,
            port,
            timeout,
            "tools/call",
            Some(tool_name),
            Some(arguments),
        )
        .await?;
        return format_tool_output(&res);
    }

    let client = Client::builder()
        .timeout(timeout)
        .build()
        .map_err(|e| format!("HTTP client error: {e}"))?;

    let mut session_id: Option<String> = None;
    let _ = http_rpc_call(
        &client,
        config,
        &mut session_id,
        Some(1),
        "initialize",
        json!({
            "protocolVersion": "2024-11-05",
            "capabilities": {},
            "clientInfo": { "name": "g-ai-studio", "version": MCP_CLIENT_VERSION }
        }),
    )
    .await?;

    let _ = http_rpc_call(
        &client,
        config,
        &mut session_id,
        None,
        "notifications/initialized",
        json!({}),
    )
    .await;

    let res = http_rpc_call(
        &client,
        config,
        &mut session_id,
        Some(2),
        "tools/call",
        json!({
            "name": tool_name,
            "arguments": arguments,
        }),
    )
    .await?;

    format_tool_output(&res)
}

fn tool_has_no_required_args(tool: &McpToolInfo) -> bool {
    tool.input_schema
        .get("required")
        .and_then(|v| v.as_array())
        .map(|arr| arr.is_empty())
        .unwrap_or(true)
}

fn select_snapshot_candidates(tools: &[McpToolInfo]) -> Vec<&McpToolInfo> {
    const PREFERRED: &[&str] = &[
        "list_workspace",
        "get_scene_tree",
        "get_hierarchy",
        "list_outliner_actors",
        "list_roblox_studios",
        "get_place_info",
        "get_project_info",
        "get_selection",
        "get_studio_mode",
    ];

    let mut candidates: Vec<&McpToolInfo> = Vec::new();

    for &pref in PREFERRED {
        if let Some(t) = tools
            .iter()
            .find(|t| t.name == pref && tool_has_no_required_args(t))
        {
            candidates.push(t);
        }
    }

    for t in tools {
        if t.classified_read_only
            && tool_has_no_required_args(t)
            && !candidates.iter().any(|c| c.name == t.name)
        {
            candidates.push(t);
        }
    }

    candidates
}

fn truncate_chars(text: &str, max_chars: usize) -> String {
    let mut iter = text.chars();
    let prefix: String = iter.by_ref().take(max_chars).collect();
    if iter.next().is_some() {
        format!("{prefix}...\n(truncated)")
    } else {
        prefix
    }
}

pub async fn fetch_engine_snapshot(
    servers: &[McpServerConfig],
    roblox_relay: &SharedRobloxRelay,
) -> Result<String, String> {
    let active: Vec<&McpServerConfig> = servers.iter().filter(|s| s.enabled).collect();
    if active.is_empty() {
        return Err("No game engine or MCP servers are enabled. Enable one in Plugins & MCP first.".to_string());
    }

    let mut sections = Vec::new();
    for srv in active {
        let candidates = select_snapshot_candidates(&srv.discovered_tools);

        if !candidates.is_empty() {
            let mut snapshot_ok = false;
            let mut last_err = None;

            for tool in candidates.into_iter().take(3) {
                match call_tool(srv, roblox_relay, &tool.name, json!({})).await {
                    Ok(out) => {
                        let trimmed = truncate_chars(&out, 4000);
                        sections.push(format!(
                            "## {} ({})\n```json\n{}\n```",
                            srv.name, tool.name, trimmed
                        ));
                        snapshot_ok = true;
                        break;
                    }
                    Err(err) => {
                        last_err = Some(format!("{}: {}", tool.name, err));
                    }
                }
            }

            if !snapshot_ok {
                let tool_names: Vec<&str> = srv
                    .discovered_tools
                    .iter()
                    .take(15)
                    .map(|t| t.name.as_str())
                    .collect();
                let suffix = if srv.discovered_tools.len() > 15 {
                    format!(", ... (+{} more)", srv.discovered_tools.len() - 15)
                } else {
                    String::new()
                };
                sections.push(format!(
                    "## {}\nConnected ({} tools: {}{})\nSnapshot probe note: {}",
                    srv.name,
                    srv.discovered_tools.len(),
                    tool_names.join(", "),
                    suffix,
                    last_err.unwrap_or_else(|| "No zero-argument read tool succeeded.".to_string())
                ));
            }
        } else if !srv.discovered_tools.is_empty() {
            let tool_names: Vec<&str> = srv
                .discovered_tools
                .iter()
                .take(20)
                .map(|t| t.name.as_str())
                .collect();
            let suffix = if srv.discovered_tools.len() > 20 {
                format!(", ... (+{} more)", srv.discovered_tools.len() - 20)
            } else {
                String::new()
            };
            sections.push(format!(
                "## {}\nConnected ({} tools: {}{})",
                srv.name,
                srv.discovered_tools.len(),
                tool_names.join(", "),
                suffix
            ));
        } else {
            let test = test_server_connection(srv, roblox_relay).await;
            if test.ok {
                let tool_names: Vec<String> = test.tools.iter().map(|t| t.name.clone()).collect();
                sections.push(format!(
                    "## {}\nConnected ({} tools: {})",
                    srv.name,
                    tool_names.len(),
                    tool_names.join(", ")
                ));
            } else {
                sections.push(format!(
                    "## {}\nOffline: {}",
                    srv.name,
                    test.error.unwrap_or_else(|| "Unreachable".to_string())
                ));
            }
        }
    }

    Ok(sections.join("\n\n"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_http_and_remote_urls() {
        assert!(validate_http_url("https://mcp.example.com/v1/mcp").is_ok());
        assert!(validate_http_url("http://127.0.0.1:6505/mcp").is_ok());
        assert!(validate_http_url("ftp://example.com/mcp").is_err());
        assert!(validate_http_url("").is_err());
        assert!(is_localhost_url("http://localhost:6505/mcp"));
        assert!(!is_localhost_url("https://mcp.example.com/mcp"));
    }

    #[test]
    fn clamps_mcp_timeout_range() {
        let mut cfg = McpServerConfig::default();
        cfg.timeout_secs = 0;
        assert_eq!(effective_timeout(&cfg), Duration::from_secs(30));
        cfg.timeout_secs = 2;
        assert_eq!(effective_timeout(&cfg), Duration::from_secs(5));
        cfg.timeout_secs = 900;
        assert_eq!(effective_timeout(&cfg), Duration::from_secs(300));
        cfg.timeout_secs = 45;
        assert_eq!(effective_timeout(&cfg), Duration::from_secs(45));
    }

    #[test]
    fn snapshot_candidates_skip_tools_with_required_args() {
        let tools = vec![
            McpToolInfo {
                name: "get_datamodel".to_string(),
                description: "Requires datamodel_type".to_string(),
                input_schema: json!({
                    "type": "object",
                    "required": ["datamodel_type"],
                    "properties": { "datamodel_type": { "type": "string" } }
                }),
                read_only_hint: Some(true),
                destructive_hint: Some(false),
                classified_read_only: true,
            },
            McpToolInfo {
                name: "list_roblox_studios".to_string(),
                description: "List open studios".to_string(),
                input_schema: json!({ "type": "object", "properties": {} }),
                read_only_hint: Some(true),
                destructive_hint: Some(false),
                classified_read_only: true,
            },
        ];

        let picked = select_snapshot_candidates(&tools);
        assert_eq!(picked.len(), 1);
        assert_eq!(picked[0].name, "list_roblox_studios");
    }
}
