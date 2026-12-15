# Hyperframes Composition Brief: G AI Studio

## Objective
Create a 20-second launch-style brag video for G AI Studio, a native Windows desktop studio for Google Gemini and game engines.

## Output
- Composition directory: `C:\Users\afaqa\OneDrive\Documents\Development\G AI Studio\brag-output-2026-12-15-164134\composition\`
- Rendered video: `C:\Users\afaqa\OneDrive\Documents\Development\G AI Studio\brag-output-2026-12-15-164134\brag.mp4`
- Format: landscape — 1920x1080
- Duration: 20s

## Source Material
- Project root: `C:\Users\afaqa\OneDrive\Documents\Development\G AI Studio`
- Primary files read: `README.md`, `index.html`, `src/components/PublicWebsite.tsx`, `src/components/ThreeStudioCanvas.tsx`
- Product name: G AI Studio
- Tagline / strongest claim: "Zero developer servers. Direct custody on Windows."
- Key UI or visual moment to recreate: the direct SSE API workbench — a prompt line, a streaming Gemini response with a reasoning-trace indicator, and two quota-pool badges
- Copy that must appear verbatim:
  - "Zero developer servers." (hook, re-cased as "ZERO DEVELOPER SERVERS.")
  - "Add a party UI to my Roblox place" (simulated prompt in the workbench scene)
  - "AI Studio · 78%" and "Gemini Pro · 41%" (quota-pool badges — explicitly plausible stand-ins, not real account data)
  - "MODEL CONTEXT PROTOCOL" (kicker)
  - "One workbench. Four engines."
  - Roblox Studio · `127.0.0.1:44755` · GAIStudioMCP (port and name verbatim from README)
  - Godot 4 · `127.0.0.1:6505/mcp`
  - Unity · `127.0.0.1:6506/mcp`
  - Unreal · `127.0.0.1:6507/mcp`
  - "Auto-runs reads · Asks before it edits" (safety-gate chip)
  - "G AI STUDIO" (wordmark)
  - "Native Windows studio for Google Gemini & game engines." (subline)
  - "Download for Windows" (CTA button)

## Creative Direction
- Tone preset: `polished`
- Creative direction: quiet premium product film — "direct custody" stated once, then shown
- Interpretation: few scenes, long holds, soft crossfades (0.5s), restrained motion; type carries the weight, SFX whisper. Minimal SFX (2 cues total).
- Angle: A quiet, premium product film about custody. The claim the project actually makes — "Zero developer servers. Direct custody on Windows." — is the hook. Everything after it shows the product doing its thing: a prompt typed in the workbench, Gemini's answer streaming with a reasoning trace, quota-pool badges, then four engine bridge cards arriving one by one. No SaaS fog — just the architecture the README describes, shown working.
- Hook: Black-ink frame (#0B0D11). "ZERO DEVELOPER SERVERS." slams in fast (0.3s), holds; a thin blue (#4F8BFF) underline draws beneath it. Small kicker above: "G AI STUDIO". Faint 3D wireframe architecture fades up behind at low opacity.
- Outro / punchline: G AI STUDIO wordmark lands on the music's strong cue (17.47s); subline + "Download for Windows" button settle under it; single ring SFX over the music fade-out; hold to black.
- Avoid:
  - Generic SaaS language ("streamline your workflow" is banned)
  - Abstract filler visuals
  - Unrelated visual redesign
  - Anything louder than the music bed; no risers/impacts beyond the single logo ring

## Visual Identity
- Background: #0B0D11
- Text: #F3F4F6
- Accent: #4F8BFF
- Display font: Plus Jakarta Sans (600–700)
- Body font: DM Sans (400–700); monospace details in JetBrains Mono (400–600)
- Visual references from the project: the interactive Three.js 3D architecture canvas (subsystem wireframe with explode slider) — represented as a faint, slowly-exploding wireframe behind scenes, not interactively recreated

## Storyboard
Use the storyboard in `brag-plan.md` as the creative contract.

Scene summary:
1. Hook — 3s — "G AI STUDIO" kicker + "ZERO DEVELOPER SERVERS." slams in (0.3s), blue underline draws, faint 3D wireframe behind
2. The Workbench — 7s — recreated dark panel: prompt "Add a party UI to my Roblox place" types in (3–4 low key ticks), Gemini response streams character-by-character starting at 8.74s with pulsing "Reasoning…" chip, header quota badges "AI Studio · 78%" / "Gemini Pro · 41%"
3. Engine Bridges — 6s — "MODEL CONTEXT PROTOCOL" kicker + "One workbench. Four engines."; four bridge cards reveal on the beat grid 13.11 / 13.64 / 14.20 / 14.73s then HOLD the full set; safety-gate chip "Auto-runs reads · Asks before it edits" settles last
4. Logo & CTA — 4s — G AI STUDIO wordmark lands beat-locked 17.47s, subline + "Download for Windows" button settle, music fades out over last 1.5s, hold to black

Transitions: soft 0.5s crossfades between scenes; final scene holds to black.

## Audio
- Audio role: sparse professional accents over a clean bed
- Audio arc: bed fades in under the hook → steady through the flow → whisper ticks at stream start and card reveals → single ring on the logo as the bed fades out
- Music: `happy-beats-business-moves-vol-12-by-ende-dot-app.mp3` (copied to `composition/assets/music/`)
- Music treatment: fade in over first 0.5s at ~0.35 volume; hold steady; fade out over final 1.5s so the closing ring SFX rings over the tail
- Music cue guidance: bundled preset at `assets/music/cues/happy-beats-business-moves-vol-12-by-ende-dot-app.music-cues.md` (+ `.json`) — track is 117.36s at ~109.96 BPM. Strong-cue locks (3 max): **8.74s** (stream start), **13.11s** (first bridge card), **17.47s** (logo landing). Beat grid for the card sequence: 13.11 / 13.64 / 14.20 / 14.73 — quick reveal, then hold the full set (readable labels, no per-beat text changes after the set lands)
- Credit line (must appear in share copy or video credits if any): "Music: Sascha Ende, ende.app (CC BY 4.0)"
- Audio-reactive treatment: subtle — music RMS may breathe the hero underline glow and card presence; no waveform or equalizer visuals, no strobing
- Audio-coupled moments:
  - Simulated typing — 3–4 very-low key ticks during the prompt typing
  - Stream start — one soft interface tick at 8.74s
  - Card sequence — at most one whisper-quiet tick per card, only if motion is card-like and clear (may be zero; restraint preferred)
  - Logo landing — one drop/ring at 17.47s over the music fade-out
- SFX selection guidance: polished tone — whisper-level interface sounds for interaction; a single soft drop/ring for the final payoff. Nothing louder than the music bed.
- SFX analysis guidance: `assets/sfx/sfx-analysis.md` — use lower high-frequency-risk sounds for repeated or polished moments; SFX library lives at `assets/sfx/interface/` (clicks, drops, glides, etc.)
- Exact SFX choice: Hyperframes should choose filenames, timestamps, density, and volume based on the implemented animation. Posture: 2–3 SFX cues total, restrained.
- Audio files: music is already copied to `composition/assets/music/`; copy any selected SFX into `composition/assets/sfx/` (or same assets tree) with relative paths only

## Hyperframes Instructions
Load the composition-building Hyperframes skills — `hyperframes` (composition contract + `data-*` timing, `references/format.md`; motion, eases and seek-safe keyframes in `references/motion.md`; look in `references/look.md`), `hyperframes-registry` (ready-made effects, transitions, titles), `media-use` (music, SFX, audio-reactive data), and `hyperframes-cli` (lint/check/render). /brag is its own workflow: skip the `hyperframes` storyline step: don't read `references/types/*` or `references/story.md`, don't propose storylines, and don't write a `SPEC.md`. The brag plan and composition brief replace them, including the LOOK line `references/look.md` asks for. Also skip its `usage`, `history`, `feedback` and REVIEW.md steps; `check` is brag's gate. Do not route into its generic launch-video workflow. Prefer native Hyperframes conventions over anything in `/brag`.

Requirements:
- Show at least one real UI, copy, or visual element from the source project (the workbench recreation and the four MCP bridge cards with verbatim ports satisfy this).
- Keep all text readable in the final render (short labels hold ~0.8s settled; no flashing).
- Keep the video at 20 seconds.
- Include the planned music/SFX layer: vol-12 bed at ~0.35 with 0.5s fade-in and 1.5s fade-out, plus 2–3 restrained SFX cues.
- Treat `/brag` audio notes as guidance, not a fixed cue sheet. Choose SFX after the visual animation exists.
- Treat music cue metadata as optional timing hints. Hyperframes decides exact animation timing and should ignore cues that hurt readability, scene pacing, or the product story.
- Major reveals may move toward nearby strong cues within about 0.15s. Smaller entrances may align to nearby beat points within about 0.10s. Use only 1–3 strong cue locks in this 20s video (the plan uses exactly 3: 8.74 / 13.11 / 17.47).
- Use SFX to support motion and interaction: key ticks for typing, one soft tick for stream start, at most one whisper tick per card, one ring for the logo landing; restraint when the edit is already busy.
- Honor planned music treatment: fade-in/out, and let the final ring ring over the music fade-out.
- When music is present and the treatment is not `none`, consider Hyperframes audio-reactive workflow (media-use): extract audio data and use RMS/frequency bands for subtle motion on the underline glow and card presence. Avoid waveform/equalizer visuals, musical-note graphics, generic particle systems, strobing, or heavy pulsing. If extraction is unavailable, note it and skip — do not block the render.
- Use local assets for audio and any required runtime/media dependencies when possible (relative paths only).
- Run `npx hyperframes check` before render — it is brag's single gate (must pass with zero errors; verify the WCAG contrast audit actually covers the expected text, not a 0/0 result).
- Keep creation and rendering local. Remote or publishing workflows require a separate explicit user request.
