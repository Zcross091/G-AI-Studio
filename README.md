<p align="center">
  <img src="public/images/banner.png" alt="G AI Studio" width="100%" />
</p>

<h1 align="center">G AI Studio</h1>

<p align="center">
  Desktop and macOS companion for Google AI Studio with a multi-model Gemini workbench,
  4K image studio, global shortcuts, and a unified Google Workspace drawer.
</p>

<p align="center">
  <a href="https://github.com/Zcross091/G-AI-Studio/actions/workflows/build-desktop.yml"><img alt="Build Desktop Apps" src="https://github.com/Zcross091/G-AI-Studio/actions/workflows/build-desktop.yml/badge.svg" /></a>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-blue.svg" /></a>
  <img alt="React 19" src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black" />
  <img alt="Electron" src="https://img.shields.io/badge/Electron-47848F?logo=electron&logoColor=white" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white" />
</p>

<p align="center">
  <a href="#overview">Overview</a> ·
  <a href="#features">Features</a> ·
  <a href="#screenshots">Screenshots</a> ·
  <a href="#getting-started">Getting Started</a> ·
  <a href="#desktop-builds--ci">Desktop Builds</a> ·
  <a href="#security">Security</a> ·
  <a href="#contributing">Contributing</a> ·
  <a href="#license">License</a>
</p>

---

## Overview

G AI Studio turns the Google AI Studio applet model into a full developer workspace. Stream
answers from the Gemini model family, generate 4K reference imagery, attach live Drive, Docs,
and Sheets context to prompts, and summon the whole surface from a global hotkey.

The same codebase ships three ways:

- **Web app / installable PWA** — runs anywhere modern browsers run, works offline as an app shell.
- **Electron desktop apps** — sandboxed installers for macOS, Windows, and Linux, built by GitHub Actions on every push to `main`.
- **Express API server** — hosts the `/api` routes (Gemini streaming, sessions, images, shortcuts) and verifies a Firebase ID token on every protected route.

G AI Studio is an independent project and is not affiliated with or endorsed by Google.

## Features

- **Gemini Workbench** — streaming chat across `gemini-4-hydrogen`, `gemini-4-neon`,
  `gemini-4-carbon`, and `gemini-3.5-flash-lite`, with high-thinking mode, Google Search
  grounding, per-session system instructions, and persistent session history.
- **Image Studio** — prompt-to-image generation at 1K / 2K / 4K across eight aspect ratios,
  with reference-image conditioning, image-search grounding, and optional saved history.
- **Workspace Context Drawer** — browse Drive, Docs, Sheets, Slides, Gmail, Calendar, Tasks,
  Keep, Forms, Chat, Meet, and Contacts; attach items as structured context to any prompt;
  one-click handoffs to Gmail drafts, Docs, Tasks, and Drive files, always behind a
  confirmation step for anything that writes.
- **Global Shortcuts** — configurable summon, command-palette, drawer, new-prompt, and
  thinking-toggle shortcuts, persisted per user, with a compact quick-summon HUD.
- **Sessions & Runs** — conversations and model outputs persist to PostgreSQL with latency
  and grounding metadata, so work survives restarts and sign-outs.
- **Templates & Pins** — reusable, categorized prompt templates, workspace pins, and Keep
  notes synced per account via Firestore with strict, owner-scoped security rules.

## Screenshots

<table>
  <tr>
    <td width="50%">
      <img src="public/images/feature-workbench.jpg" alt="Gemini workbench with streaming responses" />
      <p align="center"><strong>Gemini Workbench</strong><br/>Streaming responses, thinking summaries, and search grounding.</p>
    </td>
    <td width="50%">
      <img src="public/images/feature-image-studio.jpg" alt="4K image studio generating artwork" />
      <p align="center"><strong>Image Studio</strong><br/>1K–4K generation across eight aspect ratios.</p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="public/images/feature-workspace.jpg" alt="Google Workspace drawer" />
      <p align="center"><strong>Workspace Drawer</strong><br/>Drive, Gmail, Docs, Calendar, and more in one drawer.</p>
    </td>
    <td width="50%">
      <img src="public/images/feature-desktop.jpg" alt="Desktop app summoned over other applications" />
      <p align="center"><strong>Desktop Companion</strong><br/>Summon G AI Studio over your IDE or 3D viewport.</p>
    </td>
  </tr>
</table>

> Screenshots are product visualizations of the G AI Studio interface.

## Tech Stack

| Layer | Technology |
| --- | --- |
| UI | React 19, TypeScript, Tailwind CSS 4, Lucide icons, Motion |
| Build | Vite 8 + `vite-plugin-pwa`; Electron / electron-builder for desktop |
| Runtime | Node 22 · Express API server · `tsx` for development |
| AI | `@google/genai` (Gemini model family, Nano Banana image model) |
| Auth | Google Sign-In via Firebase Auth; server-side verification with `firebase-admin` |
| Data | Cloud SQL PostgreSQL (Drizzle ORM) for sessions/runs/images/shortcuts; Cloud Firestore for templates, pins, and notes |
| Google APIs | Drive, Docs, Sheets, Slides, Gmail, Calendar, Tasks, Forms, Chat, Meet, Contacts |
| CI/CD | GitHub Actions — installer builds on every push to `main`; tagged releases publish to GitHub Releases |
| Tooling | Bun (lockfile), ESLint, `@firebase/eslint-plugin-security-rules` |

