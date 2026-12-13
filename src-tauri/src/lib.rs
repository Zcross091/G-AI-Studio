mod gemini;
mod models;
mod storage;

use std::sync::{Arc, Mutex};

use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, State, WindowEvent,
};
use tauri_plugin_autostart::ManagerExt as AutostartExt;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};
use tokio::sync::Mutex as AsyncMutex;

use crate::gemini::SharedStreamHandle;
use crate::models::{AppBootstrapState, AppPreferences, GeminiStreamRequest, Session};

struct AppState {
    preferences: Mutex<AppPreferences>,
    shortcut_error: Mutex<Option<String>>,
    active_stream: SharedStreamHandle,
}

fn toggle_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let visible = window.is_visible().unwrap_or(false);
        let minimized = window.is_minimized().unwrap_or(false);
        if visible && !minimized {
            let _ = window.hide();
        } else {
            let _ = window.unminimize();
            let _ = window.show();
            let _ = window.set_focus();
        }
    }
}

fn show_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

fn register_summon_shortcut(app: &AppHandle, shortcut_str: &str) -> Result<(), String> {
    let manager = app.global_shortcut();
    let _ = manager.unregister_all();

    let trimmed = shortcut_str.trim();
    if trimmed.is_empty() {
        return Err("Shortcut cannot be empty.".to_string());
    }

    let shortcut: Shortcut = trimmed
        .parse()
        .map_err(|_| format!("Invalid shortcut syntax: '{trimmed}'. Try e.g. Ctrl+Shift+G."))?;

    manager
        .on_shortcut(shortcut, |app, _shortcut, event| {
            if event.state == ShortcutState::Pressed {
                toggle_main_window(app);
            }
        })
        .map_err(|e| {
            format!("Could not bind global shortcut '{trimmed}' (it may be in use by Windows): {e}")
        })?;

    Ok(())
}

fn apply_window_and_autostart(app: &AppHandle, prefs: &AppPreferences) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.set_always_on_top(prefs.always_on_top);
    }

    let autostart = app.autolaunch();
    if prefs.launch_at_login {
        let _ = autostart.enable();
    } else {
        let _ = autostart.disable();
    }
}

#[tauri::command]
fn get_bootstrap_state(app: AppHandle, state: State<'_, AppState>) -> AppBootstrapState {
    let preferences = state
        .preferences
        .lock()
        .map(|p| p.clone())
        .unwrap_or_default();
    let shortcut_error = state
        .shortcut_error
        .lock()
        .ok()
        .and_then(|e| e.clone());
    let sessions = storage::load_sessions(&app);
    let has_api_key = storage::has_api_key();

    AppBootstrapState {
        has_api_key,
        preferences,
        sessions,
        shortcut_error,
    }
}

#[tauri::command]
fn save_sessions(app: AppHandle, sessions: Vec<Session>) -> Result<(), String> {
    storage::save_sessions(&app, &sessions)
}

#[tauri::command]
fn save_preferences(
    app: AppHandle,
    state: State<'_, AppState>,
    preferences: AppPreferences,
) -> Result<Option<String>, String> {
    let prev_shortcut = state
        .preferences
        .lock()
        .map(|p| p.summon_shortcut.clone())
        .unwrap_or_else(|_| "Ctrl+Shift+G".to_string());

    let mut shortcut_err: Option<String> = None;
    if preferences.summon_shortcut.trim() != prev_shortcut.trim() {
        if let Err(err) = register_summon_shortcut(&app, &preferences.summon_shortcut) {
            shortcut_err = Some(err);
            // Restore previous working shortcut if the new one failed
            let _ = register_summon_shortcut(&app, &prev_shortcut);
        }
    }

    apply_window_and_autostart(&app, &preferences);
    storage::save_preferences(&app, &preferences)?;

    if let Ok(mut guard) = state.preferences.lock() {
        *guard = preferences;
    }
    if let Ok(mut err_guard) = state.shortcut_error.lock() {
        *err_guard = shortcut_err.clone();
    }

    Ok(shortcut_err)
}

#[tauri::command]
fn set_api_key(api_key: String) -> Result<(), String> {
    storage::save_api_key(&api_key)
}

#[tauri::command]
fn clear_api_key() -> Result<(), String> {
    storage::clear_api_key()
}

#[tauri::command]
async fn start_gemini_stream(
    app: AppHandle,
    state: State<'_, AppState>,
    request: GeminiStreamRequest,
) -> Result<(), String> {
    gemini::start_stream(app, Arc::clone(&state.active_stream), request).await
}

#[tauri::command]
async fn abort_gemini_stream(state: State<'_, AppState>) -> Result<(), String> {
    gemini::abort_stream(Arc::clone(&state.active_stream)).await;
    Ok(())
}

#[tauri::command]
fn toggle_window(app: AppHandle) {
    toggle_main_window(&app);
}

#[tauri::command]
fn hide_window(app: AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.hide();
    }
}

#[tauri::command]
fn quit_app(app: AppHandle) {
    app.exit(0);
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            None,
        ))
        .setup(|app| {
            let handle = app.handle();
            let mut prefs = storage::load_preferences(handle);

            // Sync autostart toggle with actual OS registration on startup
            if let Ok(enabled) = app.autolaunch().is_enabled() {
                prefs.launch_at_login = enabled;
            }

            let shortcut_err = register_summon_shortcut(handle, &prefs.summon_shortcut).err();
            apply_window_and_autostart(handle, &prefs);

            app.manage(AppState {
                preferences: Mutex::new(prefs),
                shortcut_error: Mutex::new(shortcut_err),
                active_stream: Arc::new(AsyncMutex::new(None)),
            });

            // Native Windows System Tray icon & menu
            let toggle_item = MenuItem::with_id(app, "toggle", "Show / Hide G AI Studio", true, None::<&str>)?;
            let new_prompt_item = MenuItem::with_id(app, "new_prompt", "New Prompt", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&toggle_item, &new_prompt_item, &quit_item])?;

            let mut tray_builder = TrayIconBuilder::with_id("main-tray")
                .menu(&menu)
                .tooltip("G AI Studio")
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "toggle" => toggle_main_window(app),
                    "new_prompt" => {
                        show_main_window(app);
                        let _ = app.emit("tray:new-prompt", ());
                    }
                    "quit" => {
                        let _ = app.global_shortcut().unregister_all();
                        app.exit(0);
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        toggle_main_window(tray.app_handle());
                    }
                });

            if let Some(icon) = app.default_window_icon() {
                tray_builder = tray_builder.icon(icon.clone());
            }

            tray_builder.build(app)?;

            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                let app = window.app_handle();
                let should_minimize = app
                    .try_state::<AppState>()
                    .and_then(|s| s.preferences.lock().ok().map(|p| p.minimize_to_tray))
                    .unwrap_or(true);
                if should_minimize {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            get_bootstrap_state,
            save_sessions,
            save_preferences,
            set_api_key,
            clear_api_key,
            start_gemini_stream,
            abort_gemini_stream,
            toggle_window,
            hide_window,
            quit_app,
        ])
        .run(tauri::generate_context!())
        .expect("error while running G AI Studio");
}
