import "server-only";
import crypto from "crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "@server/db/prisma";
import { createWithSequentialCode } from "@server/db/sequences";
import { getSettingRaw, setSetting } from "@server/config/settings";
import { notify } from "@server/jobs/notify";
import { logAudit } from "@server/security/audit";
import { invalidateCache, DASHBOARD_CACHE_KEY } from "@server/db/redis";

const JUNK_SERIALS = new Set([
  "",
  "0",
  "none",
  "n/a",
  "default string",
  "to be filled by o.e.m.",
  "system serial number",
  "chassis serial number",
  "not specified",
  " OEM",
]);

export function isMeaningfulSerial(serial?: string | null): boolean {
  if (!serial) return false;
  const norm = serial.trim().toLowerCase();
  if (norm.length < 4) return false;
  return !JUNK_SERIALS.has(norm);
}

export function normalizeMac(mac?: string | null): string | null {
  if (!mac) return null;
  const hex = mac.replace(/[^0-9a-fA-F]/g, "").toUpperCase();
  if (hex.length !== 12) return null;
  return hex.match(/.{1,2}/g)!.join(":");
}

export function hashAgentToken(token: string): string {
  return crypto.createHash("sha256").update(token.trim()).digest("hex");
}

export function verifyAgentTokenHash(provided: string, expectedHash: string): boolean {
  const actualHash = hashAgentToken(provided);
  const a = Buffer.from(actualHash, "hex");
  const b = Buffer.from(expectedHash, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function ensureAgentToken(): Promise<{ token: string; preview: string }> {
  const existingEnc = await getSettingRaw("agent.tokenSecret");
  const existingHash = await getSettingRaw("agent.tokenHash");
  if (existingEnc && existingHash) {
    return { token: existingEnc, preview: existingEnc.slice(-6) };
  }
  return rotateAgentToken();
}

export async function rotateAgentToken(): Promise<{ token: string; preview: string }> {
  const token = `ag_${crypto.randomBytes(24).toString("hex")}`;
  const hash = hashAgentToken(token);
  await setSetting("agent.tokenSecret", token, { secret: true });
  await setSetting("agent.tokenHash", hash);
  await setSetting("agent.tokenPreview", token.slice(-6));
  return { token, preview: token.slice(-6) };
}

export interface AgentDiskInfo {
  drive: string;
  totalGb: number;
  freeGb: number;
  freePct: number;
  smartStatus?: string; // OK | Healthy | Warning | Pred Fail
}

export interface AgentCheckinPayload {
  agentVersion?: string;
  hostname: string;
  brand?: string | null;
  model?: string | null;
  serialNumber?: string | null;
  chassisType?: string | null; // Laptop | Desktop | Server
  cpu?: string | null;
  ramGb?: number | null;
  os?: string | null;
  osActivated?: boolean | null;
  ipAddress?: string | null;
  macAddress?: string | null;
  loggedUser?: string | null;
  uptimeDays?: number | null;
  avName?: string | null;
  avActive?: boolean | null;
  bitlockerProtected?: boolean | null;
  disks?: AgentDiskInfo[];
  software?: { name: string; version?: string | null }[];
}

export interface AgentSnapshotStored {
  cpu?: string | null;
  ramGb?: number | null;
  totalDiskGb?: number | null;
  minDiskFreePct?: number | null;
  disks?: AgentDiskInfo[];
  os?: string | null;
  osActivated?: boolean | null;
  loggedUser?: string | null;
  uptimeDays?: number | null;
  avName?: string | null;
  avActive?: boolean | null;
  bitlockerProtected?: boolean | null;
}

export interface AgentAnomaly {
  type: "AGENT_HW_CHANGE" | "AGENT_DISK_ALERT" | "AGENT_AV_OFF" | "AGENT_UPTIME";
  message: string;
  critical?: boolean;
}

export function detectAgentAnomalies(
  prev: AgentSnapshotStored | null | undefined,
  incoming: AgentCheckinPayload
): AgentAnomaly[] {
  const anomalies: AgentAnomaly[] = [];

  // 1. Cambios físicos de hardware respecto al snapshot previo
  if (prev) {
    if (
      prev.ramGb != null &&
      incoming.ramGb != null &&
      prev.ramGb - incoming.ramGb >= 0.9
    ) {
      anomalies.push({
        type: "AGENT_HW_CHANGE",
        message: `Memoria RAM disminuyó de ${prev.ramGb} GB a ${incoming.ramGb} GB.`,
        critical: true,
      });
    }
    if (
      prev.cpu &&
      incoming.cpu &&
      prev.cpu.trim().toLowerCase() !== incoming.cpu.trim().toLowerCase()
    ) {
      anomalies.push({
        type: "AGENT_HW_CHANGE",
        message: `Procesador cambió de "${prev.cpu}" a "${incoming.cpu}".`,
        critical: true,
      });
    }
    const prevDiskTotal = prev.totalDiskGb ?? 0;
    const newDiskTotal = (incoming.disks || []).reduce((acc, d) => acc + d.totalGb, 0);
    if (prevDiskTotal > 0 && newDiskTotal > 0 && prevDiskTotal - newDiskTotal >= 20) {
      anomalies.push({
        type: "AGENT_HW_CHANGE",
        message: `Capacidad total de almacenamiento bajó de ${Math.round(prevDiskTotal)} GB a ${Math.round(newDiskTotal)} GB.`,
        critical: true,
      });
    }
  }

  // 2. Discos casi llenos (<10% libre) o fallo SMART
  for (const d of incoming.disks || []) {
    if (d.totalGb > 0 && d.freePct < 10) {
      anomalies.push({
        type: "AGENT_DISK_ALERT",
        message: `Unidad ${d.drive} casi llena: solo ${d.freePct.toFixed(1)}% libre (${d.freeGb.toFixed(1)} GB de ${d.totalGb.toFixed(0)} GB).`,
        critical: d.freePct < 5,
      });
    }
    if (
      d.smartStatus &&
      !["ok", "healthy", "bueno"].includes(d.smartStatus.trim().toLowerCase())
    ) {
      anomalies.push({
        type: "AGENT_DISK_ALERT",
        message: `Alerta física SMART en disco (${d.drive}): estado "${d.smartStatus}". Respalda la información pronto.`,
        critical: true,
      });
    }
  }

  // 3. Antivirus desactivado
  if (incoming.avActive === false) {
    anomalies.push({
      type: "AGENT_AV_OFF",
      message: `Antivirus desactivado (${incoming.avName || "Windows Security"}).`,
      critical: true,
    });
  }

  // 4. Más de 15 días encendido sin reiniciar
  if (incoming.uptimeDays != null && incoming.uptimeDays > 15) {
    anomalies.push({
      type: "AGENT_UPTIME",
      message: `Lleva ${Math.round(incoming.uptimeDays)} días encendido sin reiniciar.`,
      critical: false,
    });
  }

  return anomalies;
}

async function generateAutoPcCode(offset = 0): Promise<string> {
  const count = await prisma.asset.count({
    where: { category: { in: ["COMPUTADORA", "SERVIDOR"] } },
  });
  let seq = count + 1 + offset;
  while (true) {
    const candidate = `IT-PC-${String(seq).padStart(3, "0")}`;
    const exists = await prisma.asset.findUnique({ where: { assetCode: candidate } });
    if (!exists) return candidate;
    seq++;
  }
}

export async function processAgentCheckin(payload: AgentCheckinPayload) {
  const cleanSerial = isMeaningfulSerial(payload.serialNumber)
    ? payload.serialNumber!.trim()
    : null;
  const cleanMac = normalizeMac(payload.macAddress);
  const cleanHostname = payload.hostname.trim().toUpperCase();

  // 1. Buscar equipo existente por Serial -> MAC -> Hostname
  let existing = cleanSerial
    ? await prisma.asset.findFirst({
        where: { serialNumber: { equals: cleanSerial, mode: "insensitive" } },
      })
    : null;

  if (!existing && cleanMac) {
    const candidates = await prisma.asset.findMany({
      where: { category: { in: ["COMPUTADORA", "SERVIDOR"] } },
    });
    existing =
      candidates.find((c) => {
        const sp = (c.specs || {}) as Record<string, string>;
        return normalizeMac(sp.macAddress) === cleanMac;
      }) || null;
  }

  if (!existing) {
    existing = await prisma.asset.findFirst({
      where: { hostname: { equals: cleanHostname, mode: "insensitive" } },
    });
  }

  const disks = payload.disks || [];
  const totalDiskGb = disks.reduce((acc, d) => acc + d.totalGb, 0);
  const minFreePct =
    disks.length > 0 ? Math.min(...disks.map((d) => d.freePct)) : null;

  const newSnapshot: AgentSnapshotStored = {
    cpu: payload.cpu || null,
    ramGb: payload.ramGb ?? null,
    totalDiskGb: totalDiskGb || null,
    minDiskFreePct: minFreePct,
    disks,
    os: payload.os || null,
    osActivated: payload.osActivated ?? null,
    loggedUser: payload.loggedUser || null,
    uptimeDays: payload.uptimeDays ?? null,
    avName: payload.avName || null,
    avActive: payload.avActive ?? null,
    bitlockerProtected: payload.bitlockerProtected ?? null,
  };

  const prevSnapshot = existing?.agentSnapshot
    ? (existing.agentSnapshot as unknown as AgentSnapshotStored)
    : null;

  const anomalies = detectAgentAnomalies(prevSnapshot, payload);

  const storageSummary =
    disks.length > 0
      ? disks
          .map(
            (d) =>
              `${d.drive} ${Math.round(d.totalGb)}GB (${Math.round(d.freePct)}% libre)`
          )
          .join(" · ")
      : undefined;

  const prevSpecs = ((existing?.specs as Record<string, string>) || {});
  const mergedSpecs: Record<string, string> = {
    ...prevSpecs,
    ...(payload.cpu ? { cpu: payload.cpu } : {}),
    ...(payload.ramGb != null ? { ram: `${payload.ramGb} GB` } : {}),
    ...(storageSummary ? { storage: storageSummary } : {}),
    ...(payload.os ? { os: payload.os } : {}),
    ...(payload.osActivated != null
      ? { osLicense: payload.osActivated ? "Activado" : "Sin activar" }
      : {}),
    ...(payload.ipAddress ? { ipAddress: payload.ipAddress } : {}),
    ...(cleanMac ? { macAddress: cleanMac } : {}),
  };

  const now = new Date();
  let createdNew = false;
  let asset = existing;

  if (!asset) {
    createdNew = true;
    const isLaptop = (payload.chassisType || "").toLowerCase().includes("laptop");
    const isServer =
      (payload.os || "").toLowerCase().includes("server") ||
      (payload.chassisType || "").toLowerCase().includes("server");

    asset = await createWithSequentialCode({
      lockName: "asset:COMPUTADORA",
      generateCode: (offset) => generateAutoPcCode(offset),
      createRecord: (assetCode) =>
        prisma.asset.create({
          data: {
            assetCode,
            name: payload.model
              ? `${payload.brand ? `${payload.brand} ` : ""}${payload.model} (${cleanHostname})`
              : `PC ${cleanHostname}`,
            category: isServer ? "SERVIDOR" : "COMPUTADORA",
            subcategory: isServer
              ? "Servidor Torre"
              : isLaptop
                ? "Laptop"
                : "Desktop / Torre",
            brand: payload.brand || null,
            model: payload.model || null,
            serialNumber: cleanSerial,
            status: "OPERATIVO",
            hostname: cleanHostname,
            agentVersion: payload.agentVersion || "1.0",
            agentLastSeenAt: now,
            agentSnapshot: newSnapshot as unknown as Prisma.InputJsonValue,
            specs: mergedSpecs,
            notes: "Equipo detectado y registrado automáticamente por el Agente Windows.",
          },
        }),
    });

    await logAudit({
      userName: "Agente Windows",
      action: "AGENT_AUTOCREATE",
      entity: "Asset",
      entityId: asset.id,
      entityLabel: `${asset.assetCode} ${asset.name}`,
      after: { hostname: cleanHostname, ip: payload.ipAddress, serial: cleanSerial },
    });

    void notify("AGENT_NEW_ASSET", {
      title: `🤖 Nueva PC detectada por Agente: ${asset.assetCode}`,
      body: `Equipo: ${asset.name}\nIP: ${payload.ipAddress || "—"}\nUsuario: ${payload.loggedUser || "—"}\nCPU/RAM: ${payload.cpu || "—"} / ${payload.ramGb ?? "?"} GB`,
      urlPath: `/equipos/${asset.id}`,
    });
  } else {
    asset = await prisma.asset.update({
      where: { id: asset.id },
      data: {
        hostname: cleanHostname,
        brand: asset.brand || payload.brand || null,
        model: asset.model || payload.model || null,
        serialNumber: asset.serialNumber || cleanSerial,
        agentVersion: payload.agentVersion || "1.0",
        agentLastSeenAt: now,
        agentSnapshot: newSnapshot as unknown as Prisma.InputJsonValue,
        specs: mergedSpecs,
      },
    });
  }

  // Actualizar software reportado por el agente mediante diff incremental (sin borrar entradas manuales)
  if (Array.isArray(payload.software) && payload.software.length > 0) {
    const incomingMap = new Map<string, { name: string; version: string | null }>();
    for (const s of payload.software) {
      if (!s.name || s.name.trim().length <= 1) continue;
      const name = s.name.trim().slice(0, 140);
      const version = s.version ? s.version.trim().slice(0, 60) : null;
      const key = `${name}\u0000${version ?? ""}`;
      if (!incomingMap.has(key)) {
        incomingMap.set(key, { name, version });
        if (incomingMap.size >= 120) break;
      }
    }

    const assetId = asset.id;
    await prisma.$transaction(async (tx) => {
      const existingRows = await tx.assetSoftware.findMany({
        where: { assetId, notes: "[Agente]" },
        select: { id: true, name: true, version: true },
      });

      const keptKeys = new Set<string>();
      const idsToDelete: number[] = [];

      for (const row of existingRows) {
        const key = `${row.name}\u0000${row.version ?? ""}`;
        if (incomingMap.has(key) && !keptKeys.has(key)) {
          keptKeys.add(key);
        } else {
          idsToDelete.push(row.id);
        }
      }

      const toCreate: {
        assetId: number;
        name: string;
        version: string | null;
        licenseType: string;
        notes: string;
      }[] = [];

      for (const [key, item] of incomingMap) {
        if (!keptKeys.has(key)) {
          toCreate.push({
            assetId,
            name: item.name,
            version: item.version,
            licenseType: "Detectado",
            notes: "[Agente]",
          });
        }
      }

      if (idsToDelete.length > 0) {
        await tx.assetSoftware.deleteMany({
          where: { id: { in: idsToDelete } },
        });
      }
      if (toCreate.length > 0) {
        await tx.assetSoftware.createMany({ data: toCreate });
      }
    });
  }

  await prisma.agentReport.create({
    data: {
      assetId: asset.id,
      ipAddress: payload.ipAddress || null,
      loggedUser: payload.loggedUser || null,
      ramGb: payload.ramGb ?? null,
      diskFreePct: minFreePct,
      avActive: payload.avActive ?? null,
      uptimeDays: payload.uptimeDays ?? null,
      anomalies: anomalies as unknown as Prisma.InputJsonValue,
    },
  });

  // Notificar anomalías (con anti-spam por equipo y tipo de anomalía)
  for (const an of anomalies) {
    void notify(an.type, {
      title: `⚠️ Alerta en ${asset.assetCode} (${cleanHostname})`,
      body: an.message,
      urlPath: `/equipos/${asset.id}`,
      critical: an.critical,
      dedupeKey: `agent-anom:${asset.id}:${an.type}`,
      dedupeSeconds: 12 * 3600,
    });
  }

  if (createdNew || anomalies.length > 0) {
    await invalidateCache(DASHBOARD_CACHE_KEY);
  }
  return { asset, createdNew, anomalies };
}
