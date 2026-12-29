@echo off
cd /d "%~dp0"
echo Starting Chumps Frame and the Chumps Motion engine...
echo To start the local Qwen model too: start-chumps.bat --qwen
call npm run local -- %*
if errorlevel 1 pause
