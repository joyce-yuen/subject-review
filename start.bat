@echo off
setlocal
where node >nul 2>nul
if errorlevel 1 (
  echo Please install Node.js 20 from https://nodejs.org
  pause
  exit /b 1
)
for /f "tokens=1 delims=." %%v in ('node -p "process.versions.node"') do set NODE_MAJOR=%%v
if not "%NODE_MAJOR%"=="20" (
  echo This app is meant for Node.js 20. You are on:
  node -v
  echo It may still run, but Node 20 is the supported version.
  echo.
)
if not exist node_modules (
  echo Installing packages...
  call npm install
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
call npm start
pause
