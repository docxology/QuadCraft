@echo off
if "%~1"=="" (echo Usage: Firefox_codexLive.bat codexLiveNumber 1>&2& exit /b 2)
if not "%~2"=="" (echo Usage: Firefox_codexLive.bat codexLiveNumber 1>&2& exit /b 2)
start "" "C:\Program Files\Mozilla Firefox\firefox.exe" -new-window "http://localhost:8080/QuadCraft/index.html?codexLive=%~1"
