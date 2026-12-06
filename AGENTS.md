# AGENTS.md

This repository provides **WorkBuddy MarbleDust** (`workbuddy-marbledust`), a zero-dependency, non-invasive WebGL monochrome classical particle skin injector for Tencent WorkBuddy desktop clients on macOS and Windows.

## Quick Reference for AI Agents

- Full installation and operation playbook: read `AGENT_INSTALL.md`.
- Unified cross-platform CLI: `cli.mjs` (Node.js >= 20, zero npm dependencies).
- Platform wrappers (auto-discover system Node >= 20 or WorkBuddy's bundled Node 22):
  - macOS: `scripts/mac/start.sh`, `scripts/mac/switch-theme.sh`, `scripts/mac/status.sh`, `scripts/mac/restore.sh`
  - Windows: `scripts/win/start.ps1`, `scripts/win/switch-theme.ps1`, `scripts/win/status.ps1`, `scripts/win/restore.ps1`
- Machine-readable output: pass `--json` to any `cli.mjs` subcommand (`doctor`, `start`, `switch`, `list`, `status`, `verify`, `restore`).
- Self-restart safety: if executing from inside WorkBuddy itself, always pass `--detached` to `start` or `restore`.

## Constraints

- Do not patch `app.asar`, `WorkBuddy.app`, or `WorkBuddy.exe`.
- Keep CDP bound strictly to `127.0.0.1`.
- Keep zero external npm dependencies in `cli.mjs` and `scripts/injector.mjs`.
