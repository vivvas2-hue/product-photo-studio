@echo off
REM 개발 모드로 실행합니다. 파일을 저장하면 브라우저가 자동으로 새로고침됩니다.
REM 끄려면 이 창에서 Ctrl+C 를 누르세요.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start-dev.ps1"
echo.
pause
