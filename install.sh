#!/bin/bash
# WorkBuddy MarbleDust: macOS One-Click Installer
# Local usage:  ./install.sh [--id <theme>] [--detached] [--skip-verify]
# Remote usage: WBMD_REPO_URL="https://github.com/<owner>/workbuddy-marbledust.git" bash install.sh
set -euo pipefail

SCRIPT_DIR=""
if [ -n "${BASH_SOURCE[0]:-}" ] && [ -f "${BASH_SOURCE[0]}" ]; then
  SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
fi

INSTALL_DIR="${WBMD_INSTALL_DIR:-$HOME/.workbuddy-marbledust}"
REPO_URL="${WBMD_REPO_URL:-}"

if [ -n "$SCRIPT_DIR" ] && [ -f "$SCRIPT_DIR/cli.mjs" ]; then
  TARGET_DIR="$SCRIPT_DIR"
else
  if [ -z "$REPO_URL" ]; then
    echo "[workbuddy-marbledust][error] Run install.sh inside the cloned repo, or set WBMD_REPO_URL." >&2
    exit 1
  fi
  if [ -d "$INSTALL_DIR/.git" ]; then
    echo "[workbuddy-marbledust] Updating existing installation at $INSTALL_DIR..."
    git -C "$INSTALL_DIR" pull --ff-only
  else
    echo "[workbuddy-marbledust] Cloning repository to $INSTALL_DIR..."
    git clone --depth 1 "$REPO_URL" "$INSTALL_DIR"
  fi
  TARGET_DIR="$INSTALL_DIR"
fi

chmod +x "$TARGET_DIR/install.sh" "$TARGET_DIR/cli.mjs" "$TARGET_DIR/scripts/injector.mjs" "$TARGET_DIR/scripts/mac/"*.sh 2>/dev/null || true

exec "$TARGET_DIR/scripts/mac/start.sh" "$@"
