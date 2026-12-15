<p align="center">
  <img src="docs/assets/top-banner.svg" alt="G AI Studio — Google AI now on your PC" width="960" />
</p>

<h1 align="center">G AI Studio — Native Windows App for Google Gemini &amp; Game Engine MCP</h1>

<p align="center">
  <strong>Open-source Windows 10/11 desktop studio for Google Gemini &amp; FreeLLMAPI</strong> —
  embedded AI Studio &amp; Gemini Pro quota pools, Rust SSE API workbench with OpenAI-compatible
  FreeLLMAPI gateway routing &amp; live quota tracking, Roblox / Godot 4 / Unity / Unreal Engine
  Model Context Protocol (MCP) bridges, global summon hotkey, and signed in-app auto-updates.
</p>

<p align="center">
  <a href="https://zcross091.github.io/G-AI-Studio/"><img alt="Website" src="https://img.shields.io/badge/Website-zcross091.github.io-4F8BFF?logo=googlechrome&logoColor=white" /></a>
  <a href="https://github.com/Zcross091/G-AI-Studio/releases/latest"><img alt="Download Windows Installer" src="https://img.shields.io/github/v/release/Zcross091/G-AI-Studio?color=16A34A&label=Download%20.exe" /></a>
  <a href="https://github.com/Zcross091/G-AI-Studio/actions/workflows/build-desktop.yml"><img alt="Build Windows Desktop App" src="https://github.com/Zcross091/G-AI-Studio/actions/workflows/build-desktop.yml/badge.svg" /></a>
  <a href="https://github.com/Zcross091/G-AI-Studio/actions/workflows/release-desktop.yml"><img alt="Release Windows Desktop App" src="https://github.com/Zcross091/G-AI-Studio/actions/workflows/release-desktop.yml/badge.svg" /></a>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-blue.svg" /></a>
  <img alt="Tauri v2" src="https://img.shields.io/badge/Tauri-v2-24C8DB?logo=tauri&logoColor=white" />
  <img alt="Rust" src="https://img.shields.io/badge/Rust-2021-DEA584?logo=rust&logoColor=white" />
  <img alt="React 19" src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black" />
  <img alt="Platform Windows" src="https://img.shields.io/badge/Platform-Windows%2010%2F11-0078D6?logo=windows&logoColor=white" />
</p>

<p align="center">
  <a href="https://zcross091.github.io/G-AI-Studio/">Live Website</a> ·
  <a href="https://github.com/Zcross091/G-AI-Studio/releases/latest">Download (.exe)</a> ·
  <a href="#overview">Overview</a> ·
  <a href="#key-capabilities">Capabilities</a> ·
  <a href="#plugins--mcp-game-engine-bridges">Plugins &amp; MCP</a> ·
  <a href="#how-to-connect-to-mcp">How to Connect to MCP</a> ·
  <a href="#freellmapi-gateway-openai-compatible">FreeLLMAPI</a> ·
  <a href="#safety--tool-approval-gate">Approval Gate</a> ·
  <a href="#screenshots">Screenshots</a> ·
  <a href="#quick-start">Quick Start</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#security">Security</a>
</p>

---

## Overview

**G AI Studio** is a local-first Windows desktop application built on **Tauri v2**, **Rust**, and **React 19**. It eliminates browser clutter, developer backend servers, and third-party proxies: API keys live inside **Windows Credential Manager**, prompt histories live locally in `%APPDATA%`, and signed installers update in place from GitHub Releases.

Whether you work with your consumer **Google AI Pro** subscription inside the embedded **AI Studio** and **Gemini Pro** WebView2 views, stream directly over HTTPS in **API Workbench**, or connect live game projects through **Plugins & MCP**, everything runs inside a single native Windows window behind a global summon shortcut.

---

## Key Capabilities

