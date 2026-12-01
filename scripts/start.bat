@echo off
chcp 65001 >nul
cd /d "%~dp0\.."
title Sistema de Gestion de TI - IDI-IT
echo ========================================================
echo      INICIANDO SISTEMA DE GESTION DE TI (IDI-IT)
echo ========================================================
echo.

echo [0/4] Verificando claves de seguridad en .env...
node scripts/setup-env.mjs
if errorlevel 1 (
  echo [ERROR] No se pudo verificar el archivo .env.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo Instalando dependencias de Node.js...
  call npm install
  if errorlevel 1 (
    echo [ERROR] No se pudieron instalar las dependencias.
    pause
    exit /b 1
  )
)

echo [1/4] Iniciando PostgreSQL y Redis con Docker...
docker compose up -d
if errorlevel 1 (
  echo [ERROR] No se pudo iniciar Docker. Asegurate de tener Docker Desktop abierto.
  pause
  exit /b 1
)

echo.
echo [2/4] Verificando migraciones de base de datos...
if not exist "node_modules\.prisma\client\index.js" (
  echo Generando cliente de Prisma...
  call npm run db:generate
  if errorlevel 1 (
    echo [ERROR] No se pudo generar el cliente de Prisma.
    pause
    exit /b 1
  )
)
node scripts/db-deploy.mjs
if errorlevel 1 (
  echo [ERROR] No se pudieron sincronizar las migraciones de base de datos.
  pause
  exit /b 1
)

echo.
echo [3/4] Detectando direcciones de red...
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /c:"IPv4"') do (
  for /f "tokens=1" %%b in ("%%a") do set LOCAL_IP=%%b
)
set TAILSCALE_IP=
where tailscale >nul 2>&1 && (
  for /f "delims=" %%t in ('tailscale ip -4 2^>nul') do set TAILSCALE_IP=%%t
)

if not exist ".next\BUILD_ID" (
  echo Compilando aplicacion para produccion ^(creando build en .next^)...
  call npm run build
  if errorlevel 1 (
    echo [ERROR] No se pudo compilar la aplicacion.
    pause
    exit /b 1
  )
)

echo.
echo [4/4] Iniciando aplicacion web (con monitoreo y SLA activos)...
echo.
echo   Acceso en esta PC:    http://localhost:3000
echo   Acceso en red local:  http://%LOCAL_IP%:3000
if defined TAILSCALE_IP (
  echo   Acceso remoto ^(VPN^):  http://%TAILSCALE_IP%:3000
)
echo.
echo Presiona Ctrl+C para detener el servidor.
echo ========================================================
call npm run start
pause
