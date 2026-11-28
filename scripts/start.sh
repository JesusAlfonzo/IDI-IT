#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

echo "========================================================"
echo "     INICIANDO SISTEMA DE GESTION DE TI (IDI-IT)"
echo "========================================================"
echo ""

echo "[0/4] Verificando claves de seguridad en .env..."
node scripts/setup-env.mjs

echo ""
echo "[1/4] Iniciando PostgreSQL y Redis con Docker..."
if ! docker compose up -d; then
  echo "[ERROR] No se pudo iniciar Docker Compose. Verifica que el servicio Docker esté activo."
  exit 1
fi

echo ""
echo "[2/4] Esperando disponibilidad de PostgreSQL y aplicando migraciones..."
for i in {1..20}; do
  if docker exec idi_it_postgres pg_isready -q 2>/dev/null; then
    break
  fi
  sleep 1
done
node scripts/db-deploy.mjs

echo ""
echo "[3/4] Detectando direcciones de red..."
LOCAL_IP=$(hostname -I 2>/dev/null | awk '{print $1}' || echo "localhost")
TAILSCALE_IP=""
if command -v tailscale >/dev/null 2>&1; then
  TAILSCALE_IP=$(tailscale ip -4 2>/dev/null | head -n 1 || true)
fi

if [ ! -f ".next/BUILD_ID" ]; then
  echo "Compilando aplicación para producción (creando build en .next)..."
  npm run build
fi

echo ""
echo "[4/4] Iniciando aplicación web (con monitoreo y SLA activos)..."
echo ""
echo "  Acceso en este equipo: http://localhost:3000"
echo "  Acceso en red local:   http://${LOCAL_IP}:3000"
if [ -n "${TAILSCALE_IP}" ]; then
  echo "  Acceso remoto (VPN):   http://${TAILSCALE_IP}:3000"
fi
echo ""
echo "Presiona Ctrl+C para detener el servidor."
echo "========================================================"
exec npm run start
