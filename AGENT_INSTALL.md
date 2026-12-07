# Agent One-Click Install Guide (`AGENT_INSTALL.md`)

This document is a deterministic execution playbook for AI coding and desktop agents (WorkBuddy, Claude Code, Antigravity, Cursor, Codex, OpenCode) when a user asks to install, switch, customize, or remove **WorkBuddy MarbleDust** (`workbuddy-marbledust`) on macOS or Windows.

## 1. Identify Execution Context First

Before restarting WorkBuddy, determine whether you (the agent) are running **inside WorkBuddy itself** or **outside WorkBuddy** (e.g., terminal, Claude Code, Cursor, Antigravity):

- **External Agent** (recommended): Run synchronous commands (`node cli.mjs start --json`) so you can verify injection immediately and report the verified result.
- **Internal WorkBuddy Agent**: WorkBuddy must quit and relaunch with `--remote-debugging-port=9342` to accept CDP injection. If you run a synchronous restart from inside WorkBuddy, your own host process may terminate before relaunching WorkBuddy. Therefore, **always pass `--detached`** when running inside WorkBuddy!

## 2. Step-by-Step Installation Procedure

### Step 1: Locate or Clone Repository

If the repository is not already on disk, clone it into a stable local path:

- macOS:
  ```bash
  git clone --depth 1 https://github.com/ShengwenXu/workbuddy-marbledust.git "$HOME/.workbuddy-marbledust"
  cd "$HOME/.workbuddy-marbledust"
  ```
- Windows (PowerShell):
  ```powershell
  git clone --depth 1 https://github.com/ShengwenXu/workbuddy-marbledust.git "$env:USERPROFILE\.workbuddy-marbledust"
  Set-Location "$env:USERPROFILE\.workbuddy-marbledust"
  ```

### Step 2: Run Preflight Diagnostics (`doctor`)

Always run `doctor` first to verify Node.js >= 20, WorkBuddy install location, and signature status:

- macOS:
  ```bash
  source ./scripts/mac/common.sh && NODE_BIN="$(find_node)" && "$NODE_BIN" ./cli.mjs doctor --json
  ```
- Windows (PowerShell):
  ```powershell
  . .\scripts\win\common.ps1; $node = Find-WbmdNode; & $node .\cli.mjs doctor --json
  ```

Check the JSON output:
- If `workBuddyFound` is `false`, ask the user for the path to `WorkBuddy.app` (macOS) or `WorkBuddy.exe` (Windows), then pass `WBMD_APP_PATH="<path>"`.
- If `nodeOk` is `false`, prompt the user to install Node.js 20+ (unless WorkBuddy's bundled Node was found via `common.sh` / `common.ps1`).

### Step 3: Start & Inject Skin (Dark Obsidian Default)

#### Case A: External Agent (Claude Code / Cursor / Antigravity / Terminal)

- macOS:
  ```bash
  ./scripts/mac/start.sh --json
  ```
- Windows (PowerShell):
  ```powershell
  powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\win\start.ps1 --json
  ```

Optional theme flag: add `--id gallery-quiet` or `--id statue-thinker` (default is `gallery-monochrome`, dark mode by default).
Confirm the returned JSON contains `"ok": true` and `"status": "active"`.

#### Case B: Agent Running Inside WorkBuddy Itself

- macOS:
  ```bash
  ./scripts/mac/start.sh --detached --json
  ```
- Windows (PowerShell):
  ```powershell
  powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\win\start.ps1 --detached --json
  ```

Inform the user immediately that WorkBuddy will restart automatically in ~2 seconds with WorkBuddy MarbleDust applied, and share the `logFile` path from the JSON output.

## 3. Common Follow-Up Operations

These hot-switch commands do **not** require restarting WorkBuddy once the skin is active:

- List presets:
  - macOS: `./scripts/mac/switch-theme.sh --list`
  - Windows: `powershell -ExecutionPolicy Bypass -File .\scripts\win\switch-theme.ps1 --list`
- Switch to a built-in preset (`gallery-monochrome`, `gallery-quiet`, `statue-thinker`, `statue-david`, `statue-spear-deity`, `statue-veiled-marble`):
  - macOS: `./scripts/mac/switch-theme.sh --id statue-thinker --json`
  - Windows: `powershell -ExecutionPolicy Bypass -File .\scripts\win\switch-theme.ps1 --id statue-thinker --json`
- Import a custom user image as a monochrome WebGL particle background:
  - macOS: `./scripts/mac/switch-theme.sh --image "/path/to/photo.jpg" --name "Custom" --json`
  - Windows: `powershell -ExecutionPolicy Bypass -File .\scripts\win\switch-theme.ps1 --image "C:\path\to\photo.jpg" --name "Custom" --json`
- Check status / verify:
  - Cross-platform: `node cli.mjs status --json` and `node cli.mjs verify --json`
- Install a persistent Dock/Spotlight launcher (macOS) or Desktop shortcut (Windows) so the skin stays active across app restarts:
  - Cross-platform: `node cli.mjs install-launcher --json`
- Restore official WorkBuddy appearance (removes injection, stops daemon, relaunches without CDP):
  - External Agent: `./scripts/mac/restore.sh --json` (macOS) or `.\scripts\win\restore.ps1 --json` (Windows)
  - Inside WorkBuddy: add `--detached`

## 4. Safety Rules for Agents

1. **Never modify files inside `WorkBuddy.app` or `WorkBuddy.exe` install folders.** All skinning happens via loopback CDP (`127.0.0.1`).
2. **Never bind CDP to `0.0.0.0` or non-loopback addresses.** Keep `127.0.0.1` strictly.
3. **Never skip macOS signature checks (`--skip-verify`)** unless the user explicitly approves after seeing a Team ID mismatch warning.
4. Before restarting WorkBuddy, briefly warn the user if they might have an active in-progress task inside WorkBuddy, or confirm they are ready for the quick restart.
