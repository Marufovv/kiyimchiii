@echo off
setlocal EnableExtensions
cd /d "%~dp0"

echo ========================================
echo       KIYIMCHI - Windows starter
echo ========================================

where node >nul 2>&1 || (
  echo XATO: Node.js topilmadi. Node.js LTS o'rnating.
  pause
  exit /b 1
)
where npm >nul 2>&1 || (
  echo XATO: npm topilmadi. Node.js LTS ni qayta o'rnating.
  pause
  exit /b 1
)

call npm config set registry https://registry.npmjs.org/ >nul
call npm config delete proxy >nul 2>&1
call npm config delete https-proxy >nul 2>&1

if exist package-lock.json (
  findstr /C:"packages.applied-caas" package-lock.json >nul 2>&1 && del /q package-lock.json
)

if not exist .env copy .env.example .env >nul
if not exist node_modules (
  echo [1/3] Node paketlari yuklanmoqda...
  call npm install --registry=https://registry.npmjs.org/
  if errorlevel 1 (
    echo.
    echo XATO: npm paketlari yuklanmadi.
    echo Avval faqat saytni ishga tushirish uchun start-web.bat ni bosing.
    pause
    exit /b 1
  )
)

set "PY_CMD="
py -3.11 --version >nul 2>&1 && set "PY_CMD=py -3.11"
if not defined PY_CMD py -3.10 --version >nul 2>&1 && set "PY_CMD=py -3.10"
if not defined PY_CMD py -3.9 --version >nul 2>&1 && set "PY_CMD=py -3.9"
if not defined PY_CMD python --version >nul 2>&1 && set "PY_CMD=python"

if not defined PY_CMD (
  echo [2/3] Python topilmadi yoki buzilgan. AI server o'tkazib yuborildi.
  echo Sayt demo rejimida ishga tushadi.
  goto START_WEB
)

cd ai-server
if exist .venv\Scripts\python.exe goto VENV_OK

echo [2/3] Python virtual muhit yaratilmoqda: %PY_CMD%
%PY_CMD% -m venv .venv
if errorlevel 1 (
  echo Python virtual muhit yaratilmadi. AI server o'tkazib yuborildi.
  cd ..
  goto START_WEB
)

:VENV_OK
call .venv\Scripts\activate.bat
python -m pip install --upgrade pip
python -m pip install -r requirements-api.txt -r requirements-dev.txt
if errorlevel 1 (
  echo AI server paketlari o'rnatilmadi. Sayt demo rejimida ochiladi.
  cd ..
  goto START_WEB
)
if not exist .env copy .env.example .env >nul
start "Kiyimchi AI Server" cmd /k "cd /d %~dp0ai-server && call .venv\Scripts\activate.bat && python start.py"
cd ..

:START_WEB
echo [3/3] Sayt ishga tushmoqda: http://localhost:3000
call npm start
