import "server-only";
import { randomUUID } from "crypto";
import { prisma } from "@server/db/prisma";
import { redis } from "@server/db/redis";
import { runMonitorCycle, cleanupOldMonitorChecks } from "@server/jobs/monitor";
import { evaluateTicketSla } from "@server/services/sla";
import { notify } from "@server/jobs/notify";
import { runDailyBackup, verifyBackupIntegrity } from "@server/jobs/backup";
import { collectRenewals, runDailyRenewalsAndVaultChecks } from "@server/jobs/renewals";
import { generateMonthlyExecutiveDigest } from "@server/services/lifecycle";
import { totalQuantity } from "@server/services/stock";
import {
  getSettingJson,
  DEFAULT_MONITOR_CONFIG,
  type MonitorConfig,
} from "@server/config/settings";

const globalForScheduler = globalThis as unknown as {
  idiSchedulerStarted?: boolean;
};

const runningJobs = new Set<string>();
const lastRunDayMap = new Map<string, string>();

const RELEASE_LOCK_LUA =
  'if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end';

function formatLocalDayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate()
  ).padStart(2, "0")}`;
}

function formatLocalMonthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

async function withLock(name: string, ttlSeconds: number, fn: () => Promise<void>) {
  if (runningJobs.has(name)) return;
  runningJobs.add(name);

  const lockKey = `scheduler:lock:${name}`;
  const token = randomUUID();
  let redisLocked = false;

  try {
    try {
      const acquired = await redis.set(lockKey, token, "EX", ttlSeconds, "NX");
      if (!acquired) return;
      redisLocked = true;
    } catch {
      // Si Redis está caído, ejecutar igual con la guarda en memoria runningJobs
    }
    await fn();
  } catch (err) {
    console.error(`[Scheduler:${name}] Error:`, err);
  } finally {
    if (redisLocked) {
      try {
        await redis.eval(RELEASE_LOCK_LUA, 1, lockKey, token);
      } catch {
        // Ignorar errores al liberar lock en Redis
      }
    }
    runningJobs.delete(name);
  }
}

async function runDailyOnce(
  jobName: string,
  localDayKey: string,
  fn: () => Promise<void>
): Promise<void> {
  if (lastRunDayMap.get(jobName) === localDayKey) return;

  await withLock(jobName, 1800, async () => {
    if (lastRunDayMap.get(jobName) === localDayKey) return;
    try {
      const claimed = await redis.set(
        `scheduler:daily:${jobName}:${localDayKey}`,
        "1",
        "EX",
        20 * 3600,
        "NX"
      );
      if (!claimed) {
        lastRunDayMap.set(jobName, localDayKey);
        return;
      }
    } catch {
      // Si Redis no está disponible, usar lastRunDayMap en memoria
    }
    lastRunDayMap.set(jobName, localDayKey);
    await fn();
  });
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
      const notifyRes = await notify("SLA_WARNING", {
        title: `⏰ SLA por vencer: ${t.ticketCode}`,
        body: `"${t.title}" (${t.priority}) — ${evalRes.label}.`,
        urlPath: `/tickets/${t.id}`,
        dedupeKey: `sla-warn:${t.id}`,
        dedupeSeconds: 3600,
      });
      if (!notifyRes?.skippedQuietHours) {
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
      }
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
    dedupeKey: `daily-digest:${formatLocalDayKey(now)}`,
    dedupeSeconds: 20 * 3600,
  });
}

function evaluateDailyWindows(): void {
  const now = new Date();
  const hour = now.getHours();
  const localDayKey = formatLocalDayKey(now);

  // 7:30 am → Resumen diario
  if (hour === 7 && now.getMinutes() >= 30) {
    void runDailyOnce("digest", localDayKey, runDailyDigest);
  }

  // 8:00 am → Alertas de renovaciones, preaviso de contratos, exceso de licencias y rotación de claves
  if (hour === 8) {
    void runDailyOnce("renewals", localDayKey, runDailyRenewalsAndVaultChecks);
  }

  // Día 1 de cada mes a las 8:00 am → Digest Ejecutivo Mensual
  if (now.getDate() === 1 && hour === 8) {
    const yearMonth = formatLocalMonthKey(now);
    const monthlyKey = `monthlyDigest:${yearMonth}`;
    if (lastRunDayMap.get(monthlyKey) !== yearMonth) {
      void withLock(monthlyKey, 1800, async () => {
        if (lastRunDayMap.get(monthlyKey) === yearMonth) return;
        try {
          const claimed = await redis.set(
            `scheduler:monthly:${monthlyKey}`,
            "1",
            "EX",
            25 * 24 * 3600,
            "NX"
          );
          if (!claimed) {
            lastRunDayMap.set(monthlyKey, yearMonth);
            return;
          }
        } catch {
          // Si Redis no está disponible, usar lastRunDayMap en memoria
        }
        lastRunDayMap.set(monthlyKey, yearMonth);
        await generateMonthlyExecutiveDigest();
      });
    }
  }

  // 3:00 am → Limpieza de historial de monitoreo, respaldo diario y verificación dominical
  if (hour === 3) {
    void runDailyOnce("backup", localDayKey, async () => {
      await cleanupOldMonitorChecks(30);
      const res = await runDailyBackup();
      if (res.ok && new Date().getDay() === 0) {
        await verifyBackupIntegrity();
      }
    });
  }
}

async function resolveMonitorIntervalMs(): Promise<number> {
  try {
    const cfg = await getSettingJson<MonitorConfig>("monitor.config", DEFAULT_MONITOR_CONFIG);
    const sec = Number(cfg?.intervalSec);
    if (Number.isFinite(sec)) {
      return Math.min(600, Math.max(30, Math.round(sec))) * 1000;
    }
  } catch {
    // Usar valor por defecto si falla lectura de configuración
  }
  return 60_000;
}

export function startScheduler(): void {
  if (globalForScheduler.idiSchedulerStarted) return;
  globalForScheduler.idiSchedulerStarted = true;
  console.log("[Scheduler] Programador interno IDI-IT iniciado.");

  // Monitor de red con intervalo dinámico desde configuración (30..600s)
  const scheduleNextMonitor = async () => {
    const delayMs = await resolveMonitorIntervalMs();
    const timer = setTimeout(async () => {
      await withLock("monitor", 110, async () => {
        await runMonitorCycle();
      });
      void scheduleNextMonitor();
    }, delayMs);
    timer.unref?.();
  };
  void scheduleNextMonitor();

  // Revisión de SLA cada 5 minutos
  const slaTimer = setInterval(() => {
    void withLock("sla", 240, async () => {
      await runSlaCheckCycle();
    });
  }, 5 * 60_000);
  slaTimer.unref?.();

  // Verificación inicial tras arranque para no perder ventanas diarias en reinicios
  const bootDailyTimer = setTimeout(() => {
    evaluateDailyWindows();
  }, 5_000);
  bootDailyTimer.unref?.();

  // Tareas programadas por hora (se evalúa cada 15 minutos)
  const dailyTimer = setInterval(() => {
    evaluateDailyWindows();
  }, 15 * 60_000);
  dailyTimer.unref?.();
}
