import JSZip from 'jszip';
import type { ShortcutProfile } from '../types/studio';

export function buildTauriLibRs(profile: ShortcutProfile): string {
  const shortcut = profile.summonShortcut || 'CommandOrControl+Shift+G';
  const alwaysOnTop = profile.alwaysOnTop ? 'true' : 'false';

  return `use tauri::{
    menu::{Menu, MenuItem},
    tray::TrayIconBuilder,
    Manager,
};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

fn toggle_studio_window(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let is_visible = window.is_visible().unwrap_or(false);
        let is_focused = window.is_focused().unwrap_or(false);
        if is_visible && is_focused {
            let _ = window.hide();
        } else {
            let _ = window.show();
            let _ = window.unminimize();
            let _ = window.set_focus();
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            // Configure macOS floating utility posture so G AI Studio stays crisp above Blender / IDEs
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.set_always_on_top(${alwaysOnTop});
            }

            // Menu bar tray for instant zero-RAM-overhead toggle
            let toggle_item = MenuItem::with_id(app, "toggle", "Summon / Hide G AI Studio (${shortcut})", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Quit G AI Studio", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&toggle_item, &quit_item])?;

            let _tray = TrayIconBuilder::new()
                .menu(&menu)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "toggle" => toggle_studio_window(app),
                    "quit" => app.exit(0),
                    _ => {}
                })
                .build(app)?;

            // Register OS-wide global keyboard shortcut (works when Blender, VS Code, or Xcode is focused)
            let summon_shortcut: Shortcut = "${shortcut}".parse()?;
            app.handle().plugin(
                tauri_plugin_global_shortcut::Builder::new()
                    .with_handler(move |app, shortcut, event| {
                        if shortcut == &summon_shortcut && event.state() == ShortcutState::Pressed {
                            toggle_studio_window(app);
                        }
                    })
                    .build(),
            )?;
            app.global_shortcut().register(summon_shortcut)?;

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running G AI Studio desktop wrapper");
}
`;
}

export function buildTauriConfJson(appUrl: string, profile: ShortcutProfile): string {
  const width = profile.compactModeDefault ? 560 : 1280;
  const height = profile.compactModeDefault ? 760 : 840;
  return JSON.stringify(
    {
      $schema: 'https://schema.tauri.app/config/2',
      productName: 'G AI Studio',
      version: '1.0.0',
      identifier: 'app.gaistudio.desktop',
      build: {
        frontendDist: appUrl,
      },
      app: {
        withGlobalTauri: true,
        windows: [
          {
            label: 'main',
            title: 'G AI Studio',
            url: appUrl,
            width,
            height,
            minWidth: 440,
            minHeight: 600,
            decorations: true,
            alwaysOnTop: profile.alwaysOnTop,
            backgroundColor: '#0B0D11',
            titleBarStyle: 'Overlay',
          },
        ],
        security: {
          csp: null,
        },
      },
      bundle: {
        active: true,
        targets: ['dmg', 'app'],
        macOS: {
          minimumSystemVersion: '13.0',
        },
      },
    },
    null,
    2,
  );
}

export function buildMacAppleScript(appName = 'G AI Studio'): string {
  return `-- macOS Shortcuts / Automator Quick Action for Safari/Chrome Dock PWA
-- Assign your global hotkey (${appName}) in System Settings > Keyboard > Keyboard Shortcuts > Services
tell application "System Events"
  if exists process "${appName}" then
    set isFront to frontmost of process "${appName}"
    if isFront then
      set visible of process "${appName}" to false
    else
      set visible of process "${appName}" to true
      set frontmost of process "${appName}" to true
    end if
  else
    tell application "${appName}" to activate
  end if
end tell`;
}

export async function downloadTauriMacPackage(
  appUrl: string,
  profile: ShortcutProfile,
): Promise<void> {
  const zip = new JSZip();
  const root = zip.folder('g-ai-studio-macos-tauri');
  if (!root) return;

  const srcTauri = root.folder('src-tauri')!;
  const srcDir = srcTauri.folder('src')!;
  const capDir = srcTauri.folder('capabilities')!;

  srcTauri.file('tauri.conf.json', buildTauriConfJson(appUrl, profile));
  srcTauri.file(
    'Cargo.toml',
    `[package]
name = "g-ai-studio"
version = "1.0.0"
edition = "2021"

[lib]
name = "g_ai_studio_lib"
crate-type = ["staticlib", "cdylib", "rlib"]

[build-dependencies]
tauri-build = { version = "2", features = [] }

[dependencies]
tauri = { version = "2", features = ["tray-icon", "macos-private-api"] }
tauri-plugin-global-shortcut = "2"
serde = { version = "1", features = ["derive"] }
serde_json = "1"
`,
  );
  srcTauri.file('build.rs', 'fn main() {\n    tauri_build::build()\n}\n');
  srcDir.file('main.rs', '#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]\n\nfn main() {\n    g_ai_studio_lib::run();\n}\n');
  srcDir.file('lib.rs', buildTauriLibRs(profile));
  capDir.file(
    'default.json',
    JSON.stringify(
      {
        $schema: '../gen/schemas/desktop-schema.json',
        identifier: 'default',
        description: 'G AI Studio global shortcut and window focus capabilities',
        windows: ['main'],
        permissions: [
          'core:default',
          'core:window:allow-show',
          'core:window:allow-hide',
          'core:window:allow-set-focus',
          'core:window:allow-unminimize',
          'global-shortcut:allow-register',
          'global-shortcut:allow-unregister',
        ],
      },
      null,
      2,
    ),
  );

  root.file(
    'build-macos.sh',
    `#!/usr/bin/env bash
set -euo pipefail
echo "Building G AI Studio native macOS WebKit wrapper (~10MB RAM footprint)..."
if ! command -v cargo >/dev/null 2>&1; then
  echo "Install Rust first: curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh"
  exit 1
fi
cargo install tauri-cli --version "^2.0.0" --locked || true
cargo tauri build --bundles dmg,app
echo "Done! Find G AI Studio.app and .dmg inside src-tauri/target/release/bundle/"
`,
  );
  root.file('toggle-g-ai-studio-pwa.applescript', buildMacAppleScript('G AI Studio'));
  root.file(
    'README.md',
    `# G AI Studio Native macOS Wrapper (Tauri v2)

## Configured Global Summon / Hide Hotkey
- **Toggle G AI Studio from Blender / IDEs**: \`${profile.summonShortcut}\`
- **Always on Top**: \`${profile.alwaysOnTop}\`
- **Target G AI Studio URL**: \`${appUrl}\`

## Build on macOS (Apple Silicon & Intel)
1. Install Rust (\`rustup.rs\`) and Xcode Command Line Tools (\`xcode-select --install\`).
2. Run \`chmod +x build-macos.sh && ./build-macos.sh\`.
3. Drag \`G AI Studio.app\` from \`src-tauri/target/release/bundle/macos/\` into \`/Applications\`.
4. Grant Accessibility permission if prompted so \`${profile.summonShortcut}\` toggles G AI Studio instantly above Blender, VS Code, or Xcode.
`,
  );

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'g-ai-studio-macos-tauri.zip';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
