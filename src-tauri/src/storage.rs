use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;

use keyring::Entry;
use tauri::{AppHandle, Manager};

use crate::models::{
    ApiKeyEntry, AppPreferences, McpServerConfig, Session, StoredOAuthCredentials,
    StoredServiceAccount,
};

const KEYRING_SERVICE: &str = "app.gaistudio.desktop";
const KEYRING_API_KEY_ACCOUNT: &str = "gemini_api_key";
const KEYRING_OAUTH_ACCOUNT: &str = "google_oauth_credentials";
const KEYRING_SERVICE_ACCOUNT: &str = "google_service_account_credentials";
const KEYRING_FREELLMAPI_ACCOUNT: &str = "freellmapi_api_key";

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
    let mut parsed: AppPreferences = serde_json::from_str(&raw).unwrap_or_default();
    // Ensure keys map is initialized (for old files without keys field)
    if parsed.keys.is_empty() {
        parsed.keys = HashMap::new();
    }
    parsed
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
            ..Default::default()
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
            ..Default::default()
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
            ..Default::default()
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
            ..Default::default()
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

pub fn load_bridge_overrides(app: &AppHandle) -> HashMap<String, HashMap<String, String>> {
    let Ok(dir) = data_dir(app) else {
        return HashMap::new();
    };
    let path = dir.join("bridge_overrides.json");
    let Ok(raw) = fs::read_to_string(path) else {
        return HashMap::new();
    };
    serde_json::from_str::<HashMap<String, HashMap<String, String>>>(&raw).unwrap_or_default()
}

pub fn save_bridge_overrides(
    app: &AppHandle,
    overrides: &HashMap<String, HashMap<String, String>>,
) -> Result<(), String> {
    let dir = data_dir(app)?;
    let path = dir.join("bridge_overrides.json");
    let json = serde_json::to_string_pretty(overrides)
        .map_err(|e| format!("Failed to serialize bridge template overrides: {e}"))?;
    atomic_write(&path, &json)
}

fn keyring_entry(account: &str) -> Result<Entry, String> {
    Entry::new(KEYRING_SERVICE, account)
        .map_err(|e| format!("Windows Credential Manager unavailable: {e}"))
}

pub fn has_api_key() -> bool {
    // Check if there are any API keys stored
    match load_api_keys_without_app() {
        Ok(keys) => !keys.is_empty(),
        Err(_) => false,
    }
}

/// Helper to load API keys without AppHandle (for has_api_key)
fn load_api_keys_without_app() -> Result<Vec<ApiKeyEntry>, String> {
    let entry = keyring_entry(KEYRING_API_KEY_ACCOUNT)?;
    let raw = entry.get_password().ok();
    let keys: Vec<ApiKeyEntry> = raw
        .as_ref()
        .and_then(|r| serde_json::from_str(r).ok())
        .unwrap_or_default();
    Ok(keys)
}

pub fn read_api_key() -> Result<String, String> {
    // Return the first available API key for backward compatibility
    let keys = load_api_keys_without_app()?;
    let first_key = keys
        .first()
        .ok_or_else(|| "No Gemini API key saved yet. Open Settings to add your personal Gemini API key or sign in with Google.".to_string())?;
    Ok(first_key.key.clone())
}

