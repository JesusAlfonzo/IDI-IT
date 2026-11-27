import { PrismaClient } from "@prisma/client";
import { ensureAgentToken } from "../../src/lib/agent";
import { detectLocalServerSubnets, parseCidr24 } from "../../src/lib/ipam";
import { DEFAULT_NOTIFY_EVENTS } from "../../src/lib/settings";

const prisma = new PrismaClient();

async function main() {
  console.log("[Fase 3] Iniciando configuración inicial y auto-detección...");

  // 1. Asegurar Token de Agente
  const { preview } = await ensureAgentToken();
  console.log(`[Fase 3] Token de Agente listo (terminación: ...${preview}).`);

  // 2. Habilitar eventos de notificación de Fase 3
  const existingNotify = await prisma.setting.findUnique({
    where: { key: "notify.events" },
  });
  const merged = {
    ...DEFAULT_NOTIFY_EVENTS,
    ...(existingNotify ? JSON.parse(existingNotify.value) : {}),
  };
  await prisma.setting.upsert({
    where: { key: "notify.events" },
    update: { value: JSON.stringify(merged) },
    create: { key: "notify.events", value: JSON.stringify(merged), encrypted: false },
  });

  // 3. Auto-detectar subredes de la PC servidor y de los equipos existentes
  const localNets = detectLocalServerSubnets();
  for (const net of localNets) {
    await prisma.subnet.upsert({
      where: { cidr: net.cidr },
      update: {},
      create: {
        name: net.name,
        cidr: net.cidr,
        gateway: net.gateway,
        location: "Oficina Principal (Auto-detectada)",
      },
    });
  }

  // Detectar prefijos /24 adicionales en los equipos ya registrados
  const assets = await prisma.asset.findMany({
    select: { specs: true, monitorHost: true, category: true },
  });
  for (const a of assets) {
    const sp = (a.specs || {}) as Record<string, string>;
    const ip = (sp.ipAddress || a.monitorHost || "").trim();
    const parts = ip.split(".");
    if (parts.length === 4 && parts.every((p) => /^\d+$/.test(p))) {
      const cidr = `${parts[0]}.${parts[1]}.${parts[2]}.0/24`;
      if (parseCidr24(cidr)) {
        await prisma.subnet.upsert({
          where: { cidr },
          update: {},
          create: {
            name:
              a.category === "TELEFONIA_IP"
                ? `Red Telefonía IP (${parts[2]}.x)`
                : `Subred Inventario (${parts[0]}.${parts[1]}.${parts[2]}.0)`,
            cidr,
            gateway: `${parts[0]}.${parts[1]}.${parts[2]}.1`,
            vlanId: a.category === "TELEFONIA_IP" ? 20 : 10,
          },
        });
      }
    }
  }

  // Vincular automáticamente en topología el servidor y PC al Switch Core si aún no tienen parentAssetId
  const coreSwitch = await prisma.asset.findFirst({
    where: { category: "RED" },
  });
  if (coreSwitch) {
    await prisma.asset.updateMany({
      where: {
        id: { not: coreSwitch.id },
        parentAssetId: null,
        category: { in: ["SERVIDOR", "COMPUTADORA", "TELEFONIA_IP"] },
      },
      data: { parentAssetId: coreSwitch.id },
    });
  }

  // 4. Sembrar 3 guías iniciales útiles en la Base de Conocimiento (si está vacía)
  const kbCount = await prisma.kbArticle.count();
  if (kbCount === 0) {
    const admin = await prisma.user.findFirst({ where: { role: "ADMIN" } });
    await prisma.kbArticle.createMany({
      data: [
        {
          slug: "impresora-en-red-no-imprime-cola-atascada",
          title: "Impresora en red no imprime o documentos quedan en cola",
          category: "Impresoras y Escáneres",
          tags: ["impresora", "spooler", "cola", "red"],
          problem:
            "El usuario envía documentos a imprimir y no sale nada; en Windows aparecen en estado 'Imprimiendo' o 'Error'.",
          solution:
            "1. Verifica en Monitoreo de Red que la IP de la impresora responda ping.\n" +
            "2. En la PC afectada, abre CMD como Administrador y ejecuta:\n" +
            "   net stop spooler\n" +
            "   del /Q /F %systemroot%\\System32\\spool\\PRINTERS\\*.*\n" +
            "   net start spooler\n" +
            "3. Si la impresora cambió de IP por DHCP, entra a Mapa de Red (IPAM) y resérvale una IP fija fuera del rango DHCP.",
          authorId: admin?.id ?? null,
          pinned: true,
        },
        {
          slug: "pc-windows-lenta-o-disco-casi-lleno",
          title: "PC Windows lenta o alerta de disco con menos de 10% libre",
          category: "Windows y Escritorio",
          tags: ["lentitud", "disco", "espacio", "excel", "reinicio"],
          problem:
            "El equipo tarda mucho en abrir programas o el Agente IDI-IT envía alerta de unidad C: con menos de 10% libre.",
          solution:
            "1. Revisa en la ficha del equipo cuántos días lleva encendido sin reiniciar (si supera 7–15 días, reinicia primero).\n" +
            "2. Ejecuta Liberador de espacio (cleanmgr) como Administrador y limpia Archivos temporales de Windows Update y Papelera.\n" +
            "3. Verifica en Administrador de tareas si el disco es HDD mecánico al 100% de uso; de ser así, programa migración a SSD NVMe desde Stock.",
          authorId: admin?.id ?? null,
          pinned: true,
        },
        {
          slug: "telefono-ip-sin-servicio-o-no-registra",
          title: "Teléfono IP muestra 'Sin Servicio' o 'Sin Cuenta'",
          category: "Telefonía IP",
          tags: ["telefono", "voip", "sip", "pbx", "extension"],
          problem:
            "El teléfono de escritorio enciende pero no da tono ni recibe llamadas internas.",
          solution:
            "1. Presiona el botón OK en el teléfono para ver qué IP tomó.\n" +
            "2. Si muestra 0.0.0.0, revisa el cable de red o el puerto PoE en el Switch.\n" +
            "3. Si tiene IP de la VLAN incorrecta (ej. red de datos en vez de VLAN de voz), verifica la configuración de VLAN del puerto en el Switch.\n" +
            "4. Comprueba en Monitoreo que la Central PBX responda.",
          authorId: admin?.id ?? null,
          pinned: false,
        },
      ],
    });
  }

  console.log("[Fase 3] Configuración inicial completada con éxito.");
}

main()
  .catch((e) => {
    console.error("[Fase 3] Error:", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
