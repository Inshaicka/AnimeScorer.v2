@echo off
rem ---------------------------------------------------------------
rem  AnimeScorer launcher - double-click this file.
rem  Finds Node.js even when Explorer's PATH is stale, then opens
rem  the menu (tools\menu.mjs). Nothing here changes your system.
rem ---------------------------------------------------------------
setlocal EnableExtensions
cd /d "%~dp0"
title AnimeScorer

rem --- 1. Node already on PATH of this console? ------------------
node -v >nul 2>&1
if not errorlevel 1 goto node_in_path

rem --- 2. Explorer keeps the environment it was started with, ---
rem ---    so a fresh Node install can be invisible here.     ---
rem ---    Look where installers actually put node.exe.       ---
set "NODE_EXE="
set "NODE_DIR="
for /f "tokens=2,*" %%A in ('reg query "HKLM\SOFTWARE\Node.js" /v InstallPath 2^>nul ^| findstr /i "InstallPath"') do set "NODE_DIR=%%B"
call :trydir "%NODE_DIR%"
for /f "tokens=2,*" %%A in ('reg query "HKCU\SOFTWARE\Node.js" /v InstallPath 2^>nul ^| findstr /i "InstallPath"') do set "NODE_DIR=%%B"
call :trydir "%NODE_DIR%"
call :try "%ProgramFiles%\nodejs\node.exe"
call :try "%ProgramFiles(x86)%\nodejs\node.exe"
call :try "%ProgramW6432%\nodejs\node.exe"
call :try "%LOCALAPPDATA%\Programs\nodejs\node.exe"
call :try "%LOCALAPPDATA%\Volta\bin\node.exe"
call :try "%APPDATA%\Volta\bin\node.exe"
call :try "%ProgramData%\chocolatey\bin\node.exe"
call :try "%USERPROFILE%\scoop\apps\nodejs-lts\current\node.exe"
call :try "%USERPROFILE%\scoop\apps\nodejs\current\node.exe"
call :try "C:\nvm4w\nodejs\node.exe"
call :try "%NVM_SYMLINK%\node.exe"
for /d %%D in ("%APPDATA%\fnm\node-versions\v*") do call :try "%%~fD\installation\node.exe"
if defined NODE_EXE goto node_found
goto nonode

:try
if defined NODE_EXE goto :eof
if not exist "%~1" goto :eof
set "NODE_EXE=%~1"
goto :eof

rem Registry InstallPath may or may not end with a backslash.
:trydir
set "ND=%~1"
if exist "%ND%\node.exe" set "NODE_EXE=%ND%\node.exe"
if defined NODE_EXE goto :eof
if exist "%ND%node.exe" set "NODE_EXE=%ND%node.exe"
goto :eof

:node_in_path
set "NODE_EXE=node"
goto run

:node_found
echo.
echo   Node.js found at: %NODE_EXE%
echo   It was not on PATH of this console (Explorer keeps an old PATH),
echo   so the launcher uses the full path. This is normal and safe.
for %%I in ("%NODE_EXE%") do set "PATH=%%~dpI;%PATH%"
goto run

:nonode
echo.
echo   Node.js not found.
echo.
echo   Looked at: PATH, the registry keys HKLM/HKCU\SOFTWARE\Node.js,
echo   Program Files\nodejs, LocalAppData\Programs\nodejs, Volta,
echo   Chocolatey, Scoop, nvm4w and fnm folders.
echo.
echo   Options:
echo     1) Install Node.js LTS from https://nodejs.org and run this file again.
echo     2) Already installed? Paste the full path to node.exe below,
echo        for example C:\Program Files\nodejs\node.exe
echo.
set "NODE_EXE="
set /p "NODE_EXE=  node.exe path: "
if not defined NODE_EXE goto end
if not exist "%NODE_EXE%" goto badnode
for %%I in ("%NODE_EXE%") do set "PATH=%%~dpI;%PATH%"
goto run

:badnode
echo.
echo   File not found: %NODE_EXE%
if /i not "%NODE_EXE:~-4%"==".exe" echo   Tip: the path must point to node.exe itself.
goto end

:run
rem npm.cmd must sit next to node.exe (true for the official installer,
rem fnm, Volta and nvm-windows). If it is missing, say so before the menu
rem tries to install or update anything.
for %%I in ("%NODE_EXE%") do set "NODE_HOME=%%~dpI"
if exist "%NODE_HOME%npm.cmd" goto run_ok
echo.
echo   Warning: npm.cmd not found next to node.exe
echo   (looked in %NODE_HOME%).
echo   Menu items [2] and [3] need npm; [1] and [4]-[5] work anyway.
echo.
:run_ok
rem Launcher works from the project folder and from the Desktop alike.
set "PROJECT=%~dp0"
call :normalize "%PROJECT%"
if exist "%PROJECT%\tools\menu.mjs" goto run_menu
call :find_project
if not defined PROJECT goto nomenu
call :normalize "%PROJECT%"
cd /d "%PROJECT%"
:run_menu
"%NODE_EXE%" "%PROJECT%\tools\menu.mjs"
if errorlevel 1 pause
goto end

rem Look for the project folder in the places people actually keep it.
:find_project
set "PROJECT="
if exist "%USERPROFILE%\Desktop\anime_scorer\tools\menu.mjs" set "PROJECT=%USERPROFILE%\Desktop\anime_scorer"
if defined PROJECT goto :eof
if exist "%USERPROFILE%\Desktop\AnimeScorer\tools\menu.mjs" set "PROJECT=%USERPROFILE%\Desktop\AnimeScorer"
if defined PROJECT goto :eof
if exist "%USERPROFILE%\OneDrive\Desktop\anime_scorer\tools\menu.mjs" set "PROJECT=%USERPROFILE%\OneDrive\Desktop\anime_scorer"
if defined PROJECT goto :eof
if exist "%USERPROFILE%\anime_scorer\tools\menu.mjs" set "PROJECT=%USERPROFILE%\anime_scorer"
if defined PROJECT goto :eof
if exist "C:\anime_scorer\tools\menu.mjs" set "PROJECT=C:\anime_scorer"
if defined PROJECT goto :eof
if exist "%LOCALAPPDATA%\AnimeScorer\project.txt" set /p PROJECT=<"%LOCALAPPDATA%\AnimeScorer\project.txt"
if not defined PROJECT goto :eof
if exist "%PROJECT%\tools\menu.mjs" goto :eof
set "PROJECT="
goto :eof

rem Trim trailing backslashes from a path. %%~fI also expands %USERPROFILE%
rem and resolves ".." so the result can be used with "%PROJECT%\tools\...".
:normalize
set "ND=%~1"
:normalize_loop
if "%ND:~-1%"=="\" set "ND=%ND:~0,-1%"
if "%ND:~-1%"=="\" goto normalize_loop
set "PROJECT=%ND%"
goto :eof

:nomenu
echo.
echo   AnimeScorer.bat is running outside the project folder.
echo.
echo   This file needs the folder with tools\menu.mjs next to it.
echo   If you opened the ZIP without extracting, extract it first
echo   (right-click the ZIP - Extract All) and run the .bat from there.
echo.
echo   From the project itself, menu item [6] creates a working
echo   desktop shortcut automatically.
pause
goto end

:end
endlocal
