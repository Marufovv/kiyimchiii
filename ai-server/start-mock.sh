#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
python3 -m venv .venv
source .venv/bin/activate
pip install -q -r requirements-api.txt -r requirements-dev.txt
[ -f .env ] || cp .env.example .env
python start.py
