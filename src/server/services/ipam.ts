import "server-only";
import os from "os";
import { execFile } from "child_process";
import { prisma } from "@server/db/prisma";
import { pingHost } from "@server/jobs/monitor";
import { notify } from "@server/jobs/notify";
import { normalizeMac } from "@server/services/agent";

export function parseCidr24(cidr: string): { prefix: string; baseIp: string } | null {
  const m = cidr.trim().match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.\d{1,3}\/24$/);
  if (!m) return null;
  const octets = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (octets.some((o) => o < 0 || o > 255)) return null;
  const prefix = `${octets[0]}.${octets[1]}.${octets[2]}`;
  return { prefix, baseIp: `${prefix}.0` };
}

export function ipLastOctet(ip: string, prefix: string): number | null {
  if (!ip.startsWith(`${prefix}.`)) return null;
  const last = Number(ip.slice(prefix.length + 1));
  if (!Number.isInteger(last) || last < 1 || last > 254) return null;
  return last;
}

export function detectLocalServerSubnets(): {
  name: string;
  cidr: string;
  gateway: string;
  serverIp: string;
}[] {
  const nets = os.networkInterfaces();
  const found = new Map<
    string,
    { name: string; cidr: string; gateway: string; serverIp: string }
  >();

  for (const [ifaceName, addrs] of Object.entries(nets)) {
    for (const addr of addrs || []) {
      if (addr.family !== "IPv4" || addr.internal) continue;
      // Ignorar redes virtuales comunes de Docker/WSL (172.16-31.x, 169.254.x)
      if (addr.address.startsWith("169.254.") || addr.address.startsWith("172.")) {
        continue;
      }
      const parts = addr.address.split(".");
      if (parts.length !== 4) continue;
      const prefix = `${parts[0]}.${parts[1]}.${parts[2]}`;
      const cidr = `${prefix}.0/24`;
      if (!found.has(cidr)) {
        found.set(cidr, {
          name: `Red Local (${ifaceName})`,
          cidr,
          gateway: `${prefix}.1`,
          serverIp: addr.address,
        });
      }
    }
  }
  return [...found.values()];
}

export type IpCellState =
  | "GATEWAY"
  | "CONFLICT"
  | "ASSIGNED"
  | "RESERVED"
  | "ROGUE"
  | "DHCP_POOL"
  | "FREE";

export interface IpGridCell {
  ip: string;
  octet: number;
  state: IpCellState;
  assets: { id: number; assetCode: string; name: string; category: string; hostState: string }[];
  reservation?: { id: number; label: string; macAddress: string | null } | null;
  discovered?: {
    macAddress: string | null;
    hostname: string | null;
    latencyMs: number | null;
    lastSeenAt: string;
  } | null;
}

export function classifySubnetCells(params: {
  prefix: string;
  gateway?: string | null;
  dhcpStart?: string | null;
  dhcpEnd?: string | null;
  assets: {
    id: number;
    assetCode: string;
    name: string;
    category: string;
    hostState: string;
    ip: string;
  }[];
  reservations: { id: number; ipAddress: string; label: string; macAddress: string | null }[];
  discovered: {
    ipAddress: string;
    macAddress: string | null;
    hostname: string | null;
    latencyMs: number | null;
    alive: boolean;
    lastSeenAt: Date | string;
  }[];
}): {
  cells: IpGridCell[];
  summary: {
    usedCount: number;
    freeCount: number;
    conflictCount: number;
    rogueCount: number;
  };
} {
  const { prefix, gateway, dhcpStart, dhcpEnd, assets, reservations, discovered } = params;
  const dhcpMin = dhcpStart ? ipLastOctet(dhcpStart, prefix) : null;
  const dhcpMax = dhcpEnd ? ipLastOctet(dhcpEnd, prefix) : null;

  const assetByIp = new Map<string, typeof assets>();
  for (const a of assets) {
    if (!a.ip.startsWith(`${prefix}.`)) continue;
    const list = assetByIp.get(a.ip) || [];
    list.push(a);
    assetByIp.set(a.ip, list);
  }

  const resByIp = new Map(reservations.map((r) => [r.ipAddress, r]));
  const discByIp = new Map(
    discovered.filter((d) => d.alive).map((d) => [d.ipAddress, d])
  );

  const cells: IpGridCell[] = [];
  let usedCount = 0;
  let conflictCount = 0;
  let rogueCount = 0;

  for (let i = 1; i <= 254; i++) {
    const ip = `${prefix}.${i}`;
    const ipAssets = assetByIp.get(ip) || [];
    const res = resByIp.get(ip) || null;
    const disc = discByIp.get(ip) || null;
    const inDhcp =
      dhcpMin !== null && dhcpMax !== null && i >= dhcpMin && i <= dhcpMax;

    let state: IpCellState = "FREE";
    if (ipAssets.length > 1) {
      state = "CONFLICT";
      conflictCount++;
      usedCount++;
    } else if (ip === gateway && ipAssets.length === 0) {
      state = "GATEWAY";
      usedCount++;
    } else if (ipAssets.length === 1) {
      state = "ASSIGNED";
      usedCount++;
    } else if (res) {
      state = "RESERVED";
      usedCount++;
    } else if (disc) {
      state = "ROGUE";
      rogueCount++;
      usedCount++;
    } else if (inDhcp) {
      state = "DHCP_POOL";
    }

    cells.push({
      ip,
      octet: i,
      state,
      assets: ipAssets.map((a) => ({
        id: a.id,
        assetCode: a.assetCode,
        name: a.name,
        category: a.category,
        hostState: a.hostState,
      })),
      reservation: res,
      discovered: disc
        ? {
            macAddress: disc.macAddress,
            hostname: disc.hostname,
            latencyMs: disc.latencyMs,
            lastSeenAt:
              typeof disc.lastSeenAt === "string"
                ? disc.lastSeenAt
                : disc.lastSeenAt.toISOString(),
          }
        : null,
    });
  }

  return {
    cells,
    summary: {
      usedCount,
      freeCount: 254 - usedCount,
      conflictCount,
      rogueCount,
    },
  };
}

