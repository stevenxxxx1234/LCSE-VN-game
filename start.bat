@echo off
setlocal
cd /d "%~dp0"
set "VN_VERSION=20.52.0"
set "VN_PORT=5173"
set "VN_URL=http://localhost:%VN_PORT%/"

echo ========================================
echo  VN Simulator V%VN_VERSION% Launcher
echo ========================================
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Node.js not found. Install Node.js 18+ LTS.
  pause
  exit /b 1
)

node -v
echo.

if not exist "node_modules\vite\package.json" (
  echo [1/3] Installing dependencies...
  call npm install
  if errorlevel 1 (
    echo [ERROR] npm install failed.
    pause
    exit /b 1
  )
) else (
  echo [1/3] Dependencies OK.
)

echo.
echo [2/3] Checking the original save-preserving origin on port %VN_PORT%...
node -e "const net=require('net');const s=net.createServer();s.once('error',()=>process.exit(1));s.listen(%VN_PORT%,()=>s.close(()=>process.exit(0)))"
if errorlevel 1 (
  echo [ERROR] Port %VN_PORT% is already occupied.
  echo To prevent loading a different VN Simulator version, this launcher will NOT open a browser or switch to another port.
  echo Close the terminal window of the currently running VN Simulator, then launch V%VN_VERSION% again.
  echo Existing saves remain on the original browser origin: %VN_URL%
  echo Current port listeners:
  netstat -ano -p tcp | findstr ":%VN_PORT%"
  pause
  exit /b 1
)

echo.
echo [3/3] Starting V%VN_VERSION% on the original save-preserving origin:
echo %VN_URL%
echo The browser will open this exact origin after startup.
echo Keep this window open while playing.
echo.
start "" cmd /c "timeout /t 3 /nobreak >nul && start %VN_URL%"
call npm run dev -- --host --port %VN_PORT% --strictPort
echo.
echo VN Simulator V%VN_VERSION% server stopped.
pause
endlocal
