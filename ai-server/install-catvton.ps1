$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
py -3.9 -m venv .venv
& .\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip wheel
pip install -r requirements-api.txt -r requirements-dev.txt
if (-not (Test-Path "vendor\CatVTON\.git")) {
  git clone --depth 1 https://github.com/Zheng-Chong/CatVTON.git vendor\CatVTON
}
pip install -r vendor\CatVTON\requirements.txt
if (-not (Test-Path ".env")) { Copy-Item .env.example .env }
(Get-Content .env) -replace 'AI_MODE=mock','AI_MODE=catvton' | Set-Content .env
Write-Host "Tayyor. .env ni tekshiring, keyin: python start.py"
