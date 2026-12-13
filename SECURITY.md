# Security Policy

## Supported versions

Security fixes land on the `main` branch first and ship in the next Windows `.exe` release.

## Reporting a vulnerability

Please report security issues privately through GitHub's private vulnerability reporting for this repository:

https://github.com/Zcross091/G-AI-Studio/security

Please do not publish proof-of-concept exploits while testing.

## Architecture & Key Handling

- G AI Studio runs locally on Windows with zero developer backend servers.
- Personal Gemini API keys are stored natively in Windows Credential Manager via the Rust core and are sent strictly over HTTPS to `generativelanguage.googleapis.com`.
- Prompt history and session system instructions remain local on disk inside Windows AppData.
