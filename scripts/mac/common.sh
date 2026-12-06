#!/bin/bash
# WorkBuddy MarbleDust: macOS shared Node.js (>= 20) discovery helper
set -euo pipefail

WBMD_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"

find_node() {
  local candidates=(
    "${WBMD_NODE:-${WBPS_NODE:-}}"
    "$(command -v node 2>/dev/null || true)"
    "/opt/homebrew/bin/node"
    "/usr/local/bin/node"
  )

  local nvm_best
  nvm_best="$(ls -d "$HOME"/.nvm/versions/node/v*/bin/node 2>/dev/null | sort -V | tail -1 || true)"
  [ -n "$nvm_best" ] && candidates+=("$nvm_best")

  # Fallback: WorkBuddy bundles its own Node 22 binary under ~/.workbuddy/binaries/node/
  local wb_node
  wb_node="$(ls -d "$HOME"/.workbuddy/binaries/node/versions/*/bin/node 2>/dev/null | sort -V | tail -1 || true)"
  [ -n "$wb_node" ] && candidates+=("$wb_node")

  local c ver
  for c in "${candidates[@]}"; do
    [ -n "$c" ] && [ -x "$c" ] || continue
    ver="$("$c" -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)"
    if [ "$ver" -ge 20 ] 2>/dev/null; then
      printf '%s' "$c"
      return 0
    fi
  done
  return 1
}

run_wbmd_cli() {
  local node_bin
  node_bin="$(find_node)" || {
    echo "[workbuddy-marbledust][error] Node.js >= 20 not found. Install Node.js 20+ or set WBMD_NODE." >&2
    exit 1
  }
  exec "$node_bin" "$WBMD_ROOT/cli.mjs" "$@"
}
