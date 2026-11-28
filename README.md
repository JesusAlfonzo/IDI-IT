# IDI-IT · Plataforma Integral de Gestión de Tecnología

Sistema full-stack modular para la administración de departamentos de TI: inventario de activos con QR, actas de entrega, mesa de ayuda con SLA, monitoreo en vivo (PING/TCP/HTTP), IPAM y topología de red, agente Windows, bóveda cifrada de credenciales (AES-256-GCM), control de licencias, contratos, stock de repuestos, costos y reportes ejecutivos.

---

## Arquitectura del Proyecto (Monolito Modular)

```text
├── prisma/
│   ├── schema.prisma          # Modelo relacional PostgreSQL (24 tablas)
│   ├── migrations/            # Historial versionado de migraciones SQL
│   └── seed.ts                # Semilla unificada e idempotente
├── scripts/
│   ├── start.sh               # Arranque automático en Linux
│   ├── start.bat              # Arranque automático en Windows
│   ├── setup-env.mjs          # Inicialización segura de .env y claves
│   ├── db-deploy.mjs          # Despliegue de migraciones con auto-baseline
│   ├── rotate-keys.ts         # Rotación transaccional de claves AES/JWT
│   └── worker.ts              # Proceso dedicado opcional para tareas de fondo
├── src/
│   ├── app/                   # Rutas Next.js App Router (UI, API y fronteras de error)
│   ├── features/              # Módulos verticales UI (assets, settings, vault, network, stock)
│   ├── components/            # Componentes compartidos (ui/ shadcn y shared/)
│   ├── shared/                # Contratos isomórficos UI ↔ API (schemas Zod, constantes, errores)
│   ├── server/                # Backend protegido con server-only (config, db, http, security, jobs, services)
│   ├── lib/                   # Utilidades cliente puras (utils, api-client, password-generator)
│   └── middleware.ts          # Protección Edge JWT y cabeceras de seguridad
├── docs/                      # Guías operativas (Tailscale VPN, Telegram y Gmail)
└── tests/                     # Suite de pruebas automatizadas (node:test)
```

---

## Requisitos Previos

* **Node.js** >= 20
* **Docker** y **Docker Compose** (para PostgreSQL 16 y Redis 7)

---

## Inicio Rápido

### Opción A: Arranque automatizado en un paso
* **Linux:**
  ```bash
  npm install
  npm run start:linux
  ```
* **Windows:**
  ```powershell
  npm install
  npm run start:win
  ```

### Opción B: Flujo manual para desarrollo
```bash
npm install
npm run env:init       # Crea .env y genera claves criptográficas seguras
npm run db:up          # Inicia PostgreSQL (5433) y Redis (6380) en Docker
npm run db:deploy      # Aplica migraciones Prisma (con auto-baseline si existía BD previa)
npm run db:seed        # Carga usuarios, almacenes, carpetas de bóveda y datos base
npm run dev            # Inicia servidor de desarrollo en http://localhost:3000
```

---

## Comandos Oficiales (`package.json`)

| Comando | Descripción |
| :--- | :--- |
| `npm run dev` | Servidor de desarrollo con recarga en caliente |
| `npm run validate` | Ejecuta `typecheck` + `test` + `build` de producción |
| `npm test` | Corre la suite completa de pruebas unitarias y de arquitectura |
| `npm run worker` | Inicia el proceso independiente de monitoreo, SLA y respaldos |
| `npm run db:deploy` | Aplica migraciones SQL pendientes en entornos locales/productivos |
| `npm run db:migrate` | Crea una nueva migración versionada tras editar `prisma/schema.prisma` |
| `npm run db:seed` | Siembra usuarios, catálogos, SLA y guías iniciales |
| `npm run security:rotate-keys` | Rota `APP_ENCRYPTION_KEY` y `JWT_SECRET` recifrando secretos en BD |

### Ejecución desacoplada Web + Worker (opcional para alta carga)
Si deseas aislar los chequeos de red, barridos IPAM y respaldos fuera del proceso web:
```bash
# Terminal 1 (Servidor Web sin scheduler integrado)
DISABLE_SCHEDULER=1 npm run start

# Terminal 2 (Worker dedicado)
npm run worker
```

---

## Documentación Adicional
* [Acceso remoto seguro con Tailscale](docs/ACCESO_REMOTO_TAILSCALE.md)
* [Configuración de notificaciones (Telegram y Gmail)](docs/CONFIGURAR_NOTIFICACIONES.md)
