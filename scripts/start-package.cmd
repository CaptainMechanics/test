@echo off
setlocal
cd /d "%~dp0"
if not exist "%~dp0runtime\node.exe" (
  echo Missing runtime\node.exe. Please fully extract the ZIP before starting.
  pause
  exit /b 1
)
if not exist "%~dp0server\local-server.mjs" (
  echo Missing server files. Please fully extract the ZIP before starting.
  pause
  exit /b 1
)
if not exist "%~dp0dist\index.html" (
  echo Missing page files. Please fully extract the ZIP before starting.
  pause
  exit /b 1
)
if not defined INVENTORY_PORT set "INVENTORY_PORT=4171"
if not defined INVENTORY_DATA_DIR set "INVENTORY_DATA_DIR=%~dp0data"
echo Local application server
echo An available port will be selected if the default port is already in use.
echo Your default browser will open automatically when the server is ready.
echo Keep this window open. Press Ctrl+C to stop.
echo.
"%~dp0runtime\node.exe" "%~dp0server\local-server.mjs" --serve-dist --open-browser
set "INVENTORY_EXIT_CODE=%errorlevel%"
if not "%INVENTORY_EXIT_CODE%"=="0" (
  echo.
  echo Startup failed. Please read the error above.
  pause
)
exit /b %INVENTORY_EXIT_CODE%
