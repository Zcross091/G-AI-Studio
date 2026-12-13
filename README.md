# G AI Studio

> Lightweight desktop and macOS companion for Google AI Studio — a multi-model Gemini workbench, 4K image studio, and a unified Google Workspace context drawer, delivered as a web PWA, an Electron desktop app, and installers for macOS, Windows, and Linux.

G AI Studio turns the Google AI Studio applet model into a full developer workspace: stream answers from the Gemini 4 model family, generate 4K reference imagery with `gemini-nano-banana-3`, attach live Drive / Docs / Sheets context to prompts, and summon the whole surface from a global hotkey.

---

## Features

- **Gemini 4 Workbench** — streaming chat across `gemini-4-hydrogen`, `gemini-4-neon`, `gemini-4-carbon`, and `gemini-3.5-flash-lite`, with optional high-thinking mode, Google Search grounding, and per-session system instructions.
- **Image Studio** — prompt-to-image generation at 1K / 2K / 4K across eight aspect ratios, with reference-image conditioning, image-search grounding, and an optional persistent generation history.
- **Workspace Context Drawer** — browse Drive, Docs, Sheets, Slides, Gmail, Calendar, Tasks, Keep, Forms, Chat, Meet, and Contacts; attach up to eight items as structured context to any prompt; one-click handoffs to Gmail drafts, Docs, Tasks, and Drive.
- **Global Summon** — configurable keyboard shortcuts (summon, command palette, drawer, new prompt, thinking toggle) persisted per user; compact "always-on-top" mode.
- **Sessions & Runs** — every conversation and model output is persisted to Cloud SQL (PostgreSQL) with latency and grounding metadata, so work survives sign-outs.
- **Prompt Templates & Pins** — reusable, categorized prompt templates and workspace pins synced per account via Firestore.
- **Cross-platform distribution** — the same codebase ships as an installable PWA, a sandboxed Electron shell, and DMG / ZIP / NSIS / AppImage / DEB installers.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| UI | React 19, TypeScript, Tailwind CSS 4, Lucide icons, Motion (framer-motion) |
| Build | Vite 8 + `vite-plugin-pwa`, Electron / electron-builder for desktop |
| Runtime | Node 22, Express API server, `tsx` for development |
| AI | `@google/genai` (Gemini 4 family + Nano Banana 3 image model) |
| Auth | Google Sign-In via Firebase Auth; server-side verification with `firebase-admin` |
| Data | Cloud SQL PostgreSQL (Drizzle ORM) for sessions / runs / images / shortcut profiles; Cloud Firestore for templates, pins, and Keep notes |
| Google APIs | Drive, Docs, Sheets, Slides, Gmail, Calendar, Tasks, Keep, Forms, Chat, Meet, Contacts |
| CI/CD | GitHub Actions — installer builds on every push to `main`; tagged releases publish to GitHub Releases |
| Tooling | Bun (lockfile), ESLint, `@firebase/eslint-plugin-security-rules` |

---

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

- **Frontend** (`src/`) — React views, a Firestore-backed store (`src/lib/firestore-store.ts`), Google Workspace client API layer (`src/lib/workspace-api.ts`), and shortcut engine (`src/lib/shortcuts.ts`).
- **Server** (`server.ts`) — single Express app. In development it proxies Vite's middleware; in production it serves `dist/` and hosts the `/api` routes. All `/api/*` routes verify a Firebase ID token before touching data.
- **Gemini** (`src/lib/gemini-server.ts`) — server-side `@google/genai` client with a model allow-list and structured error mapping. The API key never reaches the client.
- **Desktop** (`electron/`) — minimal sandboxed Electron shell (`contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`). Packaged builds load the static bundle from `app.asar`; the optional `GAISTUDIO_URL` env var points a build at a hosted backend.
- **Security** — Firestore rules follow the specification in `security_spec.md` (tenant scoping, email-verified access, immutable fields, shadow-field rejection); the full policy is in `firestore.rules` and the user-facing description is on the app's Security page (`#/security`).

---

## Prerequisites

