import "server-only";
import { prisma } from "@server/db/prisma";
import { redis } from "@server/db/redis";
import { runMonitorCycle, cleanupOldMonitorChecks } from "@server/jobs/monitor";
import { evaluateTicketSla } from "@server/services/sla";
import { notify } from "@server/jobs/notify";
import { runDailyBackup } from "@server/jobs/backup";
import { collectRenewals, runDailyRenewalsAndVaultChecks } from "@server/jobs/renewals";
import { totalQuantity } from "@server/services/stock";

const globalForScheduler = globalThis as unknown as {
  idiSchedulerStarted?: boolean;
};

async function withLock(lockKey: string, ttlSeconds: number, fn: () => Promise<void>) {
  try {
    const acquired = await redis.set(`lock:${lockKey}`, "1", "EX", ttlSeconds, "NX");
    if (!acquired) return;
  } catch {
    // Si Redis está caído, ejecutar igual en instancia única
  }
  try {
    await fn();
  } catch (err) {
    console.error(`[Scheduler:${lockKey}] Error:`, err);
  }
}

export async function runSlaCheckCycle(): Promise<void> {
  const now = new Date();
  const openTickets = await prisma.ticket.findMany({
    where: {
      status: { in: ["ABIERTO", "EN_PROGRESO"] },
      resolutionDueAt: { not: null },
    },
    include: {
      asset: { select: { assetCode: true, name: true } },
    },
  });

  for (const t of openTickets) {
    const evalRes = evaluateTicketSla(t, now);

    if (evalRes.state === "VENCIDO" && !t.slaResolutionBreached) {
      await prisma.ticket.update({
        where: { id: t.id },
        data: { slaResolutionBreached: true },
      });
      await prisma.ticketEvent.create({
        data: {
          ticketId: t.id,
          userName: "Sistema SLA",
          type: "SLA_BREACH",
          message: `Ticket superó su plazo de resolución (${evalRes.label}).`,
        },
      });
      await notify("SLA_BREACH", {
        title: `❌ SLA Vencido: ${t.ticketCode}`,
        body: `"${t.title}" (${t.priority}) superó su plazo de resolución.`,
        urlPath: `/tickets/${t.id}`,
        critical: true,
        dedupeKey: `sla-breach:${t.id}`,
        dedupeSeconds: 3600,
      });
    } else if (evalRes.state === "EN_RIESGO" && !t.slaWarnedAt) {
      await prisma.ticket.update({
        where: { id: t.id },
        data: { slaWarnedAt: now },
      });
      await prisma.ticketEvent.create({
        data: {
          ticketId: t.id,
          userName: "Sistema SLA",
          type: "SLA_WARNING",
          message: `Alerta de SLA: ${evalRes.label}.`,
        },
      });
      await notify("SLA_WARNING", {
        title: `⏰ SLA por vencer: ${t.ticketCode}`,
        body: `"${t.title}" (${t.priority}) — ${evalRes.label}.`,
        urlPath: `/tickets/${t.id}`,
        dedupeKey: `sla-warn:${t.id}`,
        dedupeSeconds: 3600,
      });
    }
  }
}

export async function runDailyDigest(): Promise<void> {
  const now = new Date();
  const in7Days = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const in30Days = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

  const [openTickets, downAssets, upcomingMaint, renewals30d, stockItems] =
    await Promise.all([
      prisma.ticket.findMany({
        where: { status: { in: ["ABIERTO", "EN_PROGRESO"] } },
      }),
      prisma.asset.findMany({
        where: { monitorEnabled: true, hostState: "DOWN" },
        select: { assetCode: true, name: true },
      }),
      prisma.maintenance.count({
        where: {
          status: { in: ["PROGRAMADO", "EN_PROCESO"] },
          scheduledDate: { lte: in7Days },
        },
      }),
      collectRenewals(now, in30Days, now),
      prisma.stockItem.findMany({
        where: { active: true },
        include: { levels: true },
      }),
    ]);

  const lowStockCount = stockItems.filter(
    (it) => totalQuantity(it.levels) <= it.minStock
  ).length;

  let overdue = 0;
  let atRisk = 0;
  for (const t of openTickets) {
    const ev = evaluateTicketSla(t, now);
    if (ev.state === "VENCIDO") overdue++;
    else if (ev.state === "EN_RIESGO") atRisk++;
  }

  const lines = [
    `📊 Resumen diario de TI (${now.toLocaleDateString("es-ES")}):`,
    `• Tickets abiertos: ${openTickets.length} (${overdue} vencidos, ${atRisk} por vencer)`,
    `• Equipos caídos en red: ${downAssets.length}${
      downAssets.length > 0
        ? ` (${downAssets.map((a) => a.assetCode).join(", ")})`
        : ""
    }`,
    `• Mantenimientos próximos (7 días): ${upcomingMaint}`,
    `• Renovaciones / vencimientos (30 días): ${renewals30d.length}`,
    `• Artículos con stock bajo: ${lowStockCount}`,
  ];

  await notify("DAILY_DIGEST", {
    title: "Resumen diario de TI — IDI-IT",
    body: lines.join("\n"),
    urlPath: "/",
    forceEmail: true,
    dedupeKey: `daily-digest:${now.toISOString().slice(0, 10)}`,
    dedupeSeconds: 20 * 3600,
  });
}

export function startScheduler(): void {
  if (globalForScheduler.idiSchedulerStarted) return;
  globalForScheduler.idiSchedulerStarted = true;
  console.log("[Scheduler] Programador interno IDI-IT iniciado.");

  // Monitor de red cada 60 segundos
  setInterval(() => {
    void withLock("monitor", 55, async () => {
      await runMonitorCycle();
    });
  }, 60_000);

  // Revisión de SLA cada 5 minutos
  setInterval(() => {
    void withLock("sla-check", 240, async () => {
      await runSlaCheckCycle();
    });
  }, 5 * 60_000);

  // Tareas programadas por hora (se evalúa cada 15 minutos)
  setInterval(() => {
    const now = new Date();
    const hour = now.getHours();
    const dayKey = now.toISOString().slice(0, 10);

    // 7:30 am → Resumen diario
    if (hour === 7 && now.getMinutes() >= 30) {
      void withLock(`digest:${dayKey}`, 20 * 3600, runDailyDigest);
    }

    // 8:00 am → Alertas de renovaciones, preaviso de contratos, exceso de licencias y rotación de claves
    if (hour === 8) {
      void withLock(`renewals:${dayKey}`, 20 * 3600, runDailyRenewalsAndVaultChecks);
    }

    // 3:00 am → Limpieza de historial de monitoreo y respaldo diario
    if (hour === 3) {
      void withLock(`cleanup:${dayKey}`, 20 * 3600, async () => {
        await cleanupOldMonitorChecks(30);
        await runDailyBackup();
      });
    }
  }, 15 * 60_000);
}
