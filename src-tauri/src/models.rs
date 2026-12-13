use serde::{Deserialize, Serialize};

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
pub struct AppPreferences {
    pub summon_shortcut: String,
    pub always_on_top: bool,
    pub launch_at_login: bool,
    pub minimize_to_tray: bool,
    pub default_model: String,
    pub sidebar_collapsed: bool,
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
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppBootstrapState {
    pub has_api_key: bool,
    pub preferences: AppPreferences,
    pub sessions: Vec<Session>,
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
}