pub fn save_api_key(api_key: &str) -> Result<(), String> {
    // Backward compatibility: save as a single entry with default name
    let trimmed = api_key.trim();
    if trimmed.is_empty() {
        return Err("API key cannot be empty.".to_string());
    }
    let entry = keyring_entry(KEYRING_API_KEY_ACCOUNT)?;
    let raw = entry.get_password().ok();
    let mut keys: Vec<ApiKeyEntry> = raw
        .as_ref()
        .and_then(|r| serde_json::from_str(r).ok())
        .unwrap_or_default();
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    // Check if "default" key exists
    if let Some(existing) = keys.iter_mut().find(|k| k.id == "default") {
        existing.name = "Default Key".to_string();
        existing.key = trimmed.to_string();
    } else {
        keys.push(ApiKeyEntry {
            id: "default".to_string(),
            name: "Default Key".to_string(),
            key: trimmed.to_string(),
            created_at: now,
        });
    }
    let json = serde_json::to_string(&keys).map_err(|e| format!("Failed to serialize API keys: {e}"))?;
    entry
        .set_password(&json)
        .map_err(|e| format!("Failed to store API key in Windows Credential Manager: {e}"))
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

/// Load all saved API keys from Windows Credential Manager
pub fn load_api_keys(_app: &AppHandle) -> Result<Vec<ApiKeyEntry>, String> {
    let entry = keyring_entry(KEYRING_API_KEY_ACCOUNT)?;
    let raw = entry.get_password().ok();
    let keys: Vec<ApiKeyEntry> = raw
        .as_ref()
        .and_then(|r| serde_json::from_str(r).ok())
        .unwrap_or_default();
    Ok(keys)
}

/// Save an API key with a given ID and name
pub fn save_api_key_with_id(_app: &AppHandle, id: &str, name: &str, api_key: &str) -> Result<(), String> {
    let trimmed = api_key.trim();
    if trimmed.is_empty() {
        return Err("API key cannot be empty.".to_string());
    }
    let entry = keyring_entry(KEYRING_API_KEY_ACCOUNT)?;
    // Load existing keys first
    let raw = entry.get_password().ok();
    let mut keys: Vec<ApiKeyEntry> = raw
        .as_ref()
        .and_then(|r| serde_json::from_str(r).ok())
        .unwrap_or_default();
    // Check if key with this ID already exists
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    if let Some(existing) = keys.iter_mut().find(|k| k.id == id) {
        existing.name = name.to_string();
        existing.key = trimmed.to_string();
        // Keep original createdAt
    } else {
        keys.push(ApiKeyEntry {
            id: id.to_string(),
            name: name.to_string(),
            key: trimmed.to_string(),
            created_at: now,
        });
    }
    let json = serde_json::to_string(&keys).map_err(|e| format!("Failed to serialize API keys: {e}"))?;
    entry
        .set_password(&json)
        .map_err(|e| format!("Failed to store API keys in Windows Credential Manager: {e}"))
}

/// Delete an API key by its ID
pub fn delete_api_key(_app: &AppHandle, id: &str) -> Result<(), String> {
    let entry = keyring_entry(KEYRING_API_KEY_ACCOUNT)?;
    // Read all keys first
    let raw = entry.get_password().ok();
    let mut keys: Vec<ApiKeyEntry> = raw
        .as_ref()
        .and_then(|r| serde_json::from_str(r).ok())
        .unwrap_or_default();
    // Remove the key with matching ID
    keys.retain(|k| k.id != id);
    // If no keys left, delete the credential entirely
    if keys.is_empty() {
        match entry.delete_credential() {
            Ok(_) | Err(keyring::Error::NoEntry) => return Ok(()),
            Err(e) => return Err(format!("Failed to clear API key: {e}")),
        }
    } else {
        // Save the remaining keys
        let json = serde_json::to_string(&keys).map_err(|e| format!("Failed to serialize keys: {e}"))?;
        entry.set_password(&json).map_err(|e| format!("Failed to store API keys: {e}"))?;
    }
    Ok(())
}

/// Get a specific API key by ID
pub fn get_api_key(app: &AppHandle, id: &str) -> Result<String, String> {
    let keys = load_api_keys(app)?;
    let key_entry = keys
        .iter()
        .find(|k| k.id == id)
        .ok_or_else(|| format!("API key with ID '{}' not found", id))?;
    Ok(key_entry.key.clone())
}

/// List all API key IDs and names
pub fn list_api_keys(app: &AppHandle) -> Result<Vec<ApiKeyEntry>, String> {
    load_api_keys(app)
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

pub fn load_service_account() -> Option<StoredServiceAccount> {
    let entry = keyring_entry(KEYRING_SERVICE_ACCOUNT).ok()?;
    let raw = entry.get_password().ok()?;
    serde_json::from_str::<StoredServiceAccount>(&raw).ok()
}

pub fn save_service_account(sa: &StoredServiceAccount) -> Result<(), String> {
    let entry = keyring_entry(KEYRING_SERVICE_ACCOUNT)?;
    let json = serde_json::to_string(sa)
        .map_err(|e| format!("Failed to serialize service account credentials: {e}"))?;
    entry
        .set_password(&json)
        .map_err(|e| format!("Failed to store service account in Windows Credential Manager: {e}"))
}

pub fn clear_service_account() -> Result<(), String> {
    let entry = keyring_entry(KEYRING_SERVICE_ACCOUNT)?;
    match entry.delete_credential() {
        Ok(_) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(format!(
            "Failed to clear service account from Windows Credential Manager: {e}"
        )),
    }
}

pub fn has_freellmapi_key() -> bool {
    read_freellmapi_key().is_some()
}

pub fn read_freellmapi_key() -> Option<String> {
    let entry = keyring_entry(KEYRING_FREELLMAPI_ACCOUNT).ok()?;
    let raw = entry.get_password().ok()?;
    let trimmed = raw.trim().to_string();
    if trimmed.is_empty() {
        None
    } else {
        Some(trimmed)
    }
}

pub fn save_freellmapi_key(api_key: &str) -> Result<(), String> {
    let trimmed = api_key.trim();
    if trimmed.is_empty() {
        return Err("FreeLLMAPI key cannot be empty.".to_string());
    }
    let entry = keyring_entry(KEYRING_FREELLMAPI_ACCOUNT)?;
    entry
        .set_password(trimmed)
        .map_err(|e| format!("Failed to store FreeLLMAPI key in Windows Credential Manager: {e}"))
}

pub fn clear_freellmapi_key() -> Result<(), String> {
    let entry = keyring_entry(KEYRING_FREELLMAPI_ACCOUNT)?;
    match entry.delete_credential() {
        Ok(_) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(format!(
            "Failed to clear FreeLLMAPI key from Windows Credential Manager: {e}"
        )),
    }
}

pub fn sanitize_export_filename(title: &str) -> String {
    let cleaned: String = title
        .trim()
        .chars()
        .map(|c| match c {
            '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*' => '-',
            c if c.is_control() => ' ',
            c => c,
        })
        .collect();
    let collapsed = cleaned.split_whitespace().collect::<Vec<_>>().join("-");
    let trimmed = collapsed.trim_matches(|c| c == '-' || c == '.');
    if trimmed.is_empty() {
        "session".to_string()
    } else {
        trimmed.chars().take(64).collect()
    }
}

pub fn format_session_export(
    session: &Session,
    format: &str,
) -> Result<(&'static str, &'static str, String), String> {
    match format.trim().to_lowercase().as_str() {
        "json" => {
            let json = serde_json::to_string_pretty(session)
                .map_err(|e| format!("Failed to serialize session as JSON: {e}"))?;
            Ok(("json", "JSON", json))
        }
        "markdown" | "md" => {
            let mut out = String::new();
            out.push_str(&format!("# {}\n\n", session.title));
            out.push_str(&format!("- **Model**: `{}`\n", session.model));
            if let Some(thinking) = &session.thinking_level {
                out.push_str(&format!("- **Thinking**: `{}`\n", thinking));
            }
            out.push_str(&format!("- **Session ID**: `{}`\n", session.id));
            out.push_str(&format!("- **Messages**: {}\n\n", session.messages.len()));

            if !session.system_instruction.trim().is_empty() {
                out.push_str("## System Instructions\n\n");
                out.push_str(session.system_instruction.trim());
                out.push_str("\n\n");
            }

            out.push_str("## Conversation\n\n");
            for turn in &session.messages {
                let speaker = if turn.role == "user" {
                    "You".to_string()
                } else {
                    format!(
                        "Assistant ({})",
                        turn.model.as_deref().unwrap_or(&session.model)
                    )
                };
                out.push_str(&format!("### {speaker}\n\n"));

                if let Some(thought) = &turn.thought {
                    if !thought.trim().is_empty() {
                        out.push_str("<details>\n<summary>Reasoning Trace</summary>\n\n```text\n");
                        out.push_str(thought.trim());
                        out.push_str("\n```\n\n</details>\n\n");
                    }
                }

                if let Some(calls) = &turn.tool_calls {
                    if !calls.is_empty() {
                        out.push_str("**Tool Calls:**\n\n");
                        for tc in calls {
                            out.push_str(&format!(
                                "- `{}.{}` ({})\n",
                                tc.server_name, tc.tool_name, tc.status
                            ));
                            if let Some(res) = &tc.output {
                                out.push_str(&format!("  ```text\n  {}\n  ```\n", res.trim()));
                            }
                            if let Some(err) = &tc.error {
                                out.push_str(&format!("  - Error: `{}`\n", err.trim()));
                            }
                        }
                        out.push('\n');
                    }
                }

                if let Some(err) = &turn.error {
                    out.push_str(&format!("> **Error:** {}\n\n", err.trim()));
                }

                if !turn.text.trim().is_empty() {
                    out.push_str(turn.text.trim());
                    out.push_str("\n\n");
                }
            }

            Ok(("md", "Markdown", out))
        }
        "text" | "txt" => {
            let mut out = String::new();
            out.push_str(&format!("{}\n", session.title));
            out.push_str(&format!("{}\n", "=".repeat(session.title.chars().count().max(12))));
            out.push_str(&format!("Model: {}\n", session.model));
            if let Some(thinking) = &session.thinking_level {
                out.push_str(&format!("Thinking: {}\n", thinking));
            }
            if !session.system_instruction.trim().is_empty() {
                out.push_str(&format!(
                    "\n[System Instructions]\n{}\n",
                    session.system_instruction.trim()
                ));
            }
            out.push('\n');

            for turn in &session.messages {
                let speaker = if turn.role == "user" {
                    "YOU"
                } else {
                    "ASSISTANT"
                };
                out.push_str(&format!("[{speaker}]\n"));
                if let Some(calls) = &turn.tool_calls {
                    for tc in calls {
                        out.push_str(&format!(
                            "  * Tool {}.{}: {}\n",
                            tc.server_name, tc.tool_name, tc.status
                        ));
                    }
                }
                if let Some(err) = &turn.error {
                    out.push_str(&format!("Error: {}\n", err.trim()));
                }
                if !turn.text.trim().is_empty() {
                    out.push_str(turn.text.trim());
                    out.push('\n');
                }
                out.push('\n');
            }

            Ok(("txt", "Plain Text", out))
        }
        other => Err(format!("Unsupported export format '{other}'. Use markdown, json, or text.")),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::MessageTurn;

    #[test]
    fn sanitize_export_filename_strips_invalid_chars() {
        assert_eq!(sanitize_export_filename("My: Cool/Prompt?*"), "My--Cool-Prompt");
        assert_eq!(sanitize_export_filename("   "), "session");
    }

    #[test]
    fn format_session_export_supports_all_formats() {
        let session = Session {
            id: "sess-1".to_string(),
            title: "Test Prompt".to_string(),
            model: "gemini-4-hydrogen".to_string(),
            thinking_level: Some("AUTO".to_string()),
            system_instruction: "Be concise.".to_string(),
            created_at: 1000,
            updated_at: 2000,
            messages: vec![
                MessageTurn {
                    id: "m1".to_string(),
                    role: "user".to_string(),
                    text: "Hello".to_string(),
                    thought: None,
                    model: None,
                    created_at: 1000,
                    error: None,
                    tool_calls: None,
                },
                MessageTurn {
                    id: "m2".to_string(),
                    role: "model".to_string(),
                    text: "Hi there!".to_string(),
                    thought: Some("Quick greeting".to_string()),
                    model: Some("gemini-4-hydrogen".to_string()),
                    created_at: 1500,
                    error: None,
                    tool_calls: None,
                },
            ],
        };

        let (ext_md, _, md) = format_session_export(&session, "markdown").unwrap();
        assert_eq!(ext_md, "md");
        assert!(md.contains("# Test Prompt"));
        assert!(md.contains("Be concise."));
        assert!(md.contains("Hi there!"));

        let (ext_json, _, json) = format_session_export(&session, "json").unwrap();
        assert_eq!(ext_json, "json");
        assert!(json.contains("\"id\": \"sess-1\""));

        let (ext_txt, _, txt) = format_session_export(&session, "text").unwrap();
        assert_eq!(ext_txt, "txt");
        assert!(txt.contains("[YOU]\nHello"));
        assert!(txt.contains("[ASSISTANT]\nHi there!"));
    }
}
