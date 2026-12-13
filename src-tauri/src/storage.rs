use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;

use keyring::Entry;
use tauri::{AppHandle, Manager};

use crate::models::{AppPreferences, McpServerConfig, Session, StoredOAuthCredentials};

const KEYRING_SERVICE: &str = "app.gaistudio.desktop";
const KEYRING_API_KEY_ACCOUNT: &str = "gemini_api_key";
const KEYRING_OAUTH_ACCOUNT: &str = "google_oauth_credentials";

fn data_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve local app data directory: {e}"))?;
    if !dir.exists() {
        fs::create_dir_all(&dir)
            .map_err(|e| format!("Failed to create app data directory: {e}"))?;
    }
    Ok(dir)
}

fn atomic_write(path: &PathBuf, content: &str) -> Result<(), String> {
    let tmp = path.with_extension("json.tmp");
    fs::write(&tmp, content).map_err(|e| format!("Failed to write temporary store file: {e}"))?;
    if path.exists() {
        let _ = fs::remove_file(path);
    }
    fs::rename(&tmp, path).map_err(|e| format!("Failed to finalize local store file: {e}"))
}

pub fn load_sessions(app: &AppHandle) -> Vec<Session> {
    let Ok(dir) = data_dir(app) else {
        return Vec::new();
    };
    let path = dir.join("sessions.json");
    let Ok(raw) = fs::read_to_string(path) else {
        return Vec::new();
    };
    serde_json::from_str::<Vec<Session>>(&raw).unwrap_or_default()
}

pub fn save_sessions(app: &AppHandle, sessions: &[Session]) -> Result<(), String> {
    let dir = data_dir(app)?;
    let path = dir.join("sessions.json");
    let json = serde_json::to_string_pretty(sessions)
        .map_err(|e| format!("Failed to serialize sessions: {e}"))?;
    atomic_write(&path, &json)
}

pub fn load_preferences(app: &AppHandle) -> AppPreferences {
    let Ok(dir) = data_dir(app) else {
        return AppPreferences::default();
    };
    let path = dir.join("preferences.json");
    let Ok(raw) = fs::read_to_string(path) else {
        return AppPreferences::default();
    };
    serde_json::from_str::<AppPreferences>(&raw).unwrap_or_default()
}

pub fn save_preferences(app: &AppHandle, prefs: &AppPreferences) -> Result<(), String> {
    let dir = data_dir(app)?;
    let path = dir.join("preferences.json");
    let json = serde_json::to_string_pretty(prefs)
        .map_err(|e| format!("Failed to serialize preferences: {e}"))?;
    atomic_write(&path, &json)
}

pub fn default_mcp_presets() -> Vec<McpServerConfig> {
    vec![
        McpServerConfig {
            id: "preset-roblox".to_string(),
            name: "Roblox Studio".to_string(),
            preset_kind: "roblox".to_string(),
            transport: "http".to_string(),
            enabled: false,
            url: "http://127.0.0.1:44755/mcp".to_string(),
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
        },
        McpServerConfig {
            id: "preset-godot".to_string(),
            name: "Godot 4".to_string(),
            preset_kind: "godot".to_string(),
            transport: "http".to_string(),
            enabled: false,
            url: "http://127.0.0.1:6505/mcp".to_string(),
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
        },
        McpServerConfig {
            id: "preset-unity".to_string(),
            name: "Unity Editor".to_string(),
            preset_kind: "unity".to_string(),
            transport: "http".to_string(),
            enabled: false,
            url: "http://127.0.0.1:6506/mcp".to_string(),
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
        },
        McpServerConfig {
            id: "preset-unreal".to_string(),
            name: "Unreal Engine".to_string(),
            preset_kind: "unreal".to_string(),
            transport: "http".to_string(),
            enabled: false,
            url: "http://127.0.0.1:6507/mcp".to_string(),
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
        },
    ]
}

