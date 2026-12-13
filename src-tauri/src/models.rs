use std::collections::HashMap;

use serde::{Deserialize, Serialize};
use serde_json::Value;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ToolCallRecord {
    pub id: String,
    pub server_id: String,
    pub server_name: String,
    pub tool_name: String,
    pub gemini_name: String,
    pub args: Value,
    pub status: String,
    pub is_read_only: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub output: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MessageTurn {
    pub id: String,
    pub role: String,
    pub text: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub thought: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub model: Option<String>,
    pub created_at: u64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tool_calls: Option<Vec<ToolCallRecord>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Session {
    pub id: String,
    pub title: String,
    pub model: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub thinking_level: Option<String>,
    pub system_instruction: String,
    pub created_at: u64,
    pub updated_at: u64,
    pub messages: Vec<MessageTurn>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OAuthProfile {
    pub email: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub picture: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StoredOAuthCredentials {
    pub client_id: String,
    #[serde(default)]
    pub client_secret: Option<String>,
    pub access_token: String,
    #[serde(default)]
    pub refresh_token: Option<String>,
    pub expires_at: u64,
    pub profile: OAuthProfile,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
#[serde(default)]
pub struct AppPreferences {
    pub summon_shortcut: String,
    pub always_on_top: bool,
    pub launch_at_login: bool,
    pub minimize_to_tray: bool,
    pub default_model: String,
    pub sidebar_collapsed: bool,
    pub auth_mode: String,
    pub oauth_client_id: String,
    pub gcp_project_id: String,
    pub studio_mode: String,
}

impl Default for AppPreferences {
    fn default() -> Self {
        Self {
            summon_shortcut: "Ctrl+Shift+G".to_string(),
            always_on_top: false,
            launch_at_login: false,
            minimize_to_tray: true,
            default_model: "gemini-4-hydrogen".to_string(),
            sidebar_collapsed: false,
            auth_mode: "apiKey".to_string(),
            oauth_client_id: String::new(),
            gcp_project_id: String::new(),
            studio_mode: "aistudio".to_string(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct McpToolInfo {
    pub name: String,
    #[serde(default)]
    pub description: String,
    #[serde(default = "default_empty_obj")]
    pub input_schema: Value,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub read_only_hint: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub destructive_hint: Option<bool>,
    #[serde(default)]
    pub classified_read_only: bool,
}

fn default_empty_obj() -> Value {
    Value::Object(serde_json::Map::new())
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
#[serde(default)]
pub struct McpServerConfig {
    pub id: String,
    pub name: String,
    pub preset_kind: String,
    pub transport: String,
    pub enabled: bool,
    pub url: String,
    pub headers: HashMap<String, String>,
    pub command: String,
    pub args: Vec<String>,
    pub env: HashMap<String, String>,
    pub cwd: String,
    pub tool_policies: HashMap<String, String>,
    pub discovered_tools: Vec<McpToolInfo>,
    pub last_status: String,
    pub last_error: Option<String>,
    pub last_latency_ms: Option<u64>,
}

impl Default for McpServerConfig {
    fn default() -> Self {
        Self {
            id: String::new(),
            name: String::new(),
            preset_kind: "custom".to_string(),
            transport: "stdio".to_string(),
            enabled: false,
            url: String::new(),
            headers: HashMap::new(),
            command: String::new(),
            args: Vec::new(),
            env: HashMap::new(),
            cwd: String::new(),
            tool_policies: HashMap::new(),
            discovered_tools: Vec::new(),
            last_status: "disconnected".to_string(),
            last_error: None,
            last_latency_ms: None,
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct McpTestResult {
    pub ok: bool,
    pub latency_ms: u64,
    pub server_info: Option<String>,
    pub tools: Vec<McpToolInfo>,
    pub error: Option<String>,
    pub stderr_tail: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BridgeFile {
    pub relative_path: String,
    pub content: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BridgeTemplate {
    pub preset_kind: String,
    pub engine_name: String,
    pub default_port: u16,
    pub install_hint: String,
    pub suggested_target_dir: String,
    pub files: Vec<BridgeFile>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppBootstrapState {
    pub has_api_key: bool,
    pub oauth_profile: Option<OAuthProfile>,
    pub preferences: AppPreferences,
    pub sessions: Vec<Session>,
    pub mcp_servers: Vec<McpServerConfig>,
    pub shortcut_error: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GeminiTurnInput {
    pub role: String,
    pub text: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GeminiStreamRequest {
    pub stream_id: String,
    pub session_id: String,
    pub turn_id: String,
    pub model: String,
    pub system_instruction: String,
    pub thinking_level: Option<String>,
    pub history: Vec<GeminiTurnInput>,
    #[serde(default)]
    pub use_mcp_tools: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GeminiStreamEvent {
    pub stream_id: String,
    pub session_id: String,
    pub turn_id: String,
    pub kind: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub text: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tool_call: Option<ToolCallRecord>,
}
