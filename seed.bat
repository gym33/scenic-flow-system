@echo off
chcp 65001 >nul
echo [1] Seed if empty (idempotent)
echo [2] Drop and reseed
set /p c=Select [1/2]:
if "%c%"=="2" (
  powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\seed.ps1" -Reset
) else (
  powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\seed.ps1"
)
pause
