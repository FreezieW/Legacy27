@echo off
setlocal
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0hosting\windows\Manage.ps1" -Action diagnostics
if errorlevel 1 (echo Vorgang nicht erfolgreich.)
pause
