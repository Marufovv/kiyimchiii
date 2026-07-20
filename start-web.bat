@echo off
setlocal
cd /d "%~dp0"

echo [Kiyimchi] Node.js tekshirilmoqda...
where node >nul 2>&1 || (
  echo XATO: Node.js topilmadi. Node.js LTS o'rnating va terminalni qayta oching.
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
  echo [Kiyimchi] Node paketlari yuklanmoqda...
  call npm install --registry=https://registry.npmjs.org/
  if errorlevel 1 (
    echo.
    echo XATO: npm paketlari yuklanmadi. Internet, VPN yoki antivirusni tekshiring.
    pause
    exit /b 1
  )
)

echo [Kiyimchi] Sayt ishga tushmoqda: http://localhost:3000
call npm start
