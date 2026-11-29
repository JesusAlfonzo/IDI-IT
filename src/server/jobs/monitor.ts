import "server-only";
import { execFile } from "child_process";
import net from "net";
import type { MonitorMethod } from "@prisma/client";
import { prisma } from "@server/db/prisma";
import { createWithSequentialCode } from "@server/db/sequences";
import { notify } from "@server/jobs/notify";
import { computeTicketDeadlines, formatDurationES } from "@server/services/sla";
import { getSettingJson, DEFAULT_MONITOR_CONFIG, type MonitorConfig } from "@server/config/settings";
import { invalidateCache, DASHBOARD_CACHE_KEY } from "@server/db/redis";

export interface CheckResult {
  up: boolean;
  latencyMs: number | null;
}

export function isSafeMonitorHost(host: string): boolean {
  if (!host || typeof host !== "string") return false;
  if (/[\s\x00-\x1f\x7f]/.test(host)) return false;
  if (host.startsWith("-")) return false;

  let target = host;
  if (/^https?:\/\//i.test(host)) {
    try {
      const parsed = new URL(host);
      target = parsed.hostname;
    } catch {
      return false;
    }
  } else if (!/^[a-zA-Z0-9.\-:[\]]+$/.test(host)) {
    return false;
  }

  const clean = target
    .replace(/^\[|\]$/g, "")
    .replace(/\.$/, "")
    .toLowerCase();

  if (!clean || clean.startsWith("-")) return false;
  if (clean === "localhost" || clean.endsWith(".localhost")) return false;
  if (
    clean === "0.0.0.0" ||
    clean === "::" ||
    clean === "::1" ||
    clean === "0:0:0:0:0:0:0:1" ||
    clean === "0:0:0:0:0:0:0:0"
  ) {
    return false;
  }
  if (/^0\./.test(clean)) return false;
  if (/^127\./.test(clean) || /^::ffff:127\./.test(clean)) return false;
  if (/^169\.254\./.test(clean) || /^::ffff:169\.254\./.test(clean)) return false;

  return true;
}

export function pingHost(host: string, timeoutMs = 1500): Promise<CheckResult> {
  return new Promise((resolve) => {
    const trimmed = host.trim();
    if (!trimmed || trimmed.startsWith("-") || /[\s\x00-\x1f\x7f]/.test(trimmed)) {
      return resolve({ up: false, latencyMs: null });
    }
    const cleanHost = trimmed.replace(/[^a-zA-Z0-9.\-:]/g, "");
    if (!cleanHost || cleanHost.startsWith("-")) {
      return resolve({ up: false, latencyMs: null });
    }

    const isWin = process.platform === "win32";
    const waitSec = Math.max(1, Math.ceil(timeoutMs / 1000));
    const args = isWin
      ? ["-n", "1", "-w", String(timeoutMs), cleanHost]
      : ["-c", "1", "-W", String(waitSec), "--", cleanHost];

    const started = Date.now();
    execFile("ping", args, { timeout: timeoutMs + 1000 }, (err, stdout) => {
      if (err) {
        return resolve({ up: false, latencyMs: null });
      }
      const match =
        stdout.match(/(?:tiempo|time)[=<]\s*(\d+(?:\.\d+)?)\s*ms/i) ||
        stdout.match(/(\d+(?:\.\d+)?)\s*ms/i);
      const latency = match ? Math.max(1, Math.round(Number(match[1]))) : Date.now() - started;
      resolve({ up: true, latencyMs: latency });
    });
  });
}

export function tcpCheck(host: string, port: number, timeoutMs = 2000): Promise<CheckResult> {
  return new Promise((resolve) => {
    const started = Date.now();
    const socket = new net.Socket();
    let settled = false;

    const done = (up: boolean) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve({ up, latencyMs: up ? Math.max(1, Date.now() - started) : null });
    };

    socket.setTimeout(timeoutMs);
    socket.once("connect", () => done(true));
    socket.once("timeout", () => done(false));
    socket.once("error", () => done(false));
    socket.connect(port, host.trim());
  });
}

export async function httpCheck(host: string, port?: number | null, timeoutMs = 3000): Promise<CheckResult> {
  const started = Date.now();
  try {
    let url = host.trim();
    if (!/^https?:\/\//i.test(url)) {
      const proto = port === 443 ? "https" : "http";
      url = port && port !== 80 && port !== 443 ? `${proto}://${url}:${port}` : `${proto}://${url}`;
    }
    const res = await fetch(url, {
      method: "HEAD",
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
    });
    const up = res.status >= 200 && res.status < 400;
    return {
      up,
      latencyMs: up ? Math.max(1, Date.now() - started) : null,
    };
  } catch {
    return { up: false, latencyMs: null };
  }
}

