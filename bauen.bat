@echo off
@rem Soundfactory v0.1.6.0 · Build 10 · 2026-12-06
rem Doppelklick: baut die Installationsdatei nach dist\
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0bauen.ps1"
pause
