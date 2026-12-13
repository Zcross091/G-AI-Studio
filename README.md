<p align="center">
  <img src="public/icon.svg" alt="G AI Studio logo" width="96" />
</p>

<h1 align="center">G AI Studio</h1>

<p align="center">
  Native Windows desktop studio for the Google Gemini API — streaming workbench, embedded
  AI Studio and Gemini pools, Google OAuth, global summon hotkey, and signed in-app updates.
</p>

<p align="center">
  <a href="https://github.com/Zcross091/G-AI-Studio/actions/workflows/build-desktop.yml"><img alt="Build Windows Desktop App" src="https://github.com/Zcross091/G-AI-Studio/actions/workflows/build-desktop.yml/badge.svg" /></a>
  <a href="https://github.com/Zcross091/G-AI-Studio/actions/workflows/release-desktop.yml"><img alt="Release Windows Desktop App" src="https://github.com/Zcross091/G-AI-Studio/actions/workflows/release-desktop.yml/badge.svg" /></a>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-blue.svg" /></a>
  <img alt="Tauri v2" src="https://img.shields.io/badge/Tauri-v2-24C8DB?logo=tauri&logoColor=white" />
  <img alt="React 19" src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black" />
  <img alt="Windows" src="https://img.shields.io/badge/Platform-Windows-0078D6?logo=windows&logoColor=white" />
</p>

<p align="center">
  <img src="docs/screenshots/workbench.png" alt="G AI Studio API Workbench — streamed Gemini response with reasoning trace, Markdown code block, local history sidebar, and per-session system instructions" width="960" />
</p>

<p align="center">
  <a href="#overview">Overview</a> ·
  <a href="#features">Features</a> ·
  <a href="#screenshots">Screenshots</a> ·
  <a href="#getting-started">Getting Started</a> ·
  <a href="#scripts">Scripts</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#desktop-builds--releases">Builds &amp; Releases</a> ·
  <a href="#auto-updates">Auto-Updates</a> ·
  <a href="#security">Security</a> ·
  <a href="#contributing">Contributing</a> ·
  <a href="#license">License</a>
</p>

---

## Overview

G AI Studio is a native Windows desktop application built with **Tauri v2** and React. It
connects directly from your PC to the Google Gemini API — there is no developer backend, no
browser wrapper, and no account server. Your API key stays in Windows Credential Manager,
your prompt history stays in `%APPDATA%`, and the app updates itself in place from signed
GitHub Releases.

Alongside the direct-API workbench, G AI Studio embeds hosted AI Studio and Gemini pools in
native child webviews, supports Google OAuth (PKCE) for Workspace workflows, and stays
resident in the system tray behind a global summon hotkey.

## Features

- **Direct Gemini streaming** — a Rust HTTPS client streams tokens and reasoning traces from
  `generativelanguage.googleapis.com` across `gemini-4-hydrogen`, `gemini-4-neon`,
  `gemini-4-carbon`, and `gemini-3.5-flash-lite`, with high-thinking mode and per-session
  system instructions. Responses render as Markdown with copyable code blocks.
- **Credential-manager API key vault** — your Gemini API key is stored in Windows Credential
  Manager via the OS keyring. It is never placed in browser storage and never sent anywhere
  except Google's API.
- **Local prompt history** — sessions, titles, and system instructions persist locally in
  `%APPDATA%` with filtering, inline rename, and delete. No cloud database.
- **Embedded pools** — AI Studio and Gemini web pools run in synchronized native child
  webviews beside the workbench, with obscured-view handling and session handoff notices.
- **Google OAuth (PKCE)** — bring your own Google OAuth client in Settings to sign in for
  Workspace workflows; tokens are exchanged and handled by the Rust OAuth module.
- **Global summon hotkey & tray residency** — summon or hide the studio anywhere with
  `Ctrl+Shift+G` (rebindable), keep it always on top, launch at Windows login, or minimize
  to the system tray.
