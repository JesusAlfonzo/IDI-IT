import "server-only";
import os from "os";
import fs from "fs/promises";
import dns from "dns";
import { execFile } from "child_process";
import { prisma } from "@server/db/prisma";
import { pingHost } from "@server/jobs/monitor";
import { notify } from "@server/jobs/notify";
import { normalizeMac } from "@server/services/agent";
import {
  classifyDeviceFingerprint,
  lookupMacVendor,
  probeCommonPorts,
  type SuggestedAssetCategory,
} from "@server/services/oui-fingerprint";

export function ipToUint32(ip: string): number | null {
  const m = ip.trim().match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return null;
  const octets = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
  if (octets.some((o) => !Number.isInteger(o) || o < 0 || o > 255)) return null;
  return (
    ((octets[0] << 24) |
      (octets[1] << 16) |
      (octets[2] << 8) |
      octets[3]) >>>
    0
  );
}

export function uint32ToIp(n: number): string {
  const u = n >>> 0;
  return `${(u >>> 24) & 255}.${(u >>> 16) & 255}.${(u >>> 8) & 255}.${u & 255}`;
}

export interface ParsedCidr {
  normalizedCidr: string;
  networkIp: string;
  broadcastIp: string;
  firstUsableIp: string;
  lastUsableIp: string;
  prefixLen: number;
  networkInt: number;
  broadcastInt: number;
  firstUsableInt: number;
  lastUsableInt: number;
  totalUsableHosts: number;
  blockCount: number;
}

export function parseCidr(cidr: string): ParsedCidr | null {
  const m = cidr.trim().match(/^([^/]+)\/(\d{1,2})$/);
  if (!m) return null;

  const ipInt = ipToUint32(m[1]);
  if (ipInt === null) return null;

  const prefixLen = Number(m[2]);
  if (!Number.isInteger(prefixLen) || prefixLen < 16 || prefixLen > 30) {
    return null;
  }

  const mask = (~0 << (32 - prefixLen)) >>> 0;
  const hostMask = ~mask >>> 0;
  const networkInt = (ipInt & mask) >>> 0;
  const broadcastInt = (networkInt | hostMask) >>> 0;
  const firstUsableInt = (networkInt + 1) >>> 0;
  const lastUsableInt = (broadcastInt - 1) >>> 0;
  const totalAddresses = broadcastInt - networkInt + 1;
  const totalUsableHosts = Math.max(0, broadcastInt - networkInt - 1);
  const blockCount = Math.max(1, Math.ceil(totalAddresses / 256));

  const networkIp = uint32ToIp(networkInt);
  const broadcastIp = uint32ToIp(broadcastInt);

  return {
    normalizedCidr: `${networkIp}/${prefixLen}`,
    networkIp,
    broadcastIp,
    firstUsableIp: uint32ToIp(firstUsableInt),
    lastUsableIp: uint32ToIp(lastUsableInt),
    prefixLen,
    networkInt,
    broadcastInt,
    firstUsableInt,
    lastUsableInt,
    totalUsableHosts,
    blockCount,
  };
}

