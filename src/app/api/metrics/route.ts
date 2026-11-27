import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { evaluateTicketSla } from "@/lib/sla";

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const days = Math.min(365, Math.max(7, Number(searchParams.get("days") || 30)));
  const now = new Date();
  const since = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
  const prevSince = new Date(since.getTime() - days * 24 * 60 * 60 * 1000);

  const [ticketsPeriod, ticketsPrev, criticalAssets, checksPeriod] = await Promise.all([
    prisma.ticket.findMany({
      where: { createdAt: { gte: since } },
      include: {
        asset: { select: { id: true, assetCode: true, name: true, category: true } },
      },
    }),
    prisma.ticket.findMany({
      where: {
        createdAt: { gte: prevSince, lt: since },
        status: { in: ["RESUELTO", "CERRADO"] },
      },
      select: { resolvedAt: true, resolutionDueAt: true, slaResolutionBreached: true },
    }),
    prisma.asset.findMany({
      where: { monitorEnabled: true, isCritical: true },
      select: { id: true, assetCode: true, name: true, hostState: true },
    }),
    prisma.monitorCheck.findMany({
      where: {
        checkedAt: { gte: since },
        asset: { isCritical: true },
      },
      select: { assetId: true, up: true },
    }),
  ]);

  const closed = ticketsPeriod.filter(
    (t) => t.status === "RESUELTO" || t.status === "CERRADO"
  );
  const slaEligible = closed.filter((t) => t.resolutionDueAt);
  const slaMet = slaEligible.filter(
    (t) =>
      !t.slaResolutionBreached &&
      t.resolvedAt &&
      t.resolutionDueAt &&
      t.resolvedAt <= t.resolutionDueAt
  ).length;
  const slaCompliancePct =
    slaEligible.length > 0 ? Math.round((slaMet / slaEligible.length) * 100) : 100;

  const prevEligible = ticketsPrev.filter((t) => t.resolutionDueAt);
  const prevMet = prevEligible.filter(
    (t) =>
      !t.slaResolutionBreached &&
      t.resolvedAt &&
      t.resolutionDueAt &&
      t.resolvedAt <= t.resolutionDueAt
  ).length;
  const prevSlaCompliancePct =
    prevEligible.length > 0 ? Math.round((prevMet / prevEligible.length) * 100) : null;

  // Promedios de respuesta y resolución por prioridad
  const priorities = ["CRITICA", "ALTA", "MEDIA", "BAJA"] as const;
  const byPriority = priorities.map((priority) => {
    const list = ticketsPeriod.filter((t) => t.priority === priority);
    const withResp = list.filter((t) => t.firstResponseAt);
    const withRes = list.filter((t) => t.resolvedAt);
    const avgResponseMin =
      withResp.length > 0
        ? Math.round(
            withResp.reduce(
              (acc, t) =>
                acc + (t.firstResponseAt!.getTime() - t.createdAt.getTime()) / 60_000,
              0
            ) / withResp.length
          )
        : 0;
    const avgResolutionMin =
      withRes.length > 0
        ? Math.round(
            withRes.reduce(
              (acc, t) =>
                acc + (t.resolvedAt!.getTime() - t.createdAt.getTime()) / 60_000,
              0
            ) / withRes.length
          )
        : 0;
    return {
      priority,
      total: list.length,
      avgResponseMin,
      avgResolutionMin,
    };
  });

  // Por departamento
  const deptCounts = new Map<string, number>();
  for (const t of ticketsPeriod) {
    const dep = t.departmentName?.trim() || "Sin especificar";
    deptCounts.set(dep, (deptCounts.get(dep) || 0) + 1);
  }
  const byDepartment = [...deptCounts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);

  // Por categoría de equipo
  const catCounts = new Map<string, number>();
  for (const t of ticketsPeriod) {
    const cat = t.asset?.category || "SIN_EQUIPO";
    catCounts.set(cat, (catCounts.get(cat) || 0) + 1);
  }
  const byCategory = [...catCounts.entries()]
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count);

  // Top 5 equipos con más fallas
  const assetFails = new Map<
    number,
    { id: number; assetCode: string; name: string; count: number }
  >();
  for (const t of ticketsPeriod) {
    if (!t.asset) continue;
    const cur = assetFails.get(t.asset.id) || {
      id: t.asset.id,
      assetCode: t.asset.assetCode,
      name: t.asset.name,
      count: 0,
    };
    cur.count++;
    assetFails.set(t.asset.id, cur);
  }
  const topFailingAssets = [...assetFails.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  // Disponibilidad de equipos críticos
  const checkMap = new Map<number, { total: number; up: number }>();
  for (const c of checksPeriod) {
    const s = checkMap.get(c.assetId) || { total: 0, up: 0 };
    s.total++;
    if (c.up) s.up++;
    checkMap.set(c.assetId, s);
  }
  const criticalUptime = criticalAssets.map((a) => {
    const s = checkMap.get(a.id);
    return {
      ...a,
      uptimePct:
        s && s.total > 0 ? Math.round((s.up / s.total) * 1000) / 10 : null,
      checks: s?.total || 0,
    };
  });

  // Resumen de tickets abiertos ahora
  const openNow = ticketsPeriod.filter(
    (t) => t.status === "ABIERTO" || t.status === "EN_PROGRESO"
  );
  let openOverdue = 0;
  let openAtRisk = 0;
  for (const t of openNow) {
    const ev = evaluateTicketSla(t, now);
    if (ev.state === "VENCIDO") openOverdue++;
    else if (ev.state === "EN_RIESGO") openAtRisk++;
  }

  const allWithResp = ticketsPeriod.filter((t) => t.firstResponseAt);
  const overallAvgResponseMin =
    allWithResp.length > 0
      ? Math.round(
          allWithResp.reduce(
            (acc, t) =>
              acc + (t.firstResponseAt!.getTime() - t.createdAt.getTime()) / 60_000,
            0
          ) / allWithResp.length
        )
      : 0;
  const overallAvgResolutionMin =
    closed.length > 0
      ? Math.round(
          closed.reduce(
            (acc, t) =>
              acc +
              (t.resolvedAt
                ? (t.resolvedAt.getTime() - t.createdAt.getTime()) / 60_000
                : 0),
            0
          ) / closed.length
        )
      : 0;

  return NextResponse.json({
    days,
    summary: {
      totalTickets: ticketsPeriod.length,
      closedTickets: closed.length,
      openOverdue,
      openAtRisk,
      slaCompliancePct,
      prevSlaCompliancePct,
      overallAvgResponseMin,
      overallAvgResolutionMin,
    },
    byPriority,
    byDepartment,
    byCategory,
    topFailingAssets,
    criticalUptime,
  });
}
