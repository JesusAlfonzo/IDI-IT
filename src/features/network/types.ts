export interface SubnetSummary {
  id: number;
  name: string;
  cidr: string;
  vlanId: number | null;
  gateway: string | null;
  dhcpStart: string | null;
  dhcpEnd: string | null;
  lastScanAt: string | null;
  summary: {
    usedCount: number;
    freeCount: number;
    conflictCount: number;
    rogueCount: number;
  };
}

export interface IpCell {
  ip: string;
  octet: number;
  state:
    | "GATEWAY"
    | "CONFLICT"
    | "ASSIGNED"
    | "RESERVED"
    | "ROGUE"
    | "DHCP_POOL"
    | "FREE";
  assets: {
    id: number;
    assetCode: string;
    name: string;
    category: string;
    hostState: string;
  }[];
  reservation?: { id: number; label: string; macAddress: string | null } | null;
  discovered?: {
    macAddress: string | null;
    hostname: string | null;
    latencyMs: number | null;
    lastSeenAt: string;
  } | null;
}

export interface TopoNode {
  id: number;
  assetCode: string;
  name: string;
  category: string;
  subcategory: string;
  ipAddress: string | null;
  hostState: "UP" | "DOWN" | "UNKNOWN";
  lastLatencyMs: number | null;
  parentAssetId: number | null;
  uplinkPort: string | null;
}

export interface MonitoredHost {
  id: number;
  assetCode: string;
  name: string;
  category: string;
  subcategory: string;
  location: string | null;
  effectiveHost: string;
  monitorMethod: "PING" | "TCP" | "HTTP";
  monitorPort: number | null;
  isCritical: boolean;
  hostState: "UP" | "DOWN" | "UNKNOWN";
  lastSeenAt: string | null;
  lastLatencyMs: number | null;
  stateChangedAt: string | null;
  uptime24h: number | null;
  uptime7d: number | null;
}

export interface AssetCandidate {
  id: number;
  assetCode: string;
  name: string;
  category: string;
  monitorEnabled: boolean;
  monitorHost: string | null;
  specs: Record<string, string>;
}

export interface HistoryCheck {
  up: boolean;
  latencyMs: number | null;
  checkedAt: string;
}

export interface HistorySummary {
  uptimePct: number | null;
  avgLatencyMs: number | null;
}

export const CELL_COLORS: Record<IpCell["state"], string> = {
  GATEWAY:
    "bg-emerald-600 text-white font-semibold border border-emerald-700/30",
  CONFLICT:
    "bg-rose-600 text-white font-semibold animate-pulse border border-rose-700/30",
  ASSIGNED:
    "bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-900 font-semibold border border-border",
  RESERVED:
    "bg-sky-600 text-white font-semibold border border-sky-700/30",
  ROGUE:
    "bg-amber-500 text-white font-semibold border border-amber-600/30",
  DHCP_POOL:
    "bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/25",
  FREE: "bg-muted/50 text-muted-foreground hover:bg-accent border border-border/60",
};

export function timeAgoES(iso: string | null): string {
  if (!iso) return "Sin datos";
  const diffMin = Math.max(
    0,
    Math.round((Date.now() - new Date(iso).getTime()) / 60_000)
  );
  if (diffMin < 1) return "hace segundos";
  if (diffMin < 60) return `hace ${diffMin} min`;
  const h = Math.floor(diffMin / 60);
  if (h < 24) return `hace ${h} h ${diffMin % 60} m`;
  return `hace ${Math.floor(h / 24)} d`;
}