pub fn load_mcp_servers(app: &AppHandle) -> Vec<McpServerConfig> {
    let Ok(dir) = data_dir(app) else {
        return default_mcp_presets();
    };
    let path = dir.join("mcp_servers.json");
    if !path.exists() {
        let defaults = default_mcp_presets();
        let _ = save_mcp_servers(app, &defaults);
        return defaults;
    }
    let Ok(raw) = fs::read_to_string(path) else {
        return default_mcp_presets();
    };
    let parsed = serde_json::from_str::<Vec<McpServerConfig>>(&raw).unwrap_or_default();
    if parsed.is_empty() {
        default_mcp_presets()
    } else {
        parsed
    }
}

pub fn save_mcp_servers(app: &AppHandle, servers: &[McpServerConfig]) -> Result<(), String> {
    let dir = data_dir(app)?;
    let path = dir.join("mcp_servers.json");
    let json = serde_json::to_string_pretty(servers)
        .map_err(|e| format!("Failed to serialize MCP servers: {e}"))?;
    atomic_write(&path, &json)
}

fn keyring_entry(account: &str) -> Result<Entry, String> {
    Entry::new(KEYRING_SERVICE, account)
        .map_err(|e| format!("Windows Credential Manager unavailable: {e}"))
}

pub fn has_api_key() -> bool {
    match keyring_entry(KEYRING_API_KEY_ACCOUNT) {
        Ok(entry) => matches!(entry.get_password(), Ok(val) if !val.trim().is_empty()),
        Err(_) => false,
    }
}

pub fn read_api_key() -> Result<String, String> {
    let entry = keyring_entry(KEYRING_API_KEY_ACCOUNT)?;
    let val = entry.get_password().map_err(|e| match e {
        keyring::Error::NoEntry => {
            "No Gemini API key saved yet. Open Settings to add your personal Gemini API key or sign in with Google."
                .to_string()
        }
        other => format!("Failed to read Gemini API key from Windows Credential Manager: {other}"),
    })?;
    let trimmed = val.trim().to_string();
    if trimmed.is_empty() {
        return Err(
            "Saved Gemini API key is empty. Open Settings to enter a valid key.".to_string(),
        );
    }
    Ok(trimmed)
}

pub fn save_api_key(api_key: &str) -> Result<(), String> {
    let trimmed = api_key.trim();
    if trimmed.is_empty() {
        return Err("API key cannot be empty.".to_string());
    }
    let entry = keyring_entry(KEYRING_API_KEY_ACCOUNT)?;
    entry
        .set_password(trimmed)
        .map_err(|e| format!("Failed to store Gemini API key in Windows Credential Manager: {e}"))
}

pub fn clear_api_key() -> Result<(), String> {
    let entry = keyring_entry(KEYRING_API_KEY_ACCOUNT)?;
    match entry.delete_credential() {
        Ok(_) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(format!(
            "Failed to clear Gemini API key from Windows Credential Manager: {e}"
        )),
    }
}

pub fn load_oauth_credentials() -> Option<StoredOAuthCredentials> {
    let entry = keyring_entry(KEYRING_OAUTH_ACCOUNT).ok()?;
    let raw = entry.get_password().ok()?;
    serde_json::from_str::<StoredOAuthCredentials>(&raw).ok()
}

pub fn save_oauth_credentials(creds: &StoredOAuthCredentials) -> Result<(), String> {
    let entry = keyring_entry(KEYRING_OAUTH_ACCOUNT)?;
    let json = serde_json::to_string(creds)
        .map_err(|e| format!("Failed to serialize OAuth credentials: {e}"))?;
    entry
        .set_password(&json)
        .map_err(|e| format!("Failed to store Google OAuth tokens in Windows Credential Manager: {e}"))
}

pub fn clear_oauth_credentials() -> Result<(), String> {
    let entry = keyring_entry(KEYRING_OAUTH_ACCOUNT)?;
    match entry.delete_credential() {
        Ok(_) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(format!(
            "Failed to clear Google OAuth tokens from Windows Credential Manager: {e}"
        )),
    }
}
