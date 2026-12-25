@echo off
rem Starts the combined copy of Fontra. It uses only files in this folder.
rem Fonts are read from the try-fonts folder next to this file.
rem To open another folder of fonts, drop that folder onto this file.
title Fontra Next
cd /d "%~dp0"
set "PATH=%~dp0venv\Scripts;%PATH%"
set "PYTHONPATH="
set "FONTS=%~dp0try-fonts"
if not "%~1"=="" set "FONTS=%~1"
"%~dp0venv\Scripts\python.exe" -m fontra --http-port 8030 --launch filesystem "%FONTS%"
echo.
echo Fontra has stopped.
pause
