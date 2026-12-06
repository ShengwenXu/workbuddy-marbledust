#!/bin/bash
# Launch or restart WorkBuddy with MarbleDust skin injected (macOS)
set -euo pipefail
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/common.sh"
run_wbmd_cli start "$@"
