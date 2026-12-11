@echo off
title DeutschApp - Servidor Local
echo Iniciando DeutschApp en http://localhost:3000/ ...
start "" "http://localhost:3000/"
powershell.exe -ExecutionPolicy Bypass -File "%~dp0server.ps1"
pause
