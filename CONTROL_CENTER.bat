@echo off
setlocal
start "LEGACY 27 Server Control Center" powershell.exe -NoProfile -STA -ExecutionPolicy Bypass -File "%~dp0hosting\windows\ControlCenter.ps1"
