@echo off
cd /d "%~dp0"
echo Starting Sports Clubs site...
echo If the site does not open automatically, use http://localhost:3000
echo Keep this window open while using the site.
echo.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start-local.ps1" -OpenBrowser
set "START_EXIT_CODE=%ERRORLEVEL%"
echo.
if not "%START_EXIT_CODE%"=="0" (
  echo Startup failed with code %START_EXIT_CODE%. Please take a photo of the error above.
) else (
  echo The launcher has finished. If the site was already running, it stays available.
)
echo Press any key to close this window.
pause >nul
