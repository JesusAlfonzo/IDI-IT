import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@server/db/prisma";
import { createWithSequentialCode } from "@server/db/sequences";
import { requireAuth } from "@server/security/auth";
import { logAudit } from "@server/security/audit";
import { invalidateCache, DASHBOARD_CACHE_KEY } from "@server/db/redis";
import { collectRenewals } from "@server/jobs/renewals";
import { totalQuantity } from "@server/services/stock";
import { buildAnnualCostSummary } from "@server/services/finance";

const reportSchema = z.object({
  title: z.string().trim().min(3, "Título del informe requerido"),
  recipient: z.string().trim().min(2, "Destinatario requerido"),
  reportType: z
    .enum(["EJECUTIVO", "INVENTARIO", "MANTENIMIENTO", "INCIDENCIAS", "PERSONALIZADO"])
    .default("EJECUTIVO"),
  periodFrom: z.string().optional().nullable(),
  periodTo: z.string().optional().nullable(),
  summary: z.string().trim().min(5, "Resumen ejecutivo requerido"),
  bodyContent: z.string().trim().min(5, "Contenido del informe requerido"),
  recommendations: z.string().trim().optional().nullable(),
  includeMetrics: z.boolean().optional().default(true),
});

async function generateReportCode(offset = 0): Promise<string> {
  const year = new Date().getFullYear();
  const count = await prisma.report.count();
  let seq = count + 1 + offset;
  while (true) {
    const code = `INF-${year}-${String(seq).padStart(3, "0")}`;
    const exists = await prisma.report.findUnique({ where: { reportCode: code } });
    if (!exists) return code;
    seq++;
  }
}