- **Signed in-app updates** — on startup the app checks GitHub Releases, runs an explicit
  semver version match, and offers to install the new signed build in place (see
  [Auto-Updates](#auto-updates)).

## Screenshots

The API Workbench is the core of the app — streamed answers with a reasoning trace, Markdown
rendering with copyable code blocks, per-session system instructions, and local history in
the sidebar.

<p align="center">
  <img src="docs/screenshots/workbench.png" alt="G AI Studio API Workbench showing a streamed Gemini response with reasoning trace, Markdown formatting, a copyable Rust code block, system instructions, and local history" width="920" />
</p>

<p align="center"><em>API Workbench — model and thinking controls, reasoning trace, Markdown with copyable code, and local history.</em></p>

AI Studio and Gemini Pro run as embedded pools in the same window. When a quota pool is
exhausted, one click copies your project brief and hands you off to the fresh pool.

<p align="center">
  <img src="docs/screenshots/embedded-pools.png" alt="Embedded Google AI Studio and Gemini Pro pools with copy-brief handoff and quota-pool switching" width="920" />
</p>

<p align="center"><em>Embedded pools — AI Studio and Gemini Pro in one window. Browser preview shown; the desktop build mounts the live pages in WebView2.</em></p>

Settings cover Google sessions, OAuth and the API key vault, the summon hotkey, window
behavior, and signed in-app updates.

<table>
  <tr>
    <td align="center" valign="top">
      <img src="docs/screenshots/settings.png" alt="Settings dialog with Google sessions, OAuth client fields, personal Gemini API key vault, and global summon hotkey" width="420" /><br />
      <em>Credentials, OAuth &amp; summon hotkey</em>
    </td>
    <td align="center" valign="top">
      <img src="docs/screenshots/settings-updates.png" alt="Settings dialog scrolled to window behavior and the Application Updates section with Check for Updates and Release Notes actions" width="420" /><br />
      <em>Window behavior &amp; Application Updates</em>
    </td>
  </tr>
</table>

> Screenshots show the browser preview with demo conversations — no account data, API keys, or
> personal prompts are pictured. In the installed Windows build the embedded pools mount live
> and in-app installs are enabled.

## Getting Started

### Prerequisites

- **Windows 10/11** with Microsoft Edge WebView2 (pre-installed on supported Windows versions)
- [Node.js 22+](https://nodejs.org/)
- [Rust stable](https://rustup.rs/) (`rustup default stable`)
- A [Gemini API key](https://aistudio.google.com/apikey) — entered in the app's Settings and
  stored in Windows Credential Manager

### Installation

```bash
# Clone the repository
git clone https://github.com/Zcross091/G-AI-Studio.git
cd G-AI-Studio

# Install JavaScript dependencies
npm install
```

Then launch the app and paste your Gemini API key in **Settings**. Google OAuth credentials
are likewise entered in Settings if you want Workspace sign-in.

### Run the app

```bash
npm run tauri:dev    # Vite dev server + Tauri desktop app with hot reload
```

### Build the installer

```bash
npm run tauri:build  # produces the NSIS installer under src-tauri/target/release/bundle/nsis/
```

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Vite frontend only on `http://localhost:3000` (browser preview) |
| `npm run tauri:dev` | Full desktop app in development mode |
| `npm run tauri:build` | Release build — signed NSIS installer (`.exe` + updater `.sig` when signing is configured) |
| `npm run build` | Production frontend build into `dist/` (run automatically by Tauri before bundling) |
| `npm run preview` | Serve the production frontend build locally |
| `npm run lint` | TypeScript type-check (`tsc --noEmit`) |
| `npm run clean` | Remove `dist/` and `src-tauri/target/` |

## Architecture

```
┌──────────────────────────────────────────────────────────────┐
│  React frontend (WebView2)                                   │
│  Workbench · Embedded pools · History · Settings             │
└──────────────┬───────────────────────────────────────────────┘
               │ Tauri IPC (invoke / events)
┌──────────────▼───────────────────────────────────────────────┐
│  Rust core (src-tauri)                                       │
│  · Gemini HTTPS streaming (reqwest, SSE)                     │
│  · Google OAuth (PKCE) · OS keyring credential storage       │
│  · Local session/preference storage (%APPDATA%)              │
│  · Embedded pool webviews · global shortcut · tray · autostart│
│  · Updater plugin (signed checks against GitHub Releases)    │
└──────────────┬───────────────────────────────────────────────┘
               │ HTTPS, your own API key
        ┌──────▼───────────────────┐
        │ generativelanguage.      │
        │ googleapis.com (Gemini)  │
        └──────────────────────────┘
```

- **Frontend** (`src/`) — React 19 + Tailwind CSS 4 UI. `src/lib/tauri.ts` is the typed IPC
  bridge to Rust; `src/lib/updater.ts` + `src/lib/version.ts` implement the startup update
  check and semver matcher.
- **Rust core** (`src-tauri/src/`) — Gemini streaming client (`gemini.rs`), Google OAuth
  (`oauth.rs`), local storage and keyring access (`storage.rs`), model types (`models.rs`),
  and app wiring including tray, autostart, global shortcut, and embedded webview pools
  (`lib.rs`).
- **No backend** — there is intentionally no server in this architecture. All AI traffic goes
  directly from the desktop app to Google using your key.

## Project Structure

```
├── src/                  # React frontend (workbench, pools, settings, updater)
│   ├── components/       # BrandLogo, Workbench, EmbeddedPoolView, HistorySidebar, SettingsModal, …
│   └── lib/              # Tauri IPC bridge, updater, version matcher
├── src-tauri/            # Rust desktop core
│   ├── capabilities/     # Tauri permissions (core, window, webview, autostart, updater)
│   ├── icons/            # Bundle icons
│   └── src/              # gemini.rs · oauth.rs · storage.rs · models.rs · lib.rs
├── public/               # Static assets (app icon, embedded-pool imagery)
├── docs/screenshots/     # README screenshots (browser preview, demo data)
├── .github/workflows/    # Windows build + signed release pipelines
└── index.html            # Bare Vite/Tauri entry shell
```

## Desktop Builds & Releases

- **Every push to `main`** — [`build-desktop.yml`](.github/workflows/build-desktop.yml) builds
  the Windows NSIS installer and uploads it as a workflow artifact.
- **Tag `v*`** — [`release-desktop.yml`](.github/workflows/release-desktop.yml) builds the
  signed installer via `tauri-apps/tauri-action`, generates the updater feed (`latest.json`),
  and publishes a GitHub Release with the installer, its `.sig`, and `latest.json`.
- **Versioning** — keep the version in sync across `package.json`, `src-tauri/tauri.conf.json`,
  and `src-tauri/Cargo.toml`, then cut a release:

  ```bash
  git tag v0.1.4
  git push origin v0.1.4
  ```

- **Signing** — updater artifacts are signed with a minisign key. The public key is committed
  in `tauri.conf.json` (`plugins.updater.pubkey`); the private key lives in the
  `TAURI_SIGNING_PRIVATE_KEY` repository secret. Losing that key means existing installs will
  reject future updates, so keep a backup.

Pre-built installers are published on [GitHub Releases](https://github.com/Zcross091/G-AI-Studio/releases).

## Auto-Updates

On startup (packaged builds only), the app:

1. Fetches `latest.json` from the latest GitHub Release via the Tauri updater plugin.
2. Runs the candidate version through the local semver matcher (`src/lib/version.ts`) against
   the installed version — an explicit second gate on top of the plugin's own comparison.
3. If a newer version exists, an in-app update card appears in the bottom-right corner with the
   new version and an **Install & restart** button. It shows download progress, then hands off
   to the NSIS installer, which verifies the minisign signature against the committed public
   key, replaces the app in place, and relaunches it. No manual uninstall/reinstall is ever
   required.

**Settings → Application Updates** shows the installed version, has a **Check for Updates**
button, and re-offers the install at any time. If an install cannot complete (for example an
antivirus blocks the downloaded installer), the card keeps the error on screen with **Retry**
and **Download manually** actions instead of failing silently.

Automatic startup checks never interrupt the app: when there is nothing new, or when the device
is offline, the check is a no-op.

> **If an install aborts** with a "could not be closed / still running" style error, an
> antivirus is holding `g-ai-studio.exe` open. Tauri's NSIS updater asks Windows Restart
> Manager to shut down anything using that file and aborts when a holder cannot be stopped
> (antivirus services usually cannot). Add the install folder — `%LOCALAPPDATA%\G AI Studio` —
> to your antivirus exclusions, then retry from the update card.

## Security

- **Key custody** — the Gemini API key lives in Windows Credential Manager (OS keyring),
  never in browser storage, plain files, or any server.
- **Direct-only traffic** — requests go from the Rust core straight to Google. No telemetry,
  no analytics, no intermediary backend.
- **Content Security Policy** — the webview CSP (`tauri.conf.json`) restricts sources to
  self, the IPC bridge, and Google Fonts.
- **Signed updates** — every update package is verified against the committed minisign public
  key before installation; tampered downloads are rejected.
- **Reporting** — see [`SECURITY.md`](SECURITY.md) for the vulnerability disclosure process.

## Testing

- `npm run lint` — full TypeScript type-check.
- `npm run tauri:build` — production build, the same command CI runs.
- The version matcher in `src/lib/version.ts` is dependency-free; sanity-check changes with
  Node's type stripping (`node -e "import('./src/lib/version.ts')..."`).

## Contributing

Contributions are welcome:

1. Fork, install with `npm install`, and run `npm run lint` before pushing.
2. Keep changes focused — one pull request, one thing — and follow the existing style:
   typed IPC boundaries in `src/lib/tauri.ts`, Rust modules per concern in `src-tauri/src/`.
3. Call out anything affecting user-facing behavior, credential handling, or security in the
   PR description.
4. For vulnerabilities, follow [`SECURITY.md`](SECURITY.md) instead of opening a public issue.
   Be respectful and constructive in all project spaces.

## License

[MIT](LICENSE) © 2026 Zcross091 — free to use, copy, modify, and distribute. Third-party
components remain under their own licenses. Google, Gemini, and Google AI Studio are
trademarks of Google LLC; this project is not affiliated with or endorsed by Google.

---

<p align="center">
  <strong>G AI Studio</strong> — native Windows desktop studio for the Gemini API.
</p>
