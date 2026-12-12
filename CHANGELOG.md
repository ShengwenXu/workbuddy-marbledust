# Changelog

All notable changes to **WorkBuddy MarbleDust** are documented in this file.

## [1.3.0] - 2026-12-12

### Added
- Zero-prerequisite one-line remote installers for both macOS (`curl ... | bash`) and Windows (`irm ... | iex`) with automatic GitHub archive fallback when `git` is not installed.
- Dedicated typography and reading palette showcase section in `README.md` with dual-mode specification diagram (`docs/images/typography-guide.png`).

### Fixed
- Windows hot theme publishing (`cli.mjs`): update `liveThemeDir` files in-place via atomic `theme.json` rename on `win32` to avoid `EPERM`/`EBUSY` while `fs.watch()` holds the directory handle.
- Windows Desktop launcher (`cli.mjs`): resolve the true Desktop folder via `[Environment]::GetFolderPath('Desktop')` for OneDrive-redirected desktops and escape quotes safely.
- Windows discovery & verification (`scripts/lib/platform.mjs`, `scripts/injector.mjs`): added `%LOCALAPPDATA%\Tencent\WorkBuddy`, Registry `InstallLocation` fallback, custom executable name matching in port ownership checks, and case-insensitive `win32` path boundary validation.
- Windows `.cmd` wrappers (`scripts/win/start.cmd`, `restore.cmd`): added UTF-8 codepage (`chcp 65001`) and pause-on-error so double-clicked console errors remain readable.
- Windows `install.ps1`: avoid terminating interactive PowerShell windows when executed via `irm ... | iex`.

## [1.2.1] - 2026-12-07

### Changed
- Refined conversation prose and code syntax palette in `assets/skin.css` from bright multi-hue pills to a restrained editorial monochrome hierarchy (weight & luminance contrast for headings/bold/italic, neutral frosted inline-code chips, muted slate-blue links) paired with a desaturated archival mineral syntax palette (terracotta, steel/Prussian blue, sage/moss green, warm ochre) for both Dark and Light modes.
- Re-rendered `docs/demo/workbuddy-marbledust-demo.mp4` at true deterministic `90.00 fps` (`1600×1000`, 1,080 unique WebGL frames, H.264) and updated `docs/images/preview-chat-dark.png` and `docs/images/preview-chat-light.png`.

## [1.2.0] - 2026-12-07

### Added
- Auto-collapsing floating controller pill (`assets/particle-engine.js`, `assets/skin.css`): folds into a 28×28px corner frosted orb after 3 seconds of inactivity and smoothly expands on hover, focus, click, or `[` / `]` keyboard shortcuts.
- 1600×1000 30fps H.264 promotional demo video (`docs/demo/workbuddy-marbledust-demo.mp4`) showcasing live WebGL mouse-stirring wakes, click ripples, sculpture fluid morphing, auto-collapsing pill, conversation typography, and Dark/Light transitions over macOS Lake Tahoe wallpapers.
- Direct repository clone URLs populated across `README.md`, `AGENT_INSTALL.md`, and `SKILL.md`.

## [1.1.0] - 2026-12-07

### Added
- Dual-mode editorial conversation typography, semantic highlights, and syntax-highlighted code palettes in `assets/skin.css` (supporting both WorkBuddy 5.12 `.cr-markdown` / `.cr-code-like-box` / Prism `.token.*` and WorkBuddy 5.2+ `.cb-markdown` / Highlight.js `.hljs-*`).
- Distinct high-contrast color hierarchies for Smoked Obsidian Dark and Alabaster Archival Light modes: accented H2 bars, bold emphasis chips, italic tints, mark highlights, emerald inline-code pills, azure clickable file-path chips, frosted amber blockquotes, reasoning drawers, zebra-striped frosted tables, and curated syntax palettes.
- Dark and light conversation preview screenshots (`docs/images/preview-chat-dark.png`, `docs/images/preview-chat-light.png`).

### Fixed
- Synced WorkBuddy 5.12 `.agent-ui-theme` and `.cr-theme[data-cr-theme]` theme containers in `assets/renderer-inject.js` alongside explicit sidebar/topbar contrast rules so toggling between Dark and Light modes flips all native conversation controls, icons, and sidebar titles cleanly.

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