export async function checkHost(params: {
  host: string;
  method: MonitorMethod;
  port?: number | null;
}): Promise<CheckResult> {
  if (params.method === "TCP") {
    return tcpCheck(params.host, params.port || 80);
  }
  if (params.method === "HTTP") {
    return httpCheck(params.host, params.port);
  }
  return pingHost(params.host);
}

export function nextHostTransition(
  currentState: "UP" | "DOWN" | "UNKNOWN",
  consecutiveFails: number,
  checkUp: boolean,
  failThreshold = 3
): {
  newState: "UP" | "DOWN" | "UNKNOWN";
  newFails: number;
  transition: "WENT_DOWN" | "RECOVERED" | "NONE";
} {
  if (checkUp) {
    const recovered = currentState === "DOWN";
    return {
      newState: "UP",
      newFails: 0,
      transition: recovered ? "RECOVERED" : "NONE",
    };
  }

  const newFails = consecutiveFails + 1;
  if (newFails >= failThreshold) {
    const wentDown = currentState !== "DOWN";
    return {
      newState: "DOWN",
      newFails,
      transition: wentDown ? "WENT_DOWN" : "NONE",
    };
  }

  return {
    newState: currentState,
    newFails,
    transition: "NONE",
  };
}

async function generateAutoTicketCode(offset = 0): Promise<string> {
  const count = await prisma.ticket.count();
  let seq = count + 1 + offset;
  while (true) {
    const code = `TKT-${String(seq).padStart(4, "0")}`;
    const exists = await prisma.ticket.findUnique({ where: { ticketCode: code } });
    if (!exists) return code;
    seq++;
  }
}

