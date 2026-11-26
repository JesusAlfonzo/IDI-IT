import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { invalidateCache, DASHBOARD_CACHE_KEY } from "@/lib/redis";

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

async function generateReportCode(): Promise<string> {
  const year = new Date().getFullYear();
  const count = await prisma.report.count();
  let seq = count + 1;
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
        { error: parsed.error.errors[0]?.message || "Datos inválidos" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const reportCode = await generateReportCode();

    let metricsSnapshot: Record<string, number> = {};
    if (d.includeMetrics) {
      const [
        totalAssets,
        operationalAssets,
        maintenanceAssets,
        damagedAssets,
        openTickets,
        resolvedTickets,
        completedMaintenances,
        pendingMaintenances,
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
      ]);

      metricsSnapshot = {
        totalAssets,
        operationalAssets,
        maintenanceAssets,
        damagedAssets,
        openTickets,
        resolvedTickets,
        completedMaintenances,
        pendingMaintenances,
      };
    }

    const report = await prisma.report.create({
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
