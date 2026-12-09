@echo off
setlocal
title FineTune - site preview (as published)
cd /d "%~dp0"
echo.
echo   FineTune  /  the site exactly as it goes online
echo   ------------------------------------------------
echo   Home (EN), /pt/, /about/, /work/^<job^>/, sitemap.xml, robots.txt, llms.txt
echo   Everything is generated from public\v4\content.json (Portfolio Update).
echo.
where node >nul 2>nul
if errorlevel 1 (
  echo   Node.js was not found. Install the LTS version from https://nodejs.org and run again.
  pause
  exit /b 1
)
if not exist "node_modules\vite" call npm install --no-audit --no-fund
set "BASE_PATH=/"
call npm run build
if errorlevel 1 ( echo. & echo   The build failed - send the messages above to Claude. & pause & exit /b 1 )
echo.
echo   Opening http://localhost:4173/  (close this window to stop)
echo.
call npx vite preview --open /
pause