## Architecture

```
┌──────────────────────────────────────────────────────────────────┐
│  Clients: Web PWA · Electron (macOS / Windows / Linux)          │
│  React 19 SPA — Workbench, Image Studio, Workspace Drawer,      │
│  Command Palette, Global Shortcuts                               │
└──────────────┬─────────────────────────────────┬────────────────┘
               │ /api/* (Firebase ID token)       │ OAuth (Google Workspace scopes)
┌──────────────▼──────────────┐   ┌───────────────▼────────────────┐
│  Express server (server.ts) │   │  Firebase Auth → Workspace     │
│  · Gemini streaming (SSE)   │   │  token → Drive/Docs/Gmail/…    │
│  · Sessions / runs / images │   └────────────────────────────────┘
│  · Shortcut profiles        │
└──────┬──────────────┬───────┘
       │              │
┌──────▼───────┐  ┌────▼──────────────────────────────┐
│ Cloud SQL    │  │ Cloud Firestore                    │
│ PostgreSQL   │  │ · Prompt templates · Workspace    │
│ (Drizzle ORM)│  │   pins · Keep notes (tenant-       │
└──────────────┘  │   scoped, email-verified access)   │
                  └────────────────────────────────────┘
```

- **Frontend** (`src/`) — React views, a Firestore-backed store (`src/lib/firestore-store.ts`),
  the Google Workspace client API layer (`src/lib/workspace-api.ts`), and the shortcut engine
  (`src/lib/shortcuts.ts`).
- **Server** (`server.ts`) — a single Express app. In development it mounts Vite middleware; in
  production it serves `dist/` and hosts the `/api` routes. Protected routes verify a Firebase
  ID token before touching data.
- **Gemini** (`src/lib/gemini-server.ts`) — server-side `@google/genai` client with a model
  allow-list and structured error mapping. The API key never reaches the client.
- **Desktop** (`electron/`) — a minimal sandboxed Electron shell (`contextIsolation: true`,
  `nodeIntegration: false`, `sandbox: true`). Packaged builds load the static bundle from
  `app.asar`; the optional `GAISTUDIO_URL` env var (legacy `STUDIODESK_URL` also accepted)
  points a build at a hosted backend so `/api` calls work.
- **Security** — Firestore rules follow `security_spec.md` (tenant scoping, verified-email
  access, immutable fields, shadow-field rejection); the user-facing policy lives on the app's
  Security page (`#/security`) and in [`SECURITY.md`](SECURITY.md).

## Getting Started

### Prerequisites

