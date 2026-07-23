@echo off
REM Double-click to start the server with a visible log window.
REM Korean messages are printed by scripts\start.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start.ps1"
echo.
pause