| Area | Capability |
| --- | --- |
| **Dual In-App Quota Pools** | Sign in once inside embedded **Google AI Studio** (`aistudio.google.com`) and **Gemini Pro App** (`gemini.google.com`) Edge WebView2 sessions — never opens an external browser. Switch quota pools in one click while copying your active project brief or live engine snapshot. |
| **Direct Gemini API Workbench** | Native Rust SSE client streaming tokens and reasoning traces across `gemini-4-hydrogen`, `gemini-4-neon`, `gemini-4-carbon`, and `gemini-3.5-flash-lite` with configurable thinking depth (`AUTO`, `MINIMAL`, `LOW`, `MEDIUM`, `HIGH`, `XHIGH`), per-session system instructions, and collapsible tool-call panels with **Copy** / **Re-run** actions. |
| **FreeLLMAPI Gateway (OpenAI-Compatible)** | Route **API Workbench** through an external local or self-hosted **FreeLLMAPI** gateway (`http://localhost:3001/v1` or Desktop `:31415/v1`) that handles multi-provider free-tier failover (Gemini, Groq, Cerebras, Mistral, and more), paired with `"auto"` model retries on transient `429`/`5xx`, live `/models` discovery, reasoning traces, and full MCP game-engine tool calling. |
| **Plugins & MCP Tooling** | Built-in Model Context Protocol (MCP) client supporting local & remote **HTTP/SSE JSON-RPC** (`5–300s` timeout) and **Stdio** servers (`npx`, `uvx`, `python`, `.exe`), auto-discovery with latency sparklines, and editable companion bridge templates with syntax validation for **Roblox Studio**, **Godot 4**, **Unity Editor**, and **Unreal Engine 5**. |
| **Read / Write Approval Gate** | Automatically executes read-only scene inspection tools while pausing mutating/edit tools behind inline **Allow Once**, **Always Allow Tool**, and **Deny** controls. |
| **Key Custody, OAuth & Quota** | Stores personal Gemini API keys, **FreeLLMAPI Bearer keys**, **Google OAuth 2.0 (PKCE)** tokens, and **Service Account RS256 JWT** keys inside Windows Credential Manager (OS keyring), with credential health probes and live RPM/TPM/token quota tracking. |
| **Desktop Ergonomics & Export** | Instant global summon hotkey (`Ctrl+Shift+G`), system tray residency, `Ctrl+F` session search, auto-naming with toast confirmation, **Markdown / JSON / Plain Text** export via native Save dialog, and `prefers-color-scheme` dark/light theme detection. |
| **Signed Auto-Updates** | Checks GitHub Releases at launch with dual semver validation and verifies minisign signatures before upgrading NSIS installs in place. |

---

## Video Overview

<p align="center">
  <a href="docs/assets/intro-loop.mp4">
    <img src="docs/assets/intro-preview.gif" alt="G AI Studio 20-Second Product Intro" width="960" />
  </a>
  <br />
  <a href="docs/assets/intro-video.mp4">🔊 Watch with Audio (Full 1080p MP4)</a> · <sub><em>Music: <a href="https://ende.app">Sascha Ende, ende.app</a> (CC BY 4.0)</em></sub>
</p>

---

## Plugins & MCP (Game Engine Bridges)

<p align="center">
  <img src="docs/assets/plugins-mcp-showcase.jpg" alt="G AI Studio Model Context Protocol hub connecting Roblox Studio, Godot 4, Unity Editor, and Unreal Engine 5" width="900" />
</p>

The **Plugins & MCP** workspace turns Gemini into an active scene and code assistant inside running game editors and local developer toolchains. Each preset includes companion editor scripts you can inspect, copy, or export directly into your project directory, alongside a live **Test Connection** probe reporting round-trip latency and discovered tools.

### Built-In Presets & Custom Servers

| Integration | Transport & Port | Companion Bridge Artifact | Engine Highlights |
| --- | --- | --- | --- |
| **Roblox Studio** | Official Stdio (`mcp.bat`) or Built-in Rust HTTP Polling Relay (`127.0.0.1:44755`) | `mcp.bat` (built-in) or `GAIStudioMCP.server.lua` | Connects directly to Roblox Studio's official MCP server (`47+` tools) or polls via `HttpService:RequestAsync` with `ChangeHistoryService` undo waypoints. |
| **Godot 4** | HTTP JSON-RPC (`127.0.0.1:6505/mcp`) | `addons/g_ai_studio_mcp/plugin.cfg` & `plugin.gd` | Runs an embedded GDScript `TCPServer` EditorPlugin inside Godot 4 to inspect/edit scenes, nodes, and scripts. |
| **Unity Editor** | HTTP JSON-RPC (`127.0.0.1:6506/mcp`) | `Assets/Editor/GAIStudioMcpBridge.cs` | `[InitializeOnLoad]` C# `HttpListener` dispatching scene and component calls safely onto the Unity main thread (`EditorApplication.update`). |
| **Unreal Engine 5** | HTTP JSON-RPC (`127.0.0.1:6507/mcp`) | `Content/Python/init_unreal.py` | Background `ThreadingHTTPServer` executing Unreal Editor Python actions inside `ScopedEditorTransaction` undo blocks via `register_slate_post_tick_callback`. |
| **Custom MCP Servers** | `Stdio` (`npx`, `uvx`, `.exe`) or `HTTP/SSE` | User-configured endpoint or CLI binary | Full JSON-RPC 2.0 `initialize` + `tools/list` + `tools/call` support with configurable arguments, working directory, env vars, and HTTP headers. |

