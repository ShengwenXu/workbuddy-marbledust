---
name: workbuddy-marbledust
description: Install, switch, customize, verify, or restore WorkBuddy MarbleDust, a WebGL Monochrome Classical Particle Skin for Tencent WorkBuddy desktop client on macOS and Windows via non-invasive loopback CDP injection. Use whenever the user asks to skin, theme, beautify, switch background sculptures, toggle dark/light marble dust mode, or restore official appearance of WorkBuddy.
---

# WorkBuddy MarbleDust Skill

## Purpose

Apply **WorkBuddy MarbleDust**, a dark-first WebGL monochrome classical marble particle background and ultra-sheer archival glass UI, to Tencent WorkBuddy desktop clients on macOS and Windows without modifying official binaries or code signatures.

## Workflow

1. **Locate repository**: Use the local `workbuddy-marbledust` directory (or clone `https://github.com/ShengwenXu/workbuddy-marbledust.git` to `~/.workbuddy-marbledust`).
2. **Run preflight check**:
   - macOS: `source ./scripts/mac/common.sh && "$(find_node)" ./cli.mjs doctor --json`
   - Windows: `. .\scripts\win\common.ps1; & (Find-WbmdNode) .\cli.mjs doctor --json`
3. **Install / Activate**:
   - If running **outside WorkBuddy**: run `./scripts/mac/start.sh --json` (macOS) or `powershell -ExecutionPolicy Bypass -File .\scripts\win\start.ps1 --json` (Windows).
   - If running **inside WorkBuddy**: append `--detached` so WorkBuddy cleanly restarts ~1.8s after your response finishes.
4. **Hot-switch themes or custom images** (no restart needed when active):
   - Preset: `switch --id <gallery-monochrome|gallery-quiet|statue-thinker|statue-david|statue-spear-deity|statue-veiled-marble>`
   - Custom image: `switch --image <path> --name "<label>"`
5. **Restore official UI**:
   - Run `restore --json` (or `restore --detached --json` if inside WorkBuddy).

For complete edge-case handling and safety rules, read `AGENT_INSTALL.md`.