export async function GET() {
  const { error } = await requireAuth();
  if (error) return error;

  const reports = await prisma.report.findMany({
    include: {
      author: { select: { id: true, name: true, role: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ reports });
}

export async function POST(req: NextRequest) {
  const { session, error } = await requireAuth(["ADMIN", "TECH"]);
  if (error) return error;

  try {
    const body = await req.json();
    const parsed = reportSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos" },
        { status: 400 }
      );
    }

    const d = parsed.data;

    let metricsSnapshot: Record<string, number> = {};
    if (d.includeMetrics) {
      const nowDate = new Date();
      const thirtyDaysAgo = new Date(nowDate.getTime() - 30 * 24 * 60 * 60 * 1000);
      const parsedFrom = d.periodFrom ? new Date(d.periodFrom) : null;
      const parsedTo = d.periodTo ? new Date(d.periodTo) : null;
      if (
        parsedTo &&
        !Number.isNaN(parsedTo.getTime()) &&
        d.periodTo &&
        d.periodTo.length <= 10
      ) {
        parsedTo.setUTCHours(23, 59, 59, 999);
      }
      const from =
        parsedFrom && !Number.isNaN(parsedFrom.getTime()) ? parsedFrom : thirtyDaysAgo;
      const to =
        parsedTo && !Number.isNaN(parsedTo.getTime()) ? parsedTo : nowDate;

      const [
        totalAssets,
        operationalAssets,
        maintenanceAssets,
        damagedAssets,
        openTickets,
        resolvedTickets,
        completedMaintenances,
        pendingMaintenances,
        closedWithSla,
        criticalChecks,
      ] = await Promise.all([
        prisma.asset.count(),
        prisma.asset.count({ where: { status: "OPERATIVO" } }),
        prisma.asset.count({ where: { status: "EN_MANTENIMIENTO" } }),
        prisma.asset.count({ where: { status: "DANADO" } }),
        prisma.ticket.count({ where: { status: { in: ["ABIERTO", "EN_PROGRESO"] } } }),
        prisma.ticket.count({ where: { status: { in: ["RESUELTO", "CERRADO"] } } }),
        prisma.maintenance.count({ where: { status: "COMPLETADO" } }),
        prisma.maintenance.count({
          where: { status: { in: ["PROGRAMADO", "EN_PROCESO"] } },
        }),
        prisma.ticket.findMany({
          where: {
            status: { in: ["RESUELTO", "CERRADO"] },
            resolvedAt: { gte: from, lte: to },
          },
          select: {
            createdAt: true,
            resolvedAt: true,
            resolutionDueAt: true,
            slaResolutionBreached: true,
          },
        }),
        prisma.monitorCheck.groupBy({
          by: ["up"],
          where: {
            checkedAt: { gte: from, lte: to },
            asset: { isCritical: true },
          },
          _count: { _all: true },
        }),
      ]);

      const slaEligible = closedWithSla.filter((t) => t.resolutionDueAt);
      const slaMet = slaEligible.filter(
        (t) =>
          !t.slaResolutionBreached &&
          t.resolvedAt &&
          t.resolutionDueAt &&
          t.resolvedAt <= t.resolutionDueAt
      ).length;
      const slaCompliancePct =
        slaEligible.length > 0 ? Math.round((slaMet / slaEligible.length) * 100) : 100;

      const avgResolutionMin =
        closedWithSla.length > 0
          ? Math.round(
              closedWithSla.reduce(
                (acc, t) =>
                  acc +
                  (t.resolvedAt
                    ? (t.resolvedAt.getTime() - t.createdAt.getTime()) / 60_000
                    : 0),
                0
              ) / closedWithSla.length
            )
          : 0;

      let totalCriticalChecks = 0;
      let upCriticalChecks = 0;
      for (const row of criticalChecks) {
        totalCriticalChecks += row._count._all;
        if (row.up) upCriticalChecks += row._count._all;
      }
      const criticalUptimePct =
        totalCriticalChecks > 0
          ? Math.round((upCriticalChecks / totalCriticalChecks) * 1000) / 10
          : 100;

      const in30d = new Date(nowDate.getTime() + 30 * 24 * 60 * 60 * 1000);
      const [renewals30, stockAll, costSummary] = await Promise.all([
        collectRenewals(nowDate, in30d, nowDate),
        prisma.stockItem.findMany({ where: { active: true }, include: { levels: true } }),
        buildAnnualCostSummary(nowDate.getFullYear()),
      ]);
      const lowStockCount = stockAll.filter(
        (it) => totalQuantity(it.levels) <= it.minStock
      ).length;

      metricsSnapshot = {
        totalAssets,
        operationalAssets,
        maintenanceAssets,
        damagedAssets,
        openTickets,
        resolvedTickets,
        completedMaintenances,
        pendingMaintenances,
        slaCompliancePct,
        avgResolutionMin,
        criticalUptimePct,
        renewals30d: renewals30.length,
        lowStockCount,
        annualCombinedUsd:
          costSummary.byType.total.combinedUsd ?? costSummary.byType.total.USD,
      };
    }

    const report = await createWithSequentialCode({
      lockName: "report:INF",
      generateCode: (offset) => generateReportCode(offset),
      createRecord: (reportCode) =>
        prisma.report.create({
          data: {
            reportCode,
            title: d.title,
            recipient: d.recipient,
            reportType: d.reportType,
            periodFrom: d.periodFrom ? new Date(d.periodFrom) : null,
            periodTo: d.periodTo ? new Date(d.periodTo) : null,
            summary: d.summary,
            bodyContent: d.bodyContent,
            recommendations: d.recommendations || null,
            metricsSnapshot,
            authorId: session.userId,
          },
          include: {
            author: { select: { id: true, name: true } },
          },
        }),
    });

    await logAudit({
      session,
      action: "CREATE",
      entity: "Report",
      entityId: report.id,
      entityLabel: `${report.reportCode} ${report.title}`,
      req,
    });

    await invalidateCache(DASHBOARD_CACHE_KEY);
    return NextResponse.json({ report }, { status: 201 });
  } catch (err) {
    console.error("Create report error:", err);
    return NextResponse.json(
      { error: "No se pudo guardar el informe." },
      { status: 500 }
    );
  }
}
