@echo off
title Booty Buddy
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Download the LTS version from https://nodejs.org and run this again.
  start "" https://nodejs.org
  pause
  exit /b 1
)
echo Close this window to stop the Booty Buddy.
node server.js --open
pause