- [Bun](https://bun.sh) (the repo ships a `bun.lock`; Node 22 works too)
- A **Gemini API key** — created in [Google AI Studio](https://aistudio.google.com/apikey). Free-tier keys work out of the box; `gemini-4-neon` / `gemini-4-carbon` and image generation may require a billing-enabled key.
- For the Google Workspace drawer: a Google account with Workspace API access (Drive, Docs, Gmail, etc.).
- To run the full backend locally you also need PostgreSQL (Cloud SQL or local) and Firebase project credentials, matching your deployment.

## Getting Started

```bash
# 1. Install dependencies
bun install

# 2. Configure environment
cp .env.example .env      # set GEMINI_API_KEY (and any backend credentials you use)

# 3. Run the app (web UI + API server)
bun run dev               # http://localhost:3000
```

### npm scripts

| Script | Purpose |
| --- | --- |
| `bun run dev` / `bun start` | Start the Express server with Vite dev middleware (HMR enabled) |
| `bun run build` | Production web build into `dist/` |
| `bun run preview` | Serve the production build locally |
| `bun run lint` | TypeScript check (`tsc --noEmit`) |
| `bun run dev:desktop` | Launch the Electron shell against the dev server (`GAISTUDIO_DEV_URL` overrides the URL) |
| `bun run dist` | Package for the host platform into `release/` |
| `bun run dist:mac` / `dist:win` / `dist:linux` | Platform-specific installers (DMG/ZIP, NSIS, AppImage/DEB) |
| `bun run clean` | Remove `dist/` and build artifacts |

> Desktop packaging sets `ELECTRON_BUILD=true` (handled by CI) so Vite emits relative asset URLs that load from `file://` inside `app.asar`.

---

## Project Structure

```
├── electron/            # Electron main process (sandboxed shell)
├── build-resources/     # Desktop icon + packaging resources
├── public/              # PWA icons, manifest assets
├── .github/workflows/   # CI: multi-OS installer builds + tag releases
├── server.ts            # Express API + Vite dev/production entrypoint
├── src/
│   ├── components/      # Workbench, Image Studio, Drawer, Palette, Shortcuts
│   ├── pages/           # Legal, Security, Contributing pages
│   ├── db/              # Drizzle schema, migrations, queries (PostgreSQL)
│   ├── lib/             # Firebase, Gemini, Workspace API, shortcuts, stores
│   ├── middleware/      # Auth token verification
│   ├── hooks/           # PWA install, online status
│   └── types/           # Shared domain types
├── firestore.rules      # Tenant-scoped Firestore security policy
├── security_spec.md     # Invariants + adversarial test payloads
└── metadata.json        # AI Studio applet manifest
```

---

## API Surface (summary)

All `/api/*` routes accept a Firebase ID token (`Authorization: Bearer <token>`) where a user context is required.

| Route | Description |
| --- | --- |
| `GET /api/health` | Liveness probe |
| `GET/POST /api/sessions` · `PATCH/DELETE /api/sessions/:id` | Prompt session CRUD (owned by user) |
| `GET/POST /api/sessions/:id/runs` | Conversation runs for a session |
| `GET /api/images` · `DELETE /api/images/:id` | Image generation history |
| `GET/PUT /api/shortcuts` | Per-user keyboard shortcut profile |
| `POST /api/gemini/stream` | SSE streaming chat (model, history, system instruction, thinking, grounding, attached context, inline image) |
| `POST /api/gemini/quick-refine` | One-shot prompt refinement via `gemini-3.5-flash-lite` |
| `POST /api/gemini/image` | Image generation (1K–4K, 8 aspect ratios, reference image, optional save-to-history) |

Model selection is enforced server-side against an allow-list; high-thinking requests are routed to `gemini-4-carbon` with `ThinkingLevel.HIGH`, and search-grounded requests to `gemini-4-hydrogen` with the `googleSearch` tool.

---

## Desktop Builds & CI

- **Every push to `main`** — [`.github/workflows/build-desktop.yml`](.github/workflows/build-desktop.yml) builds and uploads installers for macOS (arm64 + x64), Windows (x64 NSIS), and Linux (x64 AppImage + DEB) as 30-day artifacts.
- **Tag `v*`** — the same workflow additionally publishes the installers to a GitHub Release.
- Builds use `electron-builder --publish never`; artifacts land in `release/`.

## Security

G AI Studio treats user data and credentials with a defense-in-depth posture:

- **No client-side secrets** — the Gemini API key lives server-side only; the desktop shell is fully sandboxed.
- **Token-verified data access** — every data route verifies a Firebase ID token; Firestore rules additionally require verified email and strict tenant scoping (`/users/{uid}/...`).
- **Spec-driven rules** — `security_spec.md` documents the data invariants and a "dirty dozen" of adversarial payloads that must be rejected; `firestore.rules` is the implementation.
- **Reporting** — see [SECURITY.md](SECURITY.md) for the vulnerability disclosure process and scope.

## Testing

- `bun run lint` — full TypeScript type-check (run before every pull request).
- `bun run build` — verifies the production bundle compiles.
- Firestore rules are unit-tested by `firestore.rules.test.ts`; keep new rule changes aligned with the adversarial cases in `security_spec.md`.

## Contributing

Pull requests are welcome. The full guide lives on the app's [Contributing page](CONTRIBUTING.md); the short version:

1. Fork and install with `bun install`, then run `bun run lint` and `bun run build` locally.
2. Keep changes focused — one pull request, one thing — and match the existing dark theme and code style.
3. Call out anything affecting user-facing behavior, data handling, or security in the PR description.
4. Follow [SECURITY.md](SECURITY.md) for vulnerabilities; follow [CONTRIBUTING.md](CONTRIBUTING.md) for bug reports and conduct.

## License

[MIT](LICENSE) © 2026 Zcross091 — free to use, copy, modify, and distribute.

---

**G AI Studio** — a desktop & macOS companion for Google AI Studio.
