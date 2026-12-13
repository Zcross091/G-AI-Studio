# G AI Studio

A minimal, native Windows desktop application built with **Tauri v2** that connects directly from your PC to the Google Gemini API—with zero developer backend, no browser wrapper, local prompt history, per-session system instructions, a global summon hotkey, and a Windows system tray resident mode.

## Features

- **Direct Native Gemini API Client**: Rust HTTPS streaming client calling `generativelanguage.googleapis.com` (`gemini-4-hydrogen`, `gemini-4-neon`, `gemini-4-carbon`, and `gemini-3.5-flash-lite`) with live token and reasoning-trace streaming.
- **Windows Credential Manager Key Vault**: Stores your personal Gemini API key natively in Windows Credential Manager—never in browser storage or external servers.
- **Local Prompt History & System Instructions**: Conversations, titles, and per-session system instructions are saved locally in Windows `%APPDATA%` with live filtering, inline rename, and delete.
- **Global Summon Hotkey & System Tray**: Summon or hide the studio anywhere on Windows with `Ctrl+Shift+G` (rebindable in Settings), keep it Always on Top, Launch at Windows Login, or minimize cleanly to the system tray.

## Development

Prerequisites on Windows: [Node.js 22+](https://nodejs.org/), [Rust stable](https://rustup.rs/), and Microsoft Edge WebView2 (pre-installed on Windows 10/11).

```bash
npm install
npm run tauri:dev      # Launch native Windows desktop app in dev mode
npm run tauri:build    # Compile standalone Windows NSIS .exe installer
```

## Releases

Pre-built Windows `.exe` installers are built automatically via GitHub Actions and published on [GitHub Releases](https://github.com/Zcross091/G-AI-Studio/releases).

## License

[MIT](LICENSE) © 2026 Zcross091. Not affiliated with or endorsed by Google LLC.
