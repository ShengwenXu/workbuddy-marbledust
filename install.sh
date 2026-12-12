#!/bin/bash
# WorkBuddy MarbleDust: macOS One-Click Installer
# Local usage:  ./install.sh [--id <theme>] [--detached] [--skip-verify]
# Remote usage: curl -fsSL https://raw.githubusercontent.com/ShengwenXu/workbuddy-marbledust/main/install.sh | bash
set -euo pipefail

SCRIPT_DIR=""
if [ -n "${BASH_SOURCE[0]:-}" ] && [ -f "${BASH_SOURCE[0]}" ]; then
  SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
fi

DEFAULT_REPO_URL="https://github.com/ShengwenXu/workbuddy-marbledust.git"
DEFAULT_TARBALL_URL="https://github.com/ShengwenXu/workbuddy-marbledust/archive/refs/heads/main.tar.gz"
INSTALL_DIR="${WBMD_INSTALL_DIR:-$HOME/.workbuddy-marbledust}"
REPO_URL="${WBMD_REPO_URL:-$DEFAULT_REPO_URL}"

if [ -n "$SCRIPT_DIR" ] && [ -f "$SCRIPT_DIR/cli.mjs" ]; then
  TARGET_DIR="$SCRIPT_DIR"
else
  if command -v git >/dev/null 2>&1 && git --version >/dev/null 2>&1; then
    if [ -d "$INSTALL_DIR/.git" ]; then
      echo "[workbuddy-marbledust] Updating existing installation at $INSTALL_DIR..."
      git -C "$INSTALL_DIR" pull --ff-only || true
    else
      echo "[workbuddy-marbledust] Cloning repository to $INSTALL_DIR..."
      rm -rf "$INSTALL_DIR"
      git clone --depth 1 "$REPO_URL" "$INSTALL_DIR"
    fi
  else
    # Fallback when git / Xcode CLT is not installed: download GitHub tarball directly
    echo "[workbuddy-marbledust] Downloading release archive to $INSTALL_DIR..."
    TMP_DIR="$(mktemp -d)"
    trap 'rm -rf "$TMP_DIR"' EXIT
    curl -fsSL "$DEFAULT_TARBALL_URL" -o "$TMP_DIR/repo.tar.gz"
    tar -xzf "$TMP_DIR/repo.tar.gz" -C "$TMP_DIR"
    EXTRACTED="$(find "$TMP_DIR" -mindepth 1 -maxdepth 1 -type d | head -1)"
    if [ -z "$EXTRACTED" ] || [ ! -f "$EXTRACTED/cli.mjs" ]; then
      echo "[workbuddy-marbledust][error] Failed to extract archive." >&2
      exit 1
    fi
    rm -rf "$INSTALL_DIR"
    mv "$EXTRACTED" "$INSTALL_DIR"
  fi
  TARGET_DIR="$INSTALL_DIR"
fi

chmod +x "$TARGET_DIR/install.sh" "$TARGET_DIR/cli.mjs" "$TARGET_DIR/scripts/injector.mjs" "$TARGET_DIR/scripts/mac/"*.sh 2>/dev/null || true

exec "$TARGET_DIR/scripts/mac/start.sh" "$@"
