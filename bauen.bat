@echo off
@rem Soundfactory v0.1.2.0 · Build 5 · 2026-12-06
rem Doppelklick: baut die Installationsdatei nach dist\
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0bauen.ps1"
pause
