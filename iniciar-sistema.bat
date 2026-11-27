@echo off
chcp 65001 >nul
title Sistema de Gestion de TI - IDI-IT
echo ========================================================
echo      INICIANDO SISTEMA DE GESTION DE TI (IDI-IT)
echo ========================================================
echo.

echo [0/4] Verificando claves de seguridad en .env...
node -e "const fs=require('fs'),c=require('crypto');let e=fs.existsSync('.env')?fs.readFileSync('.env','utf8'):'';let changed=false;if(!e.includes('APP_ENCRYPTION_KEY=')||/APP_ENCRYPTION_KEY=\"\"/.test(e)){e=e.replace(/APP_ENCRYPTION_KEY=\"\"/,'');e+='\nAPP_ENCRYPTION_KEY=\"'+c.randomBytes(32).toString('hex')+'\"';changed=true;}if(e.includes('idi-it-super-secret-jwt-key-change-in-production-2026')){e=e.replace('idi-it-super-secret-jwt-key-change-in-production-2026',c.randomBytes(32).toString('hex'));changed=true;}if(changed)fs.writeFileSync('.env',e.trim()+'\n');"

echo [1/4] Iniciando PostgreSQL y Redis con Docker...
docker compose up -d
if %ERRORLEVEL% NEQ 0 (
  echo [ERROR] No se pudo iniciar Docker. Asegurate de tener Docker Desktop abierto.
  pause
  exit /b 1
)

echo.
echo [2/4] Verificando base de datos...
call npx prisma db push --skip-generate >nul 2>&1

echo.
echo [3/4] Detectando direcciones de red...
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /c:"IPv4"') do (
  for /f "tokens=1" %%b in ("%%a") do set LOCAL_IP=%%b
)
set TAILSCALE_IP=
where tailscale >nul 2>&1 && (
  for /f "delims=" %%t in ('tailscale ip -4 2^>nul') do set TAILSCALE_IP=%%t
)

echo.
echo [4/4] Iniciando aplicacion web (con monitoreo y SLA activos)...
echo.
echo   Acceso en esta PC:    http://localhost:3000
echo   Acceso en red local:  http://%LOCAL_IP%:3000
if defined TAILSCALE_IP (
  echo   Acceso remoto (VPN):  http://%TAILSCALE_IP%:3000
)
echo   Usuario inicial:      admin@idi-it.local / Admin123!
echo.
echo Presiona Ctrl+C para detener el servidor.
echo ========================================================
call npm run start
pause
