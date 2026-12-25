@echo off
setlocal EnableExtensions
cd /d "%~dp0"

set "DSH_NODE_DIR=%USERPROFILE%\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin"
set "DSH_PNPM=%USERPROFILE%\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\pnpm\bin\pnpm.mjs"

if exist "%DSH_NODE_DIR%\node.exe" set "PATH=%DSH_NODE_DIR%;%PATH%"

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo Node.js was not found. Install Node.js 24 and pnpm 11 first.
  echo https://nodejs.org/
  echo.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo Installing dependencies. This only happens the first time...
  if exist "%DSH_PNPM%" (
    node "%DSH_PNPM%" install
  ) else (
    call pnpm install
  )
  if errorlevel 1 (
    echo Dependency installation failed.
    pause
    exit /b 1
  )
)

echo.
echo   Local preview: http://localhost:4321
echo   Keep this window open while previewing. Press Ctrl+C to stop.
echo.

if "%~1"=="" (
  if exist "%DSH_PNPM%" (
    node "%DSH_PNPM%" dev --open
  ) else (
    call pnpm dev --open
  )
) else (
  if exist "%DSH_PNPM%" (
    node "%DSH_PNPM%" dev %*
  ) else (
    call pnpm dev %*
  )
)

endlocal
