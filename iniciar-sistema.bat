@echo off
chcp 65001 >nul
title Sistema de Gestion de TI - IDI-IT
echo ========================================================
echo      INICIANDO SISTEMA DE GESTION DE TI (IDI-IT)
echo ========================================================
echo.
echo [1/3] Iniciando PostgreSQL y Redis con Docker...
docker compose up -d
if %ERRORLEVEL% NEQ 0 (
  echo [ERROR] No se pudo iniciar Docker. Asegurate de tener Docker Desktop abierto.
  pause
  exit /b 1
)

echo.
echo [2/3] Verificando base de datos...
call npx prisma db push --skip-generate >nul 2>&1

echo.
echo [3/3] Iniciando aplicacion web en red local...
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /c:"IPv4"') do (
  for /f "tokens=1" %%b in ("%%a") do set LOCAL_IP=%%b
)
echo.
echo   Acceso en esta PC:    http://localhost:3000
echo   Acceso en red local:  http://%LOCAL_IP%:3000
echo   Usuario inicial:      admin@idi-it.local / Admin123!
echo.
echo Presiona Ctrl+C para detener el servidor.
echo ========================================================
call npm run start
pause
