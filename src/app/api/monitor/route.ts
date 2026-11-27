import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";

export async function GET() {
  const { error } = await requireAuth();
  if (error) return error;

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
  const checks7d =
    ids.length > 0
      ? await prisma.monitorCheck.findMany({
          where: { assetId: { in: ids }, checkedAt: { gte: ago7d } },
          select: { assetId: true, up: true, checkedAt: true },
        })
      : [];

  const statsMap = new Map<
    number,
    { total24: number; up24: number; total7: number; up7: number }
  >();

  for (const c of checks7d) {
    const s = statsMap.get(c.assetId) || { total24: 0, up24: 0, total7: 0, up7: 0 };
    s.total7++;
    if (c.up) s.up7++;
    if (c.checkedAt >= ago24h) {
      s.total24++;
      if (c.up) s.up24++;
    }
    statsMap.set(c.assetId, s);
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
    };
  });

  return NextResponse.json({ hosts });
}
