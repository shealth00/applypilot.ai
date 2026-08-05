#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
PORT="${1:-8765}"
echo "Serving interview coach at http://localhost:${PORT}"
echo "Open index.html for the local menu."
python3 -m http.server "$PORT"
