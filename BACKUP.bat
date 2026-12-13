@echo off
setlocal
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0hosting\windows\Manage.ps1" -Action backup
if errorlevel 1 (echo Vorgang nicht erfolgreich.)
pause