- [Bun](https://bun.sh) (the repo ships a `bun.lock`; Node 22 works too)
- A **Gemini API key** from [Google AI Studio](https://aistudio.google.com/apikey). Free-tier
  keys work out of the box; `gemini-4-neon` / `gemini-4-carbon` and image generation may
  require a billing-enabled key.
- For the Workspace drawer: a Google account with Workspace access (Drive, Docs, Gmail, etc.).
- To run the full backend locally you also need PostgreSQL (Cloud SQL or local) and Firebase
  project credentials matching your deployment.

### Installation

```bash
# 1. Install dependencies
bun install

# 2. Configure environment
cp .env.example .env        # set GEMINI_API_KEY (and any backend credentials you use)

# 3. Run the app (web UI + API server)
bun run dev                 # http://localhost:3000
```

### Scripts

| Script | Purpose |
| --- | --- |
| `bun run dev` / `bun start` | Express server with Vite dev middleware (HMR enabled) |
| `bun run build` | Production web build into `dist/` |
| `bun run preview` | Serve the production build locally |
| `bun run lint` | TypeScript check (`tsc --noEmit`) |
| `bun run dev:desktop` | Electron shell against the dev server (`GAISTUDIO_DEV_URL` overrides the URL) |
| `bun run bundle:updater` | Bundle the auto-updater (`src/updater.ts`) into `electron/updater.cjs` (runs automatically as part of `dist:*`) |
| `bun run dist` | Package for the host platform into `release/` |
| `bun run dist:mac` / `dist:win` / `dist:linux` | Platform installers (DMG/ZIP, NSIS, AppImage/DEB) |
| `bun run clean` | Remove `dist/` and build artifacts |

> Desktop packaging sets `ELECTRON_BUILD=true` (handled by CI) so Vite emits relative asset
> URLs that load from `file://` inside `app.asar`.

## Project Structure

```
├── electron/            # Electron main process (sandboxed shell)
├── build-resources/     # Desktop icon + packaging resources
├── public/              # PWA icons, manifest assets, README/website images
├── .github/workflows/   # CI: multi-OS installer builds + tag releases
├── server.ts            # Express API + Vite dev/production entrypoint
├── src/
│   ├── components/      # Workbench, Image Studio, Drawer, Palette, Shortcuts
│   ├── pages/           # Terms, Privacy, Security, Contributing, License pages
│   ├── db/              # Drizzle schema, migrations, queries (PostgreSQL)
│   ├── lib/             # Firebase, Gemini, Workspace API, shortcuts, stores
│   ├── middleware/      # Auth token verification
│   ├── hooks/           # PWA install, online status
│   └── types/           # Shared domain types
├── firestore.rules      # Tenant-scoped Firestore security policy
├── security_spec.md     # Invariants + adversarial test payloads
└── metadata.json        # AI Studio applet manifest
```

## API Surface

All `/api/*` routes accept a Firebase ID token (`Authorization: Bearer <token>`) where a user
context is required.

| Route | Description |
| --- | --- |
| `GET /api/health` | Liveness probe |
| `GET /api/sessions` · `POST /api/sessions` | List / create prompt sessions |
| `PATCH /api/sessions/:id` · `DELETE /api/sessions/:id` | Update / delete a session |
| `GET /api/sessions/:id/runs` · `POST /api/sessions/:id/runs` | List / append conversation runs |
| `GET /api/images` · `DELETE /api/images/:id` | Image generation history |
| `GET /api/shortcuts` · `PUT /api/shortcuts` | Per-user keyboard shortcut profile |
| `POST /api/gemini/stream` | SSE streaming chat (model, history, system instruction, thinking, grounding, attached context, inline image) |
| `POST /api/gemini/quick-refine` | One-shot prompt refinement |
| `POST /api/gemini/image` | Image generation (1K–4K, 8 aspect ratios, optional save-to-history) |

Model selection is enforced server-side against an allow-list. High-thinking requests route to
`gemini-4-carbon` with `ThinkingLevel.HIGH`; search-grounded requests route to
`gemini-4-hydrogen` with the `googleSearch` tool.

## Desktop Builds & CI

- **Every push to `main`** — [`.github/workflows/build-desktop.yml`](.github/workflows/build-desktop.yml)
  builds and uploads preview installers for macOS (arm64 + x64 DMG/ZIP), Windows (x64 NSIS), and
  Linux (x64 AppImage + DEB) as 30-day artifacts.
- **Tag `v*`** — [`release-desktop.yml`](.github/workflows/release-desktop.yml) builds the
  release installers, signs them when signing secrets are configured (Windows Authenticode;
  macOS Developer ID + notarization), and publishes a GitHub Release with the installers plus
  update metadata (`latest*.yml`, `.blockmap`). Without secrets it falls back to unsigned
  builds with a workflow warning — see the workflow header for the required secret names.
- **In-place updates** — packaged apps check GitHub Releases via `electron-updater`
  (`src/updater.ts`) and install new versions over the previous install, so users never
  uninstall by hand. This requires a consistent signing identity across releases.
- Builds use `electron-builder --publish never` with artifacts landing in `release/`; unsigned
  builds may trigger SmartScreen (Windows) or Gatekeeper (macOS) prompts on first launch.

## Security

G AI Studio protects user data with a defense-in-depth posture:

- **No client-side secrets** — the Gemini API key lives server-side only; the desktop shell is
  fully sandboxed (`contextIsolation`, no node integration).
- **In-memory Workspace token** — Google Workspace access tokens are kept in memory only, never
  in `localStorage`/`sessionStorage`, and cleared on sign-out.
- **Token-verified access** — every data route verifies a Firebase ID token; Firestore rules
  additionally require a verified email and strict tenant scoping (`/users/{uid}/...`) with
  field-level validation.
- **Confirmed writes** — Workspace mutations (drafts, docs, tasks, files) require an explicit
  confirmation step in the UI.
- **Reporting** — see [`SECURITY.md`](SECURITY.md) for the vulnerability disclosure process, and
  the app's Security page (`#/security`) for details.

## Testing

- `bun run lint` — full TypeScript type-check (run before every pull request).
- `bun run build` — verifies the production bundle compiles.
- Firestore rules are unit-tested by `firestore.rules.test.ts`; keep rule changes aligned with
  the adversarial cases in `security_spec.md`.

## Contributing

Pull requests are welcome. The full guide is in [`CONTRIBUTING.md`](CONTRIBUTING.md) and on the
app's Contributing page (`#/contributing`). The short version:

1. Fork, install with `bun install`, and run `bun run lint` + `bun run build` before pushing.
2. Keep changes focused: one pull request, one thing; match the existing dark theme and style.
3. Call out anything affecting user-facing behavior, data handling, or security in the PR
   description.
4. Follow [`SECURITY.md`](SECURITY.md) for vulnerabilities; be respectful and constructive in
   all project spaces.

## License

[MIT](LICENSE) © 2026 Zcross091 — free to use, copy, modify, and distribute. Third-party
components remain under their own licenses. Google, Gemini, Firebase, and Google Workspace are
trademarks of Google LLC; this project is not affiliated with or endorsed by Google.

---

<p align="center">
  <strong>G AI Studio</strong> — a desktop &amp; macOS companion for Google AI Studio.
</p>