export async function checkSingleAsset(assetId: number) {
  const asset = await prisma.asset.findUnique({ where: { id: assetId } });
  if (!asset) return null;

  const specs = (asset.specs || {}) as Record<string, string>;
  const rawHost = asset.monitorHost || specs.ipAddress;
  if (!rawHost) return null;
  const host = rawHost.trim();
  if (!host) return null;

  const cfg = await getSettingJson<MonitorConfig>("monitor.config", DEFAULT_MONITOR_CONFIG);
  const result: CheckResult = isSafeMonitorHost(host)
    ? await checkHost({
        host,
        method: asset.monitorMethod,
        port: asset.monitorPort,
      })
    : { up: false, latencyMs: null };

  const now = new Date();
  await prisma.monitorCheck.create({
    data: {
      assetId: asset.id,
      up: result.up,
      latencyMs: result.latencyMs,
      checkedAt: now,
    },
  });

  const prevChangedAt = asset.stateChangedAt;
  const { newState, newFails, transition } = nextHostTransition(
    asset.hostState,
    asset.consecutiveFails,
    result.up,
    cfg.failThreshold
  );

  const updated = await prisma.asset.update({
    where: { id: asset.id },
    data: {
      hostState: newState,
      consecutiveFails: newFails,
      lastLatencyMs: result.latencyMs,
      ...(result.up ? { lastSeenAt: now } : {}),
      ...(transition !== "NONE" || asset.hostState === "UNKNOWN"
        ? { stateChangedAt: now }
        : {}),
    },
  });

  if (transition === "WENT_DOWN") {
    await notify("HOST_DOWN", {
      title: `🔴 Equipo caído: ${asset.assetCode} ${asset.name}`,
      body: `No responde en ${host} (${asset.monitorMethod}${asset.monitorPort ? `:${asset.monitorPort}` : ""}) tras ${cfg.failThreshold} intentos.`,
      urlPath: `/monitoreo`,
      critical: asset.isCritical,
      dedupeKey: `host-down:${asset.id}`,
      dedupeSeconds: 300,
    });

    if (asset.isCritical && cfg.autoTicketCritical) {
      const openAuto = await prisma.ticket.findFirst({
        where: {
          assetId: asset.id,
          source: "MONITOR",
          status: { in: ["ABIERTO", "EN_PROGRESO"] },
        },
      });
      if (!openAuto) {
        const deadlines = await computeTicketDeadlines("CRITICA", now);
        const ticket = await createWithSequentialCode({
          lockName: "ticket:TKT",
          generateCode: (offset) => generateAutoTicketCode(offset),
          createRecord: (ticketCode) =>
            prisma.ticket.create({
              data: {
                ticketCode,
                assetId: asset.id,
                reporterName: "Monitor Automático",
                title: `[Caída] ${asset.assetCode} ${asset.name} sin respuesta`,
                description: `El equipo crítico dejó de responder en ${host} (${asset.monitorMethod}) tras ${cfg.failThreshold} chequeos consecutivos.`,
                priority: "CRITICA",
                status: "ABIERTO",
                source: "MONITOR",
                responseDueAt: deadlines.responseDueAt,
                resolutionDueAt: deadlines.resolutionDueAt,
              },
            }),
        });
        await prisma.ticketEvent.create({
          data: {
            ticketId: ticket.id,
            userName: "Monitor Automático",
            type: "STATUS",
            message: "Ticket abierto automáticamente por caída de equipo crítico.",
          },
        });
      }
    }
    await invalidateCache(DASHBOARD_CACHE_KEY);
  } else if (transition === "RECOVERED") {
    const downMin = prevChangedAt
      ? Math.max(1, Math.round((now.getTime() - prevChangedAt.getTime()) / 60_000))
      : 1;

    await notify("HOST_UP", {
      title: `🟢 Equipo recuperado: ${asset.assetCode} ${asset.name}`,
      body: `Volvió a responder en ${host} (${result.latencyMs ?? 0} ms). Estuvo caído ~${formatDurationES(downMin)}.`,
      urlPath: `/monitoreo`,
      critical: false,
      dedupeKey: `host-up:${asset.id}`,
      dedupeSeconds: 120,
    });

    // Cerrar ticket automático si existía
    const openAuto = await prisma.ticket.findFirst({
      where: {
        assetId: asset.id,
        source: "MONITOR",
        status: { in: ["ABIERTO", "EN_PROGRESO"] },
      },
    });
    if (openAuto) {
      await prisma.ticket.update({
        where: { id: openAuto.id },
        data: {
          status: "RESUELTO",
          resolvedAt: now,
          resolution: `Equipo recuperado automáticamente en ${host} tras ~${formatDurationES(downMin)}.`,
        },
      });
      await prisma.ticketEvent.create({
        data: {
          ticketId: openAuto.id,
          userName: "Monitor Automático",
          type: "STATUS",
          message: `Ticket resuelto automáticamente al recuperar conectividad (${result.latencyMs ?? 0} ms).`,
        },
      });
    }
    await invalidateCache(DASHBOARD_CACHE_KEY);
  }

  return { asset: updated, result };
}

export async function runMonitorCycle(): Promise<number> {
  const assets = await prisma.asset.findMany({
    where: {
      monitorEnabled: true,
      status: { not: "DADO_DE_BAJA" },
    },
    select: { id: true },
  });

  if (assets.length === 0) return 0;

  const concurrency = Math.min(20, assets.length);
  let idx = 0;

  const worker = async () => {
    while (true) {
      const current = idx++;
      if (current >= assets.length) break;
      try {
        await checkSingleAsset(assets[current].id);
      } catch (err) {
        console.error(`[Monitor] Error revisando activo ${assets[current].id}:`, err);
      }
    }
  };

  await Promise.all(Array.from({ length: concurrency }, () => worker()));

  return assets.length;
}

export async function cleanupOldMonitorChecks(days = 30): Promise<number> {
  const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const batchLimit = 50_000;
  let totalDeleted = 0;

  for (let i = 0; i < 20; i++) {
    const boundary = await prisma.monitorCheck.findFirst({
      where: { checkedAt: { lt: cutoff } },
      orderBy: { id: "asc" },
      skip: batchLimit - 1,
      select: { id: true },
    });

    if (!boundary) {
      const res = await prisma.monitorCheck.deleteMany({
        where: { checkedAt: { lt: cutoff } },
      });
      totalDeleted += res.count;
      break;
    }

    const res = await prisma.monitorCheck.deleteMany({
      where: {
        checkedAt: { lt: cutoff },
        id: { lte: boundary.id },
      },
    });
    totalDeleted += res.count;
    if (res.count === 0) break;
  }

  const retention90d = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
  await Promise.all([
    prisma.notificationLog.deleteMany({
      where: { createdAt: { lt: retention90d } },
    }),
    prisma.agentReport.deleteMany({
      where: { createdAt: { lt: retention90d } },
    }),
  ]);

  return totalDeleted;
}
