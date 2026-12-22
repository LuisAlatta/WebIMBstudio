@echo off
setlocal
cd /d "%~dp0"
if not exist "node_modules\.bin\astro.cmd" (
  call npm.cmd ci
  if errorlevel 1 goto error
)
call npm.cmd run dev -- --open
if errorlevel 1 goto error
exit /b 0

:error
echo No se pudo iniciar la web. Verifica que tengas instalado Node.js 24 y npm.
pause
exit /b 1
