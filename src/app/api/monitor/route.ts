import { NextResponse } from "next/server";
import { prisma } from "@server/db/prisma";
import { withApiHandler } from "@/server/http/api-handler";

export const GET = withApiHandler({ name: "monitor.get" }, async () => {
  const now = new Date();
  const ago24h = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const ago7d = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

  const assets = await prisma.asset.findMany({
    where: {
      monitorEnabled: true,
      status: { not: "DADO_DE_BAJA" },
    },
    select: {
      id: true,
      assetCode: true,
      name: true,
      category: true,
      subcategory: true,
      location: true,
      specs: true,
      monitorHost: true,
      monitorMethod: true,
      monitorPort: true,
      isCritical: true,
      hostState: true,
      lastSeenAt: true,
      lastLatencyMs: true,
      stateChangedAt: true,
      consecutiveFails: true,
    },
    orderBy: [{ hostState: "asc" }, { isCritical: "desc" }, { assetCode: "asc" }],
  });

  const ids = assets.map((a) => a.id);
  const [grouped24h, grouped7d] =
    ids.length > 0
      ? await Promise.all([
          prisma.monitorCheck.groupBy({
            by: ["assetId", "up"],
            where: { assetId: { in: ids }, checkedAt: { gte: ago24h } },
            _count: { _all: true },
          }),
          prisma.monitorCheck.groupBy({
            by: ["assetId", "up"],
            where: { assetId: { in: ids }, checkedAt: { gte: ago7d } },
            _count: { _all: true },
            _avg: { latencyMs: true },
          }),
        ])
      : [[], []];

  const statsMap = new Map<
    number,
    {
      total24: number;
      up24: number;
      total7: number;
      up7: number;
      avgLatencyMs: number | null;
    }
  >();

  for (const row of grouped7d) {
    const s = statsMap.get(row.assetId) || {
      total24: 0,
      up24: 0,
      total7: 0,
      up7: 0,
      avgLatencyMs: null,
    };
    s.total7 += row._count._all;
    if (row.up) {
      s.up7 += row._count._all;
      if (row._avg.latencyMs != null) {
        s.avgLatencyMs = Math.round(row._avg.latencyMs);
      }
    }
    statsMap.set(row.assetId, s);
  }

  for (const row of grouped24h) {
    const s = statsMap.get(row.assetId) || {
      total24: 0,
      up24: 0,
      total7: 0,
      up7: 0,
      avgLatencyMs: null,
    };
    s.total24 += row._count._all;
    if (row.up) s.up24 += row._count._all;
    statsMap.set(row.assetId, s);
  }

  const hosts = assets.map((a) => {
    const s = statsMap.get(a.id);
    const specs = (a.specs || {}) as Record<string, string>;
    return {
      ...a,
      effectiveHost: a.monitorHost || specs.ipAddress || "",
      uptime24h:
        s && s.total24 > 0 ? Math.round((s.up24 / s.total24) * 1000) / 10 : null,
      uptime7d:
        s && s.total7 > 0 ? Math.round((s.up7 / s.total7) * 1000) / 10 : null,
      avgLatencyMs: s?.avgLatencyMs ?? null,
    };
  });

  return NextResponse.json({ hosts });
});
