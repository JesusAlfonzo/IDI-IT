import { NextResponse } from "next/server";
import { prisma } from "@server/db/prisma";
import { redis, getCachedJson, setCachedJson, DASHBOARD_CACHE_KEY } from "@server/db/redis";
import { requireAuth } from "@server/security/auth";
import { evaluateTicketSla } from "@server/services/sla";
import { collectRenewals } from "@server/jobs/renewals";
import { totalQuantity } from "@server/services/stock";
import { buildAnnualCostSummary } from "@server/services/finance";

let inflightDashboard: Promise<Record<string, unknown>> | null = null;

function shapeForRole(
  payload: Record<string, unknown>,
  role: string
): Record<string, unknown> {
  if (role !== "TECH") return payload;
  const kpis = (payload.kpis as Record<string, unknown> | undefined) ?? {};
  return {
    ...payload,
    kpis: {
      ...kpis,
      annualCombinedUsd: 0,
      annualLocalBs: 0,
    },
  };
}

async function computeDashboardPayload(): Promise<Record<string, unknown>> {
  const now = new Date();
  const in15Days = new Date(now.getTime() + 15 * 24 * 60 * 60 * 1000);
  const in30Days = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);

  const [
    totalAssets,
    byCategoryRaw,
    byStatusRaw,
    openTicketsList,
    closedThisMonth,
    criticalTickets,
    upcomingMaintenances,
    todayMaintenancesCount,
    expiringWarranties,
    recentTickets,
    totalReports,
    downAssets,
    monitoredCount,
    renewals30d,
    stockItemsAll,
    annualCostSummary,
    agentActiveCount,
    kbCount,
  ] = await Promise.all([
    prisma.asset.count(),
    prisma.asset.groupBy({ by: ["category"], _count: { id: true } }),
    prisma.asset.groupBy({ by: ["status"], _count: { id: true } }),
    prisma.ticket.findMany({
      where: { status: { in: ["ABIERTO", "EN_PROGRESO"] } },
      select: {
        id: true,
        ticketCode: true,
        title: true,
        status: true,
        priority: true,
        createdAt: true,
        resolvedAt: true,
        resolutionDueAt: true,
        slaResolutionBreached: true,
      },
    }),
    prisma.ticket.findMany({
      where: {
        status: { in: ["RESUELTO", "CERRADO"] },
        resolvedAt: { gte: startOfMonth },
        resolutionDueAt: { not: null },
      },
      select: { resolvedAt: true, resolutionDueAt: true, slaResolutionBreached: true },
    }),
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
    prisma.maintenance.count({
      where: {
        status: { in: ["PROGRAMADO", "EN_PROCESO"] },
        scheduledDate: { lte: endOfToday },
      },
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
    prisma.asset.findMany({
      where: { monitorEnabled: true, hostState: "DOWN" },
      select: {
        id: true,
        assetCode: true,
        name: true,
        monitorHost: true,
        isCritical: true,
        stateChangedAt: true,
      },
    }),
    prisma.asset.count({ where: { monitorEnabled: true } }),
    collectRenewals(now, in30Days, now),
    prisma.stockItem.findMany({
      where: { active: true },
      include: { levels: true },
    }),
    buildAnnualCostSummary(now.getFullYear()),
    prisma.asset.count({ where: { agentLastSeenAt: { not: null } } }),
    prisma.kbArticle.count(),
  ]);

  const lowStockCount = stockItemsAll.filter(
    (it) => totalQuantity(it.levels) <= it.minStock
  ).length;

  let slaOverdue = 0;
  let slaAtRisk = 0;
  for (const t of openTicketsList) {
    const ev = evaluateTicketSla(t, now);
    if (ev.state === "VENCIDO") slaOverdue++;
    else if (ev.state === "EN_RIESGO") slaAtRisk++;
  }

  const slaMetMonth = closedThisMonth.filter(
    (t) =>
      !t.slaResolutionBreached &&
      t.resolvedAt &&
      t.resolutionDueAt &&
      t.resolvedAt <= t.resolutionDueAt
  ).length;
  const slaComplianceMonth =
    closedThisMonth.length > 0
      ? Math.round((slaMetMonth / closedThisMonth.length) * 100)
      : 100;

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
      openTickets: openTicketsList.length,
      upcomingMaintenances: upcomingMaintenances.length,
      todayMaintenances: todayMaintenancesCount,
      expiringWarranties: expiringWarranties.length,
      totalReports,
      downAssets: downAssets.length,
      monitoredAssets: monitoredCount,
      slaOverdue,
      slaAtRisk,
      slaComplianceMonth,
      renewals30d: renewals30d.length,
      lowStockCount,
      annualCombinedUsd: annualCostSummary.byType.total.combinedUsd ?? annualCostSummary.byType.total.USD,
      annualLocalBs: annualCostSummary.byType.total.local,
      localCurrency: annualCostSummary.finance.localCurrency,
      agentActiveCount,
      kbCount,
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
      downAssets,
    },
    recentTickets: recentTickets.map((t) => ({
      ...t,
      sla: evaluateTicketSla(t, now),
    })),
    infrastructure: {
      postgres: "online",
      redis: redisStatus,
    },
    generatedAt: new Date().toISOString(),
  };

  await setCachedJson(DASHBOARD_CACHE_KEY, payload, 30);
  return payload;
}

export async function GET() {
  const { session, error } = await requireAuth();
  if (error) return error;

  const cached = await getCachedJson<Record<string, unknown>>(DASHBOARD_CACHE_KEY);
  if (cached) {
    return NextResponse.json({
      ...shapeForRole(cached, session.role),
      cached: true,
    });
  }

  if (!inflightDashboard) {
    inflightDashboard = computeDashboardPayload().finally(() => {
      inflightDashboard = null;
    });
  }

  const payload = await inflightDashboard;
  return NextResponse.json({
    ...shapeForRole(payload, session.role),
    cached: false,
  });
}
