@echo off
cd /d "%~dp0"
node tools\build.js && node tools\capture.js && node tools\shoot-deck.js
pause
