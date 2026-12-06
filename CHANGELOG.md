# Changelog

All notable changes to **WorkBuddy MarbleDust** are documented in this file.

## [1.0.0] - 2026-12-06

### Added
- Real-time WebGL monochrome classical particle sculpture engine (`assets/particle-engine.js`) with Sobel-edge importance sampling, stateless vertex-shader gas-stirring pointer wake, smooth 6-statue fluid morphing, Canvas 2D fallback, and full `destroy()` lifecycle cleanup.
- Dark-first Smoked Obsidian (`#050608`) and Alabaster Archival Light (`#f4f4f6`) monochrome glass UI stylesheet (`assets/skin.css`), covering WorkBuddy 5.2+ and 5.12+ Home, Conversation, Assistant, Scheduled Tasks, Library, and Discover pages.
- Minimal 28px floating sculpture & appearance controller pill (`‹ 03/06 沉思者 › | ☀ ⏸`) with 1-click Dark/Light switching, auto-morph pause/play, and `[` / `]` keyboard shortcuts.
- Zero-dependency cross-platform CLI (`cli.mjs`) and loopback CDP watcher daemon (`scripts/injector.mjs`) for macOS and Windows, with automatic fallback to WorkBuddy's bundled Node 22 runtime.
- Persistent non-invasive launcher generator (`node cli.mjs install-launcher` / `remove-launcher`) creating `~/Applications/WorkBuddy MarbleDust.app` on macOS and `Desktop\WorkBuddy MarbleDust.lnk` on Windows.
- AI Agent one-click install playbook (`AGENT_INSTALL.md`, `AGENTS.md`, `SKILL.md`) with `--json` output and `--detached` self-restart safety mode for agents running inside WorkBuddy itself.
- 6 built-in theme presets (`gallery-monochrome`, `gallery-quiet`, `statue-thinker`, `statue-david`, `statue-spear-deity`, `statue-veiled-marble`) plus custom image-to-particle import.
- Anonymized macOS Lake Tahoe dark and light showcase previews in `docs/images/`.
