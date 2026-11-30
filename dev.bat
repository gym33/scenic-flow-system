@echo off
chcp 65001 >nul
title Scenic Flow - Dev
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\dev.ps1"
pause
