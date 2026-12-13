mod bridges;
mod gemini;
mod mcp;
mod models;
mod oauth;
mod storage;

use std::sync::{Arc, Mutex};

use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    webview::WebviewBuilder,
    AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, Position, Rect, Size, State, Url,
    WebviewUrl, WindowEvent,
};
use tauri_plugin_autostart::ManagerExt as AutostartExt;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};
use tokio::sync::Mutex as AsyncMutex;

use crate::gemini::{PendingToolApprovals, SharedStreamHandle, ToolApprovalDecision};
use crate::mcp::SharedRobloxRelay;
use crate::models::{
    AppBootstrapState, AppPreferences, BridgeTemplate, GeminiStreamRequest, McpServerConfig,
    McpTestResult, OAuthProfile, Session,
};

struct AppState {
    preferences: Mutex<AppPreferences>,
    mcp_servers: Arc<Mutex<Vec<McpServerConfig>>>,
    shortcut_error: Mutex<Option<String>>,
    active_stream: SharedStreamHandle,
    pending_approvals: PendingToolApprovals,
    roblox_relay: SharedRobloxRelay,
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

fn pool_spec(pool: &str) -> Option<(&'static str, &'static str)> {
    match pool.trim() {
        "aistudio" => Some(("child-aistudio", "https://aistudio.google.com/")),
        "gemini" => Some(("child-gemini", "https://gemini.google.com/")),
        _ => None,
    }
}

fn maybe_spawn_roblox_relay(servers: &[McpServerConfig], relay: &SharedRobloxRelay) {
    for srv in servers {
        if srv.enabled && srv.preset_kind == "roblox" && srv.transport == "http" {
            let port = Url::parse(srv.url.trim())
                .ok()
                .and_then(|u| u.port_or_known_default())
                .unwrap_or(44755);
            let relay_clone = Arc::clone(relay);
            tauri::async_runtime::spawn(async move {
                let _ = mcp::ensure_roblox_relay(&relay_clone, port).await;
            });
        }
    }
}

#[tauri::command]
fn get_bootstrap_state(app: AppHandle, state: State<'_, AppState>) -> AppBootstrapState {
    let preferences = state
        .preferences
        .lock()
        .map(|p| p.clone())
        .unwrap_or_default();
    let mcp_servers = state
        .mcp_servers
        .lock()
        .map(|s| s.clone())
        .unwrap_or_default();
    let shortcut_error = state
        .shortcut_error
        .lock()
        .ok()
        .and_then(|e| e.clone());
    let sessions = storage::load_sessions(&app);
    let has_api_key = storage::has_api_key();
    let oauth_profile = storage::load_oauth_credentials().map(|c| c.profile);

    AppBootstrapState {
        has_api_key,
        oauth_profile,
        preferences,
        sessions,
        mcp_servers,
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
fn save_mcp_servers(
    app: AppHandle,
    state: State<'_, AppState>,
    servers: Vec<McpServerConfig>,
) -> Result<(), String> {
    storage::save_mcp_servers(&app, &servers)?;
    maybe_spawn_roblox_relay(&servers, &state.roblox_relay);
    if let Ok(mut guard) = state.mcp_servers.lock() {
        *guard = servers;
    }
    Ok(())
}

#[tauri::command]
async fn test_mcp_server(
    app: AppHandle,
    state: State<'_, AppState>,
    server: McpServerConfig,
) -> Result<McpTestResult, String> {
    if server.preset_kind == "roblox" && server.transport == "http" {
        let port = Url::parse(server.url.trim())
            .ok()
            .and_then(|u| u.port_or_known_default())
            .unwrap_or(44755);
        mcp::ensure_roblox_relay(&state.roblox_relay, port).await?;
    }

    let result = mcp::test_server_connection(&server, &state.roblox_relay).await;

    if let Ok(mut list) = state.mcp_servers.lock() {
        if let Some(target) = list.iter_mut().find(|s| s.id == server.id) {
            if result.ok {
                target.discovered_tools = result.tools.clone();
                target.last_status = "connected".to_string();
                target.last_error = None;
                target.last_latency_ms = Some(result.latency_ms);
            } else {
                target.last_status = "error".to_string();
                target.last_error = result.error.clone();
                target.last_latency_ms = Some(result.latency_ms);
            }
            let _ = storage::save_mcp_servers(&app, &list);
        }
    }

    Ok(result)
}

#[tauri::command]
fn get_bridge_templates() -> Vec<BridgeTemplate> {
    bridges::get_bridge_templates()
}

#[tauri::command]
fn export_bridge_files(preset_kind: String, target_dir: String) -> Result<Vec<String>, String> {
    bridges::export_bridge_files(&preset_kind, &target_dir)
}

#[tauri::command]
async fn fetch_engine_snapshot(state: State<'_, AppState>) -> Result<String, String> {
    let servers = state
        .mcp_servers
        .lock()
        .map(|s| s.clone())
        .unwrap_or_default();
    mcp::fetch_engine_snapshot(&servers, &state.roblox_relay).await
}

#[tauri::command]
async fn resolve_tool_approval(
    state: State<'_, AppState>,
    approval_id: String,
    decision: String,
) -> Result<(), String> {
    let parsed = match decision.as_str() {
        "allow_once" => ToolApprovalDecision::AllowOnce,
        "always_allow" => ToolApprovalDecision::AlwaysAllow,
        _ => ToolApprovalDecision::Deny,
    };

    let tx = {
        let mut guard = state.pending_approvals.lock().await;
        guard.remove(&approval_id)
    };

    if let Some(sender) = tx {
        let _ = sender.send(parsed);
    }
    Ok(())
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
async fn start_google_oauth(
    app: AppHandle,
    state: State<'_, AppState>,
    client_id: String,
    client_secret: Option<String>,
) -> Result<OAuthProfile, String> {
    let profile = oauth::run_pkce_oauth_flow(client_id.clone(), client_secret).await?;

    if let Ok(mut guard) = state.preferences.lock() {
        guard.oauth_client_id = client_id.trim().to_string();
        guard.auth_mode = "oauth".to_string();
        let _ = storage::save_preferences(&app, &guard);
    }

    Ok(profile)
}

#[tauri::command]
fn logout_google_oauth(app: AppHandle, state: State<'_, AppState>) -> Result<(), String> {
    storage::clear_oauth_credentials()?;
    if let Ok(mut guard) = state.preferences.lock() {
        if guard.auth_mode == "oauth" {
            guard.auth_mode = "apiKey".to_string();
            let _ = storage::save_preferences(&app, &guard);
        }
    }
    Ok(())
}

/// Embeds and switches between persistent in-app WebViews (`aistudio` and `gemini`)
/// inside the main window so users sign in and switch quota pools without any browser.
#[tauri::command]
async fn sync_embedded_view(
    app: AppHandle,
    active_pool: Option<String>,
    x: f64,
    y: f64,
    width: f64,
    height: f64,
) -> Result<(), String> {
    let Some(target_pool) = active_pool.as_deref().and_then(pool_spec) else {
        for label in ["child-aistudio", "child-gemini"] {
            if let Some(wv) = app.get_webview(label) {
                let _ = wv.hide();
            }
        }
        return Ok(());
    };

    let (active_label, active_url_str) = target_pool;
    let other_label = if active_label == "child-aistudio" {
        "child-gemini"
    } else {
        "child-aistudio"
    };

    if let Some(other_wv) = app.get_webview(other_label) {
        let _ = other_wv.hide();
    }

    let safe_w = width.max(100.0);
    let safe_h = height.max(100.0);

    if let Some(active_wv) = app.get_webview(active_label) {
        let _ = active_wv.set_bounds(Rect {
            position: Position::Logical(LogicalPosition::new(x, y)),
            size: Size::Logical(LogicalSize::new(safe_w, safe_h)),
        });
        let _ = active_wv.show();
        let _ = active_wv.set_focus();
        return Ok(());
    }

    let window = app
        .get_window("main")
        .ok_or_else(|| "Main application window is unavailable.".to_string())?;

    let parsed_url = Url::parse(active_url_str)
        .map_err(|e| format!("Invalid Google pool URL '{active_url_str}': {e}"))?;

    let builder = WebviewBuilder::new(active_label, WebviewUrl::External(parsed_url));
    window
        .add_child(
            builder,
            LogicalPosition::new(x, y),
            LogicalSize::new(safe_w, safe_h),
        )
        .map_err(|e| format!("Failed to mount embedded Google view: {e}"))?;

    Ok(())
}

#[tauri::command]
fn reload_embedded_view(app: AppHandle, pool: String) -> Result<(), String> {
    if let Some((label, _)) = pool_spec(&pool) {
        if let Some(wv) = app.get_webview(label) {
            wv.reload()
                .map_err(|e| format!("Failed to reload view: {e}"))?;
        }
    }
    Ok(())
}

#[tauri::command]
fn navigate_embedded_home(app: AppHandle, pool: String) -> Result<(), String> {
    if let Some((label, url_str)) = pool_spec(&pool) {
        if let Some(wv) = app.get_webview(label) {
            let url = Url::parse(url_str).map_err(|e| format!("Invalid URL: {e}"))?;
            wv.navigate(url)
                .map_err(|e| format!("Failed to navigate home: {e}"))?;
        }
    }
    Ok(())
}

#[tauri::command]
fn clear_embedded_sessions(app: AppHandle) -> Result<(), String> {
    for (label, url_str) in [
        ("child-aistudio", "https://aistudio.google.com/"),
        ("child-gemini", "https://gemini.google.com/"),
    ] {
        if let Some(wv) = app.get_webview(label) {
            let _ = wv.clear_all_browsing_data();
            if let Ok(url) = Url::parse(url_str) {
                let _ = wv.navigate(url);
            }
        }
    }
    Ok(())
}

#[tauri::command]
async fn start_gemini_stream(
    app: AppHandle,
    state: State<'_, AppState>,
    request: GeminiStreamRequest,
) -> Result<(), String> {
    let (auth_mode, gcp_project_id) = state
        .preferences
        .lock()
        .map(|p| (p.auth_mode.clone(), p.gcp_project_id.clone()))
        .unwrap_or_else(|_| ("apiKey".to_string(), String::new()));

    gemini::start_stream(
        app,
        Arc::clone(&state.active_stream),
        Arc::clone(&state.pending_approvals),
        Arc::clone(&state.roblox_relay),
        Arc::clone(&state.mcp_servers),
        request,
        auth_mode,
        gcp_project_id,
    )
    .await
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
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let handle = app.handle();
            let mut prefs = storage::load_preferences(handle);
            let mcp_servers = storage::load_mcp_servers(handle);

            if let Ok(enabled) = app.autolaunch().is_enabled() {
                prefs.launch_at_login = enabled;
            }

            let shortcut_err = register_summon_shortcut(handle, &prefs.summon_shortcut).err();
            apply_window_and_autostart(handle, &prefs);

            let roblox_relay = mcp::new_roblox_relay();
            maybe_spawn_roblox_relay(&mcp_servers, &roblox_relay);

            app.manage(AppState {
                preferences: Mutex::new(prefs),
                mcp_servers: Arc::new(Mutex::new(mcp_servers)),
                shortcut_error: Mutex::new(shortcut_err),
                active_stream: Arc::new(AsyncMutex::new(None)),
                pending_approvals: gemini::new_pending_approvals(),
                roblox_relay,
            });

            let toggle_item =
                MenuItem::with_id(app, "toggle", "Show / Hide G AI Studio", true, None::<&str>)?;
            let pool_aistudio_item = MenuItem::with_id(
                app,
                "switch_aistudio",
                "Switch to Google AI Studio",
                true,
                None::<&str>,
            )?;
            let pool_gemini_item = MenuItem::with_id(
                app,
                "switch_gemini",
                "Switch to Gemini Pro App",
                true,
                None::<&str>,
            )?;
            let new_prompt_item =
                MenuItem::with_id(app, "new_prompt", "New Prompt", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = Menu::with_items(
                app,
                &[
                    &toggle_item,
                    &pool_aistudio_item,
                    &pool_gemini_item,
                    &new_prompt_item,
                    &quit_item,
                ],
            )?;

            let mut tray_builder = TrayIconBuilder::with_id("main-tray")
                .menu(&menu)
                .tooltip("G AI Studio")
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "toggle" => toggle_main_window(app),
                    "switch_aistudio" => {
                        show_main_window(app);
                        let _ = app.emit("tray:switch-mode", "aistudio");
                    }
                    "switch_gemini" => {
                        show_main_window(app);
                        let _ = app.emit("tray:switch-mode", "gemini");
                    }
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
                if window.label() == "main" {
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
            }
        })
        .invoke_handler(tauri::generate_handler![
            get_bootstrap_state,
            save_sessions,
            save_preferences,
            save_mcp_servers,
            test_mcp_server,
            get_bridge_templates,
            export_bridge_files,
            fetch_engine_snapshot,
            resolve_tool_approval,
            set_api_key,
            clear_api_key,
            start_google_oauth,
            logout_google_oauth,
            sync_embedded_view,
            reload_embedded_view,
            navigate_embedded_home,
            clear_embedded_sessions,
            start_gemini_stream,
            abort_gemini_stream,
            toggle_window,
            hide_window,
            quit_app,
        ])
        .run(tauri::generate_context!())
        .expect("error while running G AI Studio");
}
