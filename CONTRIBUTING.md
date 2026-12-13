# Contributing

Contributions are welcome. The full guide lives on the Contributing page of
the app (`#/contributing`). The essentials:

## Setup

G AI Studio uses Bun:

```bash
bun install
cp .env.example .env        # then set GEMINI_API_KEY in .env
bun run dev                 # web app + API server on http://localhost:3000
```

Useful scripts:

- `bun run lint` — TypeScript check (`tsc --noEmit`)
- `bun run build` — production web build
- `bun run dev:desktop` — Electron shell against the dev server
- `bun run dist:win` / `dist:mac` / `dist:linux` — desktop installers into `release/`

Never commit API keys, tokens, or `.env` files. `.env.example` is the only env
file that belongs in git.

## Pull requests

- Run `bun run lint` and `bun run build` before opening a pull request.
- Keep changes focused: one pull request, one thing.
- Match the style of the surrounding code, including the existing dark theme.
- Describe what changed and why, and call out any change that affects
  user-facing behavior, data handling, or security.

## Bug reports

Include steps to reproduce, expected vs. actual behavior, your browser or OS,
whether you used the web app or a desktop build, and relevant error messages
with secrets removed. For security vulnerabilities, follow `SECURITY.md`
instead of opening a public issue.

## Conduct

Be respectful and constructive. Critique code and ideas, not people.
Harassment, discrimination, and personal attacks are not welcome in project
spaces.

## License

By contributing, you agree that your contribution is released under the MIT
License that covers this project, unless you state otherwise in your pull
request. See `LICENSE`.