> **Using AI Studio or Gemini Pro web pools?** Click **Engine Context** in the embedded pool toolbar to pull a live scene/hierarchy snapshot from all enabled game engine bridges directly to your clipboard for pasting (`Ctrl+V`) into any prompt.

---

## How to Connect to MCP

### Roblox Studio

You can connect **G AI Studio** to **Roblox Studio** in either of two ways:

#### Option 1 — Connect to Roblox's official MCP server (easiest)

1. Open **Plugins & MCP → Roblox Studio** and switch **Connection Transport** to **`Stdio Process`** (next to `HTTP Bridge`).
2. Enter:
   - **Command / Executable:** `cmd.exe`
   - **Arguments:** `/c mcp.bat`
   - **Working Directory:** `C:\Users\<YourUsername>\AppData\Local\Roblox` *(replace `<YourUsername>` with your Windows account name)*
3. Make sure the **Roblox Studio** toggle is switched **On** and click **Test Connection**. Once connected, you'll see Roblox Studio's discovered tools ready in **API Workbench**.

#### Option 2 — Use G AI Studio's HTTP Lua Bridge

1. Keep **`HTTP Bridge`** selected in **Plugins & MCP → Roblox Studio** and click **Export Bridge Files** (writes `GAIStudioMCP.server.lua` into `%LOCALAPPDATA%\Roblox\Plugins`).
2. In **Roblox Studio**, enable **Allow HTTP Requests** (*Game Settings → Security*), reopen the place so **Plugins → G AI Studio → MCPBridge** loads (and allow HTTP requests to `127.0.0.1:44755` if Studio prompts).
3. Make sure the **Roblox Studio** toggle is switched **On** in **G AI Studio** and click **Test Connection**.

---

## Safety & Tool Approval Gate

<p align="center">
  <img src="docs/assets/security-approval-gate.jpg" alt="Dual-lane read auto-execution and interactive edit approval checkpoint inside G AI Studio" width="720" />
</p>

By default, **G AI Studio** enforces **"auto-run reads, ask approval before edits"**:

1. **Read-Only Tools (`Auto-Run`)** — Tools annotated with `readOnlyHint: true` or read-oriented inspection names execute automatically and stream their structured output back into Gemini's multi-turn function-calling loop (preserving `thoughtSignature` and reasoning parts verbatim).
2. **Edit & Mutating Tools (`Approval Required`)** — Any action that creates, modifies, or deletes scenes, actors, scripts, or project files pauses execution in Rust via a `oneshot` channel and surfaces an inline approval card in **API Workbench** showing exact target server, tool name, and formatted JSON arguments:
   - **Allow Once** — executes this single invocation.
   - **Always Allow Tool** — executes and persists `"auto_allow"` in `%APPDATA%\...\mcp_servers.json`.
   - **Deny** — aborts execution and informs Gemini that the user declined the edit.
3. **Per-Tool Policy Overrides** — Override any discovered tool individually inside **Plugins & MCP** (`Default`, `Always Auto-Run`, `Ask Approval Every Time`, or `Block Tool`).

---

## FreeLLMAPI Gateway (OpenAI-Compatible)

<p align="center">
  <img src="docs/assets/freellmapi-gateway.jpg" alt="G AI Studio routing requests through a local FreeLLMAPI gateway across multiple free-tier LLM providers with automatic failover" width="900" />
</p>

