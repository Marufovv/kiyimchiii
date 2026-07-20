#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"
[ -f .env ] || cp .env.example .env
[ -d node_modules ] || npm install
cd ai-server
[ -d .venv ] || python3 -m venv .venv
source .venv/bin/activate
pip install -q -r requirements-api.txt -r requirements-dev.txt
[ -f .env ] || cp .env.example .env
python start.py &
AI_PID=$!
trap 'kill "$AI_PID" 2>/dev/null || true' EXIT
cd "$ROOT"
npm start
