# Módulos por Dominio (`src/features/`)

Esta carpeta aloja los módulos verticales de **IDI-IT** bajo el patrón de **Monolito Modular en Next.js**.

## Reglas de Frontera entre Capas

1. **`src/shared/` (Isomórfico):** Esquemas Zod, catálogos de dominio, tipos DTO y contratos de error. Puede ser importado tanto desde `src/server/` como desde `src/features/` y `src/app/`. **Prohibido** importar Prisma, Redis, `fs`, `child_process` o secretos aquí.
2. **`src/server/` (Exclusivo Backend):** Infraestructura (`db/`), seguridad (`auth`, `crypto`, `vault`), manejador HTTP (`http/api-handler.ts`), configuración (`config/env.ts`) y demonios (`jobs/`). Protegido contra importaciones desde componentes `"use client"`.
3. **`src/features/<dominio>/` (Verticales de Negocio):** Cada módulo agrupa sus piezas cohesivas al descomponer megapáginas o crear nuevas funcionalidades:
   - `components/` — Subcomponentes UI específicos del dominio (tablas, formularios, paneles, diálogos).
   - `hooks/` — Estado cliente y llamadas mediante `apiFetch` (`@/lib/api-client`).
   - `schemas.ts` — Re-exportación o extensión de esquemas de `@shared/schemas/*`.
   - `service.ts` — Casos de uso de servidor (con guardia de servidor) reutilizables desde `src/app/api/*` o `scripts/worker.ts`.

## Orden Prioritario de Modularización (Fase 2)

1. `assets` (`equipos` y `equipos/[id]`)
2. `settings` (`configuracion`)
3. `vault` (`boveda`)
4. `network` (`red` y `monitoreo`)
5. `stock` (`stock` y `stock/[id]`)
