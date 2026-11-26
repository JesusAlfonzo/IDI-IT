import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { redis, getCachedJson, setCachedJson, DASHBOARD_CACHE_KEY } from "@/lib/redis";
import { requireAuth } from "@/lib/auth";

export async function GET() {
  const { error } = await requireAuth();
  if (error) return error;

  const cached = await getCachedJson<Record<string, unknown>>(DASHBOARD_CACHE_KEY);
  if (cached) {
    return NextResponse.json({ ...cached, cached: true });
  }

  const now = new Date();
  const in15Days = new Date(now.getTime() + 15 * 24 * 60 * 60 * 1000);
  const in30Days = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

  const [
    totalAssets,
    byCategoryRaw,
    byStatusRaw,
    openTicketsCount,
    criticalTickets,
    upcomingMaintenances,
    expiringWarranties,
    recentTickets,
    totalReports,
  ] = await Promise.all([
    prisma.asset.count(),
    prisma.asset.groupBy({ by: ["category"], _count: { id: true } }),
    prisma.asset.groupBy({ by: ["status"], _count: { id: true } }),
    prisma.ticket.count({ where: { status: { in: ["ABIERTO", "EN_PROGRESO"] } } }),
    prisma.ticket.findMany({
      where: {
        status: { in: ["ABIERTO", "EN_PROGRESO"] },
        priority: { in: ["CRITICA", "ALTA"] },
      },
      include: { asset: { select: { id: true, assetCode: true, name: true } } },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    prisma.maintenance.findMany({
      where: {
        status: { in: ["PROGRAMADO", "EN_PROCESO"] },
        scheduledDate: { lte: in15Days },
      },
      include: {
        asset: { select: { id: true, assetCode: true, name: true, category: true } },
        technician: { select: { id: true, name: true } },
      },
      orderBy: { scheduledDate: "asc" },
      take: 10,
    }),
    prisma.asset.findMany({
      where: {
        status: { not: "DADO_DE_BAJA" },
        warrantyExpiry: { not: null, lte: in30Days },
      },
      select: {
        id: true,
        assetCode: true,
        name: true,
        category: true,
        warrantyExpiry: true,
      },
      orderBy: { warrantyExpiry: "asc" },
      take: 10,
    }),
    prisma.ticket.findMany({
      include: {
        asset: { select: { id: true, assetCode: true, name: true } },
        assignedTo: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    prisma.report.count(),
  ]);

  const statusMap: Record<string, number> = {};
  for (const row of byStatusRaw) statusMap[row.status] = row._count.id;

  let redisStatus = "offline";
  try {
    const pong = await redis.ping();
    if (pong === "PONG") redisStatus = "online";
  } catch {
    redisStatus = "offline";
  }

  const payload = {
    kpis: {
      totalAssets,
      operationalAssets: statusMap["OPERATIVO"] || 0,
      maintenanceAssets: statusMap["EN_MANTENIMIENTO"] || 0,
      damagedAssets: statusMap["DANADO"] || 0,
      storageAssets: statusMap["EN_ALMACEN"] || 0,
      openTickets: openTicketsCount,
      upcomingMaintenances: upcomingMaintenances.length,
      expiringWarranties: expiringWarranties.length,
      totalReports,
    },
    byCategory: byCategoryRaw.map((r) => ({
      category: r.category,
      count: r._count.id,
    })),
    byStatus: byStatusRaw.map((r) => ({
      status: r.status,
      count: r._count.id,
    })),
    alerts: {
      upcomingMaintenances,
      expiringWarranties,
      criticalTickets,
    },
    recentTickets,
    infrastructure: {
      postgres: "online",
      redis: redisStatus,
    },
    generatedAt: new Date().toISOString(),
  };

  await setCachedJson(DASHBOARD_CACHE_KEY, payload, 60);
  return NextResponse.json({ ...payload, cached: false });
}