export function getCidrBlockRange(parsed: ParsedCidr, rawBlockIndex = 0): {
  blockIndex: number;
  blockCount: number;
  blockStartInt: number;
  blockEndInt: number;
  blockLabel: string;
} {
  const blockIndex = Math.min(
    Math.max(0, Math.floor(Number.isFinite(rawBlockIndex) ? rawBlockIndex : 0)),
    parsed.blockCount - 1
  );

  if (parsed.blockCount === 1) {
    return {
      blockIndex: 0,
      blockCount: 1,
      blockStartInt: parsed.firstUsableInt,
      blockEndInt: parsed.lastUsableInt,
      blockLabel: `${parsed.firstUsableIp} – ${parsed.lastUsableIp}`,
    };
  }

  const rawStart = (parsed.networkInt + blockIndex * 256) >>> 0;
  const rawEnd = Math.min(parsed.broadcastInt, (rawStart + 255) >>> 0);
  const blockStartInt = Math.max(parsed.firstUsableInt, rawStart);
  const blockEndInt = Math.min(parsed.lastUsableInt, rawEnd);
  const prefix3 = `${(rawStart >>> 24) & 255}.${(rawStart >>> 16) & 255}.${(rawStart >>> 8) & 255}`;

  return {
    blockIndex,
    blockCount: parsed.blockCount,
    blockStartInt,
    blockEndInt,
    blockLabel: `${prefix3}.x`,
  };
}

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
    if (/^(docker\d*|br-|veth|virbr)/i.test(ifaceName)) continue;

    for (const addr of addrs || []) {
      if (addr.family !== "IPv4" || addr.internal) continue;
      if (addr.address.startsWith("169.254.")) continue;

      const parts = addr.address.split(".");
      if (parts.length !== 4) continue;
      const firstOctet = Number(parts[0]);
      const secondOctet = Number(parts[1]);
      if (firstOctet === 172 && (secondOctet < 16 || secondOctet > 31)) {
        continue;
      }

      const parsedFromIface = addr.cidr ? parseCidr(addr.cidr) : null;
      const prefix = `${parts[0]}.${parts[1]}.${parts[2]}`;
      const cidr = parsedFromIface ? parsedFromIface.normalizedCidr : `${prefix}.0/24`;
      const gateway = parsedFromIface ? parsedFromIface.firstUsableIp : `${prefix}.1`;

      if (!found.has(cidr)) {
        found.set(cidr, {
          name: `Red Local (${ifaceName})`,
          cidr,
          gateway,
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
    vendor?: string | null;
    deviceType?: string | null;
    openPorts?: number[];
    suggestedCategory?: SuggestedAssetCategory;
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

export interface PreloadedIpamAsset {
  id: number;
  assetCode: string;
  name: string;
  category: string;
  hostState: string;
  monitorHost: string | null;
  location?: string | null;
  specs: unknown;
}

export async function loadActiveIpamAssets(): Promise<PreloadedIpamAsset[]> {
  return prisma.asset.findMany({
    where: { status: { not: "DADO_DE_BAJA" } },
    select: {
      id: true,
      assetCode: true,
      name: true,
      category: true,
      hostState: true,
      monitorHost: true,
      location: true,
      specs: true,
    },
  });
}

function matchesLocationToSite(
  assetLocation: string | null | undefined,
  subnetSite: string,
  subnetLocation: string | null | undefined
): boolean {
  const loc = (assetLocation || "").trim().toLowerCase();
  if (!loc) return false;

  const site = subnetSite.trim().toLowerCase();
  const subLoc = (subnetLocation || "").trim().toLowerCase();

  if (site && (loc.includes(site) || (loc.length >= 3 && site.includes(loc)))) {
    return true;
  }
  if (
    subLoc &&
    (loc.includes(subLoc) || (loc.length >= 3 && subLoc.includes(loc)))
  ) {
    return true;
  }
  return false;
}

export async function buildSubnetGrid(
  subnetId: number,
  preloadedAssets?: PreloadedIpamAsset[],
  blockIndex = 0,
  preloadedSubnets?: {
    id: number;
    cidr: string;
    site: string;
    location: string | null;
  }[]
) {
  const subnet = await prisma.subnet.findUnique({
    where: { id: subnetId },
    include: {
      reservations: true,
      discovered: true,
    },
  });
  if (!subnet) return null;

  const parsed = parseCidr(subnet.cidr);
  if (!parsed) return null;

  const [allAssets, allSubnets] = await Promise.all([
    preloadedAssets ? Promise.resolve(preloadedAssets) : loadActiveIpamAssets(),
    preloadedSubnets
      ? Promise.resolve(preloadedSubnets)
      : prisma.subnet.findMany({
          select: { id: true, cidr: true, site: true, location: true },
        }),
  ]);

  const overlappingOtherSubnets = allSubnets.filter((other) => {
    if (other.id === subnet.id) return false;
    const otherParsed = parseCidr(other.cidr);
    if (!otherParsed) return false;
    return (
      otherParsed.networkInt <= parsed.broadcastInt &&
      otherParsed.broadcastInt >= parsed.networkInt
    );
  });

  const candidateAssets = allAssets
    .map((a) => {
      const sp = (a.specs || {}) as Record<string, string>;
      const ip = (sp.ipAddress || a.monitorHost || "").trim();
      const ipInt = ip ? ipToUint32(ip) : null;
      const effectiveLoc = a.location || sp.site || sp.location || null;
      return {
        id: a.id,
        assetCode: a.assetCode,
        name: a.name,
        category: a.category,
        hostState: a.hostState,
        location: effectiveLoc,
        ip,
        ipInt,
      };
    })
    .filter(
      (a): a is typeof a & { ipInt: number } =>
        a.ipInt !== null &&
        a.ipInt >= parsed.firstUsableInt &&
        a.ipInt <= parsed.lastUsableInt
    );

  // Filtrado multi-sede cuando múltiples sedes comparten el mismo rango IP
  const filteredAssets = (() => {
    if (overlappingOtherSubnets.length > 0) {
      if (subnet.site !== "Principal") {
        return candidateAssets.filter((a) =>
          matchesLocationToSite(a.location, subnet.site, subnet.location)
        );
      }
      // Para la sede "Principal", excluir activos asignados explícitamente a otra sede con rango solapado
      return candidateAssets.filter((a) => {
        if (matchesLocationToSite(a.location, subnet.site, subnet.location)) {
          return true;
        }
        const claimedByOtherSite = overlappingOtherSubnets.some(
          (other) =>
            other.site !== "Principal" &&
            matchesLocationToSite(a.location, other.site, other.location)
        );
        return !claimedByOtherSite;
      });
    }

    if (subnet.site !== "Principal") {
      // Sin solapamiento, si una misma IP tiene múltiples activos, preferir los que coincidan con la sede
      const grouped = new Map<string, typeof candidateAssets>();
      for (const a of candidateAssets) {
        const list = grouped.get(a.ip) || [];
        list.push(a);
        grouped.set(a.ip, list);
      }
      const out: typeof candidateAssets = [];
      for (const list of grouped.values()) {
        if (list.length > 1) {
          const matching = list.filter((a) =>
            matchesLocationToSite(a.location, subnet.site, subnet.location)
          );
          out.push(...(matching.length > 0 ? matching : list));
        } else {
          out.push(...list);
        }
      }
      return out;
    }

    return candidateAssets;
  })();

  const assetByIp = new Map<string, typeof filteredAssets>();
  for (const a of filteredAssets) {
    const list = assetByIp.get(a.ip) || [];
    list.push(a);
    assetByIp.set(a.ip, list);
  }

  const resByIp = new Map<
    string,
    { id: number; ipAddress: string; label: string; macAddress: string | null }
  >();
  for (const r of subnet.reservations) {
    const rInt = ipToUint32(r.ipAddress);
    if (
      rInt !== null &&
      rInt >= parsed.firstUsableInt &&
      rInt <= parsed.lastUsableInt
    ) {
      resByIp.set(r.ipAddress, r);
    }
  }

  const discByIp = new Map<string, (typeof subnet.discovered)[number]>();
  for (const d of subnet.discovered) {
    if (!d.alive) continue;
    const dInt = ipToUint32(d.ipAddress);
    if (
      dInt !== null &&
      dInt >= parsed.firstUsableInt &&
      dInt <= parsed.lastUsableInt
    ) {
      discByIp.set(d.ipAddress, d);
    }
  }

  // Resumen global de la subred en O(ocupados) para soportar hasta /16 sin recorrer 65k celdas
  const gwIp = subnet.gateway?.trim() || null;
  const gwInt = gwIp ? ipToUint32(gwIp) : null;
  const occupiedIps = new Set<string>([
    ...assetByIp.keys(),
    ...resByIp.keys(),
    ...discByIp.keys(),
  ]);
  if (
    gwIp &&
    gwInt !== null &&
    gwInt >= parsed.firstUsableInt &&
    gwInt <= parsed.lastUsableInt
  ) {
    occupiedIps.add(gwIp);
  }

  let usedCount = 0;
  let conflictCount = 0;
  let rogueCount = 0;

  for (const ip of occupiedIps) {
    const ipAssets = assetByIp.get(ip) || [];
    const res = resByIp.get(ip) || null;
    const disc = discByIp.get(ip) || null;

    if (ipAssets.length > 1) {
      conflictCount++;
      usedCount++;
    } else if (ip === gwIp && ipAssets.length === 0) {
      usedCount++;
    } else if (ipAssets.length === 1) {
      usedCount++;
    } else if (res) {
      usedCount++;
    } else if (disc) {
      rogueCount++;
      usedCount++;
    }
  }

  const dhcpStartInt = subnet.dhcpStart ? ipToUint32(subnet.dhcpStart) : null;
  const dhcpEndInt = subnet.dhcpEnd ? ipToUint32(subnet.dhcpEnd) : null;
  const block = getCidrBlockRange(parsed, blockIndex);

  const cells: IpGridCell[] = [];
  for (let ipInt = block.blockStartInt; ipInt <= block.blockEndInt; ipInt++) {
    const ip = uint32ToIp(ipInt);
    const ipAssets = assetByIp.get(ip) || [];
    const res = resByIp.get(ip) || null;
    const disc = discByIp.get(ip) || null;
    const inDhcp =
      dhcpStartInt !== null &&
      dhcpEndInt !== null &&
      ipInt >= dhcpStartInt &&
      ipInt <= dhcpEndInt;

    let state: IpCellState = "FREE";
    if (ipAssets.length > 1) {
      state = "CONFLICT";
    } else if (ip === gwIp && ipAssets.length === 0) {
      state = "GATEWAY";
    } else if (ipAssets.length === 1) {
      state = "ASSIGNED";
    } else if (res) {
      state = "RESERVED";
    } else if (disc) {
      state = "ROGUE";
    } else if (inDhcp) {
      state = "DHCP_POOL";
    }

    let discoveredInfo: IpGridCell["discovered"] = null;
    if (disc) {
      const vendor = disc.vendor || lookupMacVendor(disc.macAddress);
      const openPorts = disc.openPorts || [];
      const fp = classifyDeviceFingerprint({
        openPorts,
        vendor,
        hostname: disc.hostname,
      });
      discoveredInfo = {
        macAddress: disc.macAddress,
        hostname: disc.hostname,
        latencyMs: disc.latencyMs,
        lastSeenAt:
          typeof disc.lastSeenAt === "string"
            ? disc.lastSeenAt
            : disc.lastSeenAt.toISOString(),
        vendor,
        deviceType: disc.deviceType || fp.deviceType,
        openPorts,
        suggestedCategory: fp.suggestedCategory,
      };
    }

    cells.push({
      ip,
      octet: ipInt & 255,
      state,
      assets: ipAssets.map((a) => ({
        id: a.id,
        assetCode: a.assetCode,
        name: a.name,
        category: a.category,
        hostState: a.hostState,
      })),
      reservation: res
        ? { id: res.id, label: res.label, macAddress: res.macAddress }
        : null,
      discovered: discoveredInfo,
    });
  }

  return {
    subnet,
    cells,
    summary: {
      usedCount,
      freeCount: Math.max(0, parsed.totalUsableHosts - usedCount),
      conflictCount,
      rogueCount,
      totalUsableHosts: parsed.totalUsableHosts,
    },
    paginationBlocks: {
      blockIndex: block.blockIndex,
      blockCount: parsed.blockCount,
      blockLabel: block.blockLabel,
      totalUsableHosts: parsed.totalUsableHosts,
    },
  };
}

async function readLocalArpTable(): Promise<Map<string, string>> {
  const map = new Map<string, string>();

  // Lectura rápida desde /proc/net/arp en Linux (no requiere binario net-tools)
  try {
    const procArp = await fs.readFile("/proc/net/arp", "utf8");
    for (const line of procArp.split(/\r?\n/).slice(1)) {
      const parts = line.trim().split(/\s+/);
      if (parts.length >= 4) {
        const ip = parts[0];
        const mac = normalizeMac(parts[3]);
        if (
          mac &&
          mac !== "00:00:00:00:00:00" &&
          mac !== "FF:FF:FF:FF:FF:FF"
        ) {
          map.set(ip, mac);
        }
      }
    }
  } catch {
    // Ignorar en entornos sin /proc/net/arp
  }

  await new Promise<void>((resolve) => {
    execFile("arp", ["-a"], { timeout: 4000 }, (err, stdout) => {
      if (!err && stdout) {
        for (const line of stdout.split(/\r?\n/)) {
          const m = line.match(
            /(\d{1,3}(?:\.\d{1,3}){3}).*?([0-9a-fA-F]{1,2}(?:[:-][0-9a-fA-F]{1,2}){5})/
          );
          if (m) {
            const mac = normalizeMac(m[2]);
            if (
              mac &&
              mac !== "00:00:00:00:00:00" &&
              mac !== "FF:FF:FF:FF:FF:FF"
            ) {
              map.set(m[1], mac);
            }
          }
        }
      }
      resolve();
    });
  });

  return map;
}

async function reverseDnsWithTimeout(
  ip: string,
  timeoutMs = 500
): Promise<string | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const names = await Promise.race([
      dns.promises.reverse(ip),
      new Promise<string[]>((_, reject) => {
        timer = setTimeout(() => reject(new Error("DNS timeout")), timeoutMs);
      }),
    ]);
    return names && names.length > 0 ? names[0] : null;
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function scanSubnet(subnetId: number, blockIndex = 0) {
  const subnet = await prisma.subnet.findUnique({ where: { id: subnetId } });
  if (!subnet) throw new Error("Subred no encontrada");

  const parsed = parseCidr(subnet.cidr);
  if (!parsed) {
    throw new Error("Formato CIDR inválido (se admiten rangos /16 a /30)");
  }

  const block = getCidrBlockRange(parsed, blockIndex);
  const ips: string[] = [];
  for (let ipInt = block.blockStartInt; ipInt <= block.blockEndInt; ipInt++) {
    ips.push(uint32ToIp(ipInt));
  }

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

  // Marcar como caídos únicamente los equipos del bloque escaneado que dejaron de responder
  if (parsed.blockCount === 1) {
    await prisma.discoveredHost.updateMany({
      where: { subnetId, ipAddress: { notIn: [...aliveSet] } },
      data: { alive: false },
    });
  } else {
    const deadBlockIps = ips.filter((ip) => !aliveSet.has(ip));
    if (deadBlockIps.length > 0) {
      await prisma.discoveredHost.updateMany({
        where: { subnetId, ipAddress: { in: deadBlockIps } },
        data: { alive: false },
      });
    }
  }

  const upsertBatchSize = 25;
  for (let i = 0; i < aliveResults.length; i += upsertBatchSize) {
    const chunk = aliveResults.slice(i, i + upsertBatchSize);
    await Promise.all(
      chunk.map(async (r) => {
        const mac = arpMap.get(r.ip) || null;
        const [hostname, openPorts] = await Promise.all([
          reverseDnsWithTimeout(r.ip, 500),
          probeCommonPorts(r.ip),
        ]);
        const vendor = lookupMacVendor(mac);
        const fp = classifyDeviceFingerprint({ openPorts, vendor, hostname });

        return prisma.discoveredHost.upsert({
          where: { subnetId_ipAddress: { subnetId, ipAddress: r.ip } },
          update: {
            alive: true,
            latencyMs: r.latencyMs,
            lastSeenAt: now,
            openPorts,
            deviceType: fp.deviceType,
            ...(mac ? { macAddress: mac } : {}),
            ...(vendor ? { vendor } : {}),
            ...(hostname ? { hostname } : {}),
          },
          create: {
            subnetId,
            ipAddress: r.ip,
            macAddress: mac,
            vendor,
            deviceType: fp.deviceType,
            openPorts,
            hostname,
            latencyMs: r.latencyMs,
            alive: true,
            firstSeenAt: now,
            lastSeenAt: now,
          },
        });
      })
    );
  }

  await prisma.subnet.update({
    where: { id: subnetId },
    data: { lastScanAt: now },
  });

  const grid = await buildSubnetGrid(subnetId, undefined, block.blockIndex);
  if (grid && (grid.summary.conflictCount > 0 || grid.summary.rogueCount > 0)) {
    void notify("IP_CONFLICT_OR_ROGUE", {
      title: `🌐 Escaneo de red ${subnet.name} (${subnet.cidr} · ${subnet.site})`,
      body: `Equipos activos detectados: ${aliveResults.length}\nConflictos de IP duplicada: ${grid.summary.conflictCount}\nEquipos desconocidos (no inventariados): ${grid.summary.rogueCount}`,
      urlPath: "/red",
      dedupeKey: `ipam-scan:${subnetId}:${block.blockIndex}`,
      dedupeSeconds: 1800,
    });
  }

  return {
    scannedIps: ips.length,
    blockIndex: block.blockIndex,
    aliveCount: aliveResults.length,
    summary: grid?.summary,
    paginationBlocks: grid?.paginationBlocks,
  };
}
