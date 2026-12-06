#!/bin/bash
# Show WorkBuddy MarbleDust runtime status (macOS)
set -euo pipefail
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/common.sh"
run_wbmd_cli status "$@"
