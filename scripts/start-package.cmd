@echo off
setlocal
cd /d "%~dp0"
if not exist "%~dp0page\runtime\node.exe" (
  echo Missing page\runtime\node.exe. Please fully extract the ZIP before starting.
  pause
  exit /b 1
)
if not exist "%~dp0page\server\local-server.mjs" (
  echo Missing server files. Please fully extract the ZIP before starting.
  pause
  exit /b 1
)
if not exist "%~dp0page\dist\index.html" (
  echo Missing page files. Please fully extract the ZIP before starting.
  pause
  exit /b 1
)
if not defined INVENTORY_PORT set "INVENTORY_PORT=4171"
set "INVENTORY_DATA_DIR=%~dp0data"
echo Inventory test server
echo An available port will be selected if the default port is already in use.
echo Your default browser will open automatically when the server is ready.
echo Keep this window open. Press Ctrl+C to stop.
echo.
set "INVENTORY_BROWSER_FLAG=--open-browser"
if /i "%~1"=="--no-browser" set "INVENTORY_BROWSER_FLAG="
"%~dp0page\runtime\node.exe" "%~dp0page\server\local-server.mjs" --serve-dist %INVENTORY_BROWSER_FLAG%
set "INVENTORY_EXIT_CODE=%errorlevel%"
if not "%INVENTORY_EXIT_CODE%"=="0" (
  echo.
  echo Startup failed. Please read the error above.
  pause
)
exit /b %INVENTORY_EXIT_CODE%