export async function buildSubnetGrid(subnetId: number) {
  const subnet = await prisma.subnet.findUnique({
    where: { id: subnetId },
    include: {
      reservations: true,
      discovered: true,
    },
  });
  if (!subnet) return null;

  const parsed = parseCidr24(subnet.cidr);
  if (!parsed) return null;

  const allAssets = await prisma.asset.findMany({
    where: { status: { not: "DADO_DE_BAJA" } },
    select: {
      id: true,
      assetCode: true,
      name: true,
      category: true,
      hostState: true,
      monitorHost: true,
      specs: true,
    },
  });

  const mappedAssets = allAssets
    .map((a) => {
      const sp = (a.specs || {}) as Record<string, string>;
      const ip = (sp.ipAddress || a.monitorHost || "").trim();
      return {
        id: a.id,
        assetCode: a.assetCode,
        name: a.name,
        category: a.category,
        hostState: a.hostState,
        ip,
      };
    })
    .filter((a) => a.ip.startsWith(`${parsed.prefix}.`));

  const grid = classifySubnetCells({
    prefix: parsed.prefix,
    gateway: subnet.gateway,
    dhcpStart: subnet.dhcpStart,
    dhcpEnd: subnet.dhcpEnd,
    assets: mappedAssets,
    reservations: subnet.reservations,
    discovered: subnet.discovered,
  });

  return { subnet, ...grid };
}

function readLocalArpTable(): Promise<Map<string, string>> {
  return new Promise((resolve) => {
    execFile("arp", ["-a"], { timeout: 4000 }, (err, stdout) => {
      const map = new Map<string, string>();
      if (err || !stdout) return resolve(map);
      for (const line of stdout.split(/\r?\n/)) {
        const m = line.match(
          /(\d{1,3}(?:\.\d{1,3}){3})\s+([0-9a-fA-F]{2}(?:[:-][0-9a-fA-F]{2}){5})/
        );
        if (m) {
          const mac = normalizeMac(m[2]);
          if (mac && mac !== "FF:FF:FF:FF:FF:FF") {
            map.set(m[1], mac);
          }
        }
      }
      resolve(map);
    });
  });
}

export async function scanSubnet(subnetId: number) {
  const subnet = await prisma.subnet.findUnique({ where: { id: subnetId } });
  if (!subnet) throw new Error("Subred no encontrada");

  const parsed = parseCidr24(subnet.cidr);
  if (!parsed) throw new Error("Solo se admiten rangos /24 para escaneo automático");

  const ips = Array.from({ length: 254 }, (_, i) => `${parsed.prefix}.${i + 1}`);
  const aliveResults: { ip: string; latencyMs: number | null }[] = [];

  const batchSize = 32;
  for (let i = 0; i < ips.length; i += batchSize) {
    const slice = ips.slice(i, i + batchSize);
    const results = await Promise.all(
      slice.map(async (ip) => ({ ip, ...(await pingHost(ip, 750)) }))
    );
    for (const r of results) {
      if (r.up) aliveResults.push({ ip: r.ip, latencyMs: r.latencyMs });
    }
  }

  const arpMap = await readLocalArpTable();
  const now = new Date();
  const aliveSet = new Set(aliveResults.map((a) => a.ip));

  // Marcar los que antes estaban vivos y ya no respondieron
  await prisma.discoveredHost.updateMany({
    where: { subnetId, ipAddress: { notIn: [...aliveSet] } },
    data: { alive: false },
  });

  for (const r of aliveResults) {
    const mac = arpMap.get(r.ip) || null;
    await prisma.discoveredHost.upsert({
      where: { subnetId_ipAddress: { subnetId, ipAddress: r.ip } },
      update: {
        alive: true,
        latencyMs: r.latencyMs,
        lastSeenAt: now,
        ...(mac ? { macAddress: mac } : {}),
      },
      create: {
        subnetId,
        ipAddress: r.ip,
        macAddress: mac,
        latencyMs: r.latencyMs,
        alive: true,
        firstSeenAt: now,
        lastSeenAt: now,
      },
    });
  }

  await prisma.subnet.update({
    where: { id: subnetId },
    data: { lastScanAt: now },
  });

  const grid = await buildSubnetGrid(subnetId);
  if (grid && (grid.summary.conflictCount > 0 || grid.summary.rogueCount > 0)) {
    void notify("IP_CONFLICT_OR_ROGUE", {
      title: `🌐 Escaneo de red ${subnet.name} (${subnet.cidr})`,
      body: `Equipos activos detectados: ${aliveResults.length}\nConflictos de IP duplicada: ${grid.summary.conflictCount}\nEquipos desconocidos (no inventariados): ${grid.summary.rogueCount}`,
      urlPath: "/red",
      dedupeKey: `ipam-scan:${subnetId}`,
      dedupeSeconds: 1800,
    });
  }

  return {
    scannedIps: 254,
    aliveCount: aliveResults.length,
    summary: grid?.summary,
  };
}
