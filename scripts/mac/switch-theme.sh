#!/bin/bash
# Switch preset theme or import custom image as WebGL particle background (macOS)
set -euo pipefail
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/common.sh"
if [ "${1:-}" = "--list" ]; then
  run_wbmd_cli list
else
  run_wbmd_cli switch "$@"
fi
