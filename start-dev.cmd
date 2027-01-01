@echo off
cd /d "%~dp0"
if exist "%ProgramFiles%\nodejs\npm.cmd" set "PATH=%ProgramFiles%\nodejs;%PATH%"
call npm.cmd run dev -- --open
if errorlevel 1 pause
