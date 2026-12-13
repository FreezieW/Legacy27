@echo off
setlocal
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0hosting\windows\Install.ps1"
if errorlevel 1 (echo Installation nicht vollstaendig. Siehe Meldung und lokale Logs.& pause)
