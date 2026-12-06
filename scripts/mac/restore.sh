#!/bin/bash
# Restore official WorkBuddy appearance and disable CDP (macOS)
set -euo pipefail
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/common.sh"
run_wbmd_cli restore "$@"
