@echo off
rem Double-click to put this project on GitHub and, if you want, online.
cd /d "%~dp0"
where git >nul 2>nul || (echo Install Git first: https://git-scm.com/download/win & pause & exit /b 1)
where node >nul 2>nul || (echo Install Node.js first: https://nodejs.org & pause & exit /b 1)
node scripts\publish.mjs
pause
