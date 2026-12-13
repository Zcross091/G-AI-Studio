use std::fs;
use std::path::PathBuf;

use keyring::Entry;
use tauri::{AppHandle, Manager};

use crate::models::{AppPreferences, Session};

const KEYRING_SERVICE: &str = "app.gaistudio.desktop";
const KEYRING_ACCOUNT: &str = "gemini_api_key";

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

fn keyring_entry() -> Result<Entry, String> {
    Entry::new(KEYRING_SERVICE, KEYRING_ACCOUNT)
        .map_err(|e| format!("Windows Credential Manager unavailable: {e}"))
}

pub fn has_api_key() -> bool {
    match keyring_entry() {
        Ok(entry) => matches!(entry.get_password(), Ok(val) if !val.trim().is_empty()),
        Err(_) => false,
    }
}

pub fn read_api_key() -> Result<String, String> {
    let entry = keyring_entry()?;
    let val = entry.get_password().map_err(|e| match e {
        keyring::Error::NoEntry => {
            "No Gemini API key saved yet. Open Settings to add your personal Gemini API key."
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
    let entry = keyring_entry()?;
    entry
        .set_password(trimmed)
        .map_err(|e| format!("Failed to store Gemini API key in Windows Credential Manager: {e}"))
}

pub fn clear_api_key() -> Result<(), String> {
    let entry = keyring_entry()?;
    match entry.delete_credential() {
        Ok(_) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(format!(
            "Failed to clear Gemini API key from Windows Credential Manager: {e}"
        )),
    }
}
