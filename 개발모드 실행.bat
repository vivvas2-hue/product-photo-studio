@echo off
REM Double-click to start the server in dev mode with live reload.
REM Saving a file automatically refreshes the browser.
REM Korean messages are printed by scripts\start-dev.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start-dev.ps1"
echo.
pause