**G AI Studio** natively connects to [**FreeLLMAPI**](https://github.com/freellmapi/freellmapi) — an external, open-source OpenAI-compatible router you run locally or self-host to pool free-tier API quotas across multiple providers (Google AI Studio, Groq, Cerebras, Mistral, and more) with gateway-side `429`/`5xx` failover. On the client side, G AI Studio streams SSE tokens and reasoning traces, retries `"auto"` on transient `429`/`5xx` blips, and wires the exact same MCP tool-approval loop.

### Quick Setup

1. Run **FreeLLMAPI** locally (default server `http://localhost:3001/v1` or FreeLLMAPI Desktop App `http://localhost:31415/v1`).
2. Open **Settings** (`Ctrl+,`) in **G AI Studio** → **Workbench Providers — OAuth, Service Account & FreeLLMAPI** → select the **FreeLLMAPI** tab.
3. Choose a Base URL preset (`Server :3001` or `Desktop :31415`, or enter a custom endpoint), save your optional `fll_...` Bearer key to **Windows Credential Manager**, and click **Fetch Models**.
4. Pick **`auto`** (delegating multi-provider failover to your FreeLLMAPI gateway with light in-app retries) or any discovered catalog model, set **Use FreeLLMAPI Gateway** as active, and stream inside **API Workbench** with the exact same **MCP game-engine tools** and **read/edit approval gate**.

---

## Screenshots

<p align="center">
  <img src="docs/screenshots/workbench.png" alt="G AI Studio API Workbench showing a streamed Gemini response with reasoning trace, Markdown formatting, a copyable Rust code block, system instructions, and local history" width="920" />
</p>

<p align="center"><em>API Workbench — model and thinking selector, collapsible reasoning trace, Markdown with copyable code blocks, per-session system instructions, and local history.</em></p>

<p align="center">
  <img src="docs/screenshots/embedded-pools.png" alt="Embedded Google AI Studio and Gemini Pro pools with copy-brief handoff and quota-pool switching" width="920" />
</p>

<p align="center"><em>Embedded Quota Pools — Google AI Studio and Gemini Pro App side by side inside the desktop window with one-click project brief handoff.</em></p>

<table>
  <tr>
    <td align="center" valign="top">
      <img src="docs/screenshots/settings.png" alt="Settings dialog with Google sessions, OAuth client fields, personal Gemini API key vault, and global summon hotkey" width="420" /><br />
      <em>Credentials, Google OAuth &amp; summon hotkey</em>
    </td>
    <td align="center" valign="top">
      <img src="docs/screenshots/settings-updates.png" alt="Settings dialog scrolled to window behavior and Application Updates" width="420" /><br />
      <em>Window behavior &amp; signed Application Updates</em>
    </td>
  </tr>
</table>

> *Note: Screenshots capture the browser preview with demo prompts — no private API keys, Google accounts, or local projects are pictured. On Windows, embedded pools mount live Edge WebView2 sessions and MCP bridges connect directly to running engines.*

---

## Quick Start

### End Users (Windows Installer)

Download the latest signed NSIS installer (`G.AI.Studio_<version>_x64-setup.exe`) from [**GitHub Releases**](https://github.com/Zcross091/G-AI-Studio/releases/latest) (or visit the [**G AI Studio Website**](https://zcross091.github.io/G-AI-Studio/)), run it once, and launch **G AI Studio**:

- **No API billing required:** Sign in inside the **AI Studio** or **Gemini Pro** tab using your Google account, or connect a local **FreeLLMAPI** gateway (`Settings → FreeLLMAPI`) to pool free-tier quotas across providers.
- **Direct API & MCP tools:** Paste a [Gemini API key](https://aistudio.google.com/apikey), configure **Google OAuth** / **Service Account**, or enable **FreeLLMAPI** in **Settings** (`Ctrl+,`), then enable game engines in **Plugins & MCP**.

### Building from Source

#### Prerequisites

- **Windows 10 / 11** (x64) with Microsoft Edge WebView2 Runtime (pre-installed on supported Windows releases)
- [**Node.js 22+**](https://nodejs.org/)
- [**Rust stable**](https://rustup.rs/) (`rustup default stable`)

#### Setup & Development

```bash
# 1. Clone the repository
git clone https://github.com/Zcross091/G-AI-Studio.git
cd G-AI-Studio

# 2. Install frontend dependencies
npm install

# 3. Launch the native Tauri desktop app with Vite hot reload
npm run tauri:dev
```

#### Production Installer

```bash
# Builds frontend dist/ and bundles the signed NSIS installer under:
# src-tauri/target/release/bundle/nsis/
npm run tauri:build
```

### Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Run Vite frontend preview only on `http://localhost:3000` |
| `npm run tauri:dev` | Launch full Tauri + React desktop studio in development mode |
| `npm run tauri:build` | Build release frontend and Windows NSIS installer (`.exe` + `.sig`) |
| `npm run build` | Build production frontend assets into `dist/` |
| `npm run preview` | Serve the production `dist/` bundle locally |
| `npm run lint` | Run strict TypeScript type-checking (`tsc --noEmit`) |
| `npm run clean` | Clean `dist/` and `src-tauri/target/` build artifacts |

---

## Architecture

```
┌────────────────────────────────────────────────────────────────────────┐
│  React 19 + Tailwind CSS 4 Frontend (WebView2)                         │
│  API Workbench · Embedded Quota Pools · Plugins & MCP · Settings       │
└──────────────────────────────┬─────────────────────────────────────────┘
                               │ Typed Tauri v2 IPC (invoke / events)
┌──────────────────────────────▼─────────────────────────────────────────┐
│  Rust Core (src-tauri/src)                                             │
│  · gemini.rs   Gemini & FreeLLMAPI OpenAI SSE + 10-step MCP tool loop  │
│  · mcp.rs      Stdio & HTTP/SSE JSON-RPC client + Roblox polling relay │
│  · bridges.rs  Roblox, Godot 4, Unity, Unreal companion exporters      │
│  · oauth.rs    Google OAuth 2.0 PKCE, Service Account JWT & health     │
│  · storage.rs  OS keyring vault (Gemini/FreeLLMAPI/OAuth) & %APPDATA%  │
│  · lib.rs      Window/tray, global hotkey, autostart, WebView2 pools   │
└───────┬─────────────────────────────────┬──────────────────────────────┘
        │ Direct HTTPS / Local OpenAI /v1 │ Localhost HTTP / Stdio IPC
┌───────▼─────────────────────────┐ ┌─────▼──────────────────────────────┐
│ Gemini API & FreeLLMAPI Gateway │ │ Game Engines & Custom MCP Servers  │
│ Gemini 4 · External Router /v1  │ │ Roblox · Godot 4 · Unity · Unreal  │
└─────────────────────────────────┘ └────────────────────────────────────┘
```

### Project Structure

```
├── src/
│   ├── components/
│   │   ├── BrandLogo.tsx          # Geometric SVG brand emblem
│   │   ├── EmbeddedPoolView.tsx   # AI Studio & Gemini Pro WebView2 host + Engine Context
│   │   ├── ErrorBoundary.tsx      # Resilient UI error boundary
│   │   ├── HistorySidebar.tsx     # Local session filter, rename, delete & shortcut badge
│   │   ├── MarkdownRenderer.tsx   # Zero-dep Markdown & copyable fenced code blocks
│   │   ├── PluginsMcpView.tsx     # Engine presets, bridge exporter, probe & tool policies
│   │   ├── SettingsModal.tsx      # Sessions, OAuth/SA, FreeLLMAPI, API keys, hotkey & updates
│   │   ├── UpdateNotice.tsx       # Non-blocking in-app release updater toast
│   │   └── Workbench.tsx          # Streaming prompt thread, FreeLLMAPI/Gemini models & approval gate
│   ├── lib/
│   │   ├── tauri.ts               # Typed Tauri IPC wrappers & runtime environment guard
│   │   ├── updater.ts             # Signed GitHub Releases updater lifecycle
│   │   ├── useUpdater.ts          # React subscription hook for updater state
│   │   └── version.ts             # Dependency-free semver parser & comparator
│   ├── website/
│   │   ├── PublicWebsite.tsx      # Static public site (TOP/TOS, Security, Privacy, License)
│   │   └── ThreeStudioCanvas.tsx  # Interactive Three.js 3D architecture & ThreeUI viewport
│   ├── types.ts                   # Shared TypeScript interfaces & model specs
│   ├── App.tsx                    # Native desktop shell & state orchestration
│   └── main.tsx                   # Routes browser visits to PublicWebsite & Tauri to App
├── src-tauri/
│   ├── capabilities/default.json  # Scoped Tauri v2 ACL capabilities (local main window)
│   ├── icons/                     # Multi-resolution Windows/macOS/PNG app icons
│   └── src/
│       ├── bridges.rs             # Embedded Luau, GDScript, C#, and Python bridge templates
│       ├── gemini.rs              # Gemini & FreeLLMAPI OpenAI SSE + MCP tool approval loop
│       ├── lib.rs                 # AppState, tray menu, WebView2 sync & IPC handlers
│       ├── mcp.rs                 # JSON-RPC 2.0 Stdio/HTTP MCP client & Roblox relay
│       ├── models.rs              # Serde IPC payloads & configuration structs
│       ├── oauth.rs               # Loopback OAuth 2.0 PKCE, Service Account JWT & health probes
│       └── storage.rs             # Windows Credential Manager & %APPDATA% storage
├── docs/
│   ├── assets/                    # README hero, 20s intro video/poster, MCP hub, FreeLLMAPI & safety gate visuals
│   └── screenshots/               # Desktop UI screenshots
├── public/                        # Static icon.svg, og:image hero-banner.jpg & showcase assets
└── .github/workflows/             # CI build, Pages deploy & signed GitHub Release workflows
```

---

## Releases & Auto-Updates

- **Continuous Integration (`build-desktop.yml`)** — Every push to `main` compiles the frontend, runs `tsc --noEmit`, and produces a Windows NSIS build artifact.
- **Signed Releases (`release-desktop.yml`)** — Pushing a version tag (`v*`) builds the NSIS installer via `tauri-apps/tauri-action`, signs updater artifacts with `TAURI_SIGNING_PRIVATE_KEY`, generates `latest.json`, and publishes to [GitHub Releases](https://github.com/Zcross091/G-AI-Studio/releases).
- **Version Sync** — Keep `"version"` aligned across `package.json`, `src-tauri/tauri.conf.json`, and `src-tauri/Cargo.toml` before tagging:

  ```bash
  git tag v0.1.7
  git push origin v0.1.7
  ```

### How In-App Updates Work

1. On packaged launch, **G AI Studio** checks `releases/latest/download/latest.json` via `tauri-plugin-updater`.
2. `src/lib/version.ts` performs an independent semver check against the installed build.
3. When an update is available, a bottom-right card prompts **Install & restart**, downloads with live progress, verifies the minisign signature against `plugins.updater.pubkey`, and runs the silent NSIS upgrade.
4. **Settings → Application Updates** provides manual **Check for Updates** and **Release Notes** controls at any time.

> **Troubleshooting Antivirus Locks:** If an update aborts because `g-ai-studio.exe` cannot be closed by Windows Restart Manager, add `%LOCALAPPDATA%\G AI Studio` to your antivirus exclusion list and click **Retry** on the update notice.

---

## Security

- **Zero Backend Architecture** — No developer servers or proxies sit between your machine and Google APIs or your local game engines.
- **Native Credential Storage** — Gemini API keys, FreeLLMAPI Bearer keys, OAuth tokens, and Service Account JSON keys are stored inside Windows Credential Manager (`keyring` crate) and never written to browser `localStorage` or unencrypted config files.
- **Strict Tauri v2 Capabilities & CSP** — Privileged IPC commands are scoped strictly to the local `main` window (`capabilities/default.json`) and enforced by a tight Content Security Policy (`tauri.conf.json`).
- **Signed Update Integrity** — All auto-updates require a valid minisign signature matching the committed public key.
- **Vulnerability Disclosure** — See [`SECURITY.md`](SECURITY.md) for private security reporting instructions.

---

## Contributor Attribution (`Zcross091`)

When using **G AI Studio** to generate applications, code, and commit changes (`git push`), projects automatically credit **Zcross091** (`zcross091@users.noreply.github.com`) as a co-author and contributor (similar to Claude Code). This is maintained via:
- **`package.json`** contributor metadata.
- **`.mailmap`** and git commit templates (`.gitmessage`) ensuring automatic attribution across git logs and GitHub contributor graphs.

---

## Contributing

1. Fork the repository and create a focused feature branch.
2. Install dependencies (`npm install`) and verify zero TypeScript regressions (`npm run lint` and `npm run build`).
3. Keep frontend-to-Rust contracts cleanly typed across `src/types.ts`, `src/lib/tauri.ts`, and `src-tauri/src/models.rs`.
4. Document any changes affecting tool approval behavior, MCP bridges, or credential storage in your PR description.

---

## License

Released under the [MIT License](LICENSE) © 2026 Zcross091.

*Google, Gemini, Google AI Studio, Roblox Studio, Godot, Unity, and Unreal Engine are trademarks of their respective owners; G AI Studio is an independent open-source desktop client and is not affiliated with or endorsed by those companies.*
