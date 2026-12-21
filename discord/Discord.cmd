@echo off
set "VKP_DIR=%~dp0"
set "VKP_ID=%~1"
if not defined VKP_ID set /p "VKP_ID=Chrome extension ID (Enter = auto, remove = uninstall): "
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -Command "& (Join-Path $env:VKP_DIR 'Discord.ps1') $env:VKP_ID"
if errorlevel 1 echo Installation failed. See Rifflune - Discord - Setup guide. Check file properties and PowerShell policy.
pause
