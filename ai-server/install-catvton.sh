#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
PYTHON_BIN="${PYTHON_BIN:-python3.9}"
command -v "$PYTHON_BIN" >/dev/null || { echo "Python 3.9 topilmadi. Python 3.9 o‘rnating yoki PYTHON_BIN ni belgilang."; exit 1; }
"$PYTHON_BIN" -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip wheel
pip install -r requirements-api.txt -r requirements-dev.txt
if [ ! -d vendor/CatVTON/.git ]; then
  git clone --depth 1 https://github.com/Zheng-Chong/CatVTON.git vendor/CatVTON
fi
pip install -r vendor/CatVTON/requirements.txt
[ -f .env ] || cp .env.example .env
python - <<'PY'
from pathlib import Path
p=Path('.env')
s=p.read_text()
s=s.replace('AI_MODE=mock','AI_MODE=catvton')
p.write_text(s)
print('Tayyor. .env tekshiring va: source .venv/bin/activate && python start.py')
PY
