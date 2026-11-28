import { NextResponse } from "next/server";
import { prisma } from "@server/db/prisma";
import { logAudit } from "@server/security/audit";
import { invalidateCache, DASHBOARD_CACHE_KEY } from "@server/db/redis";
import {
  AppError,
  requireIntParam,
  withApiHandler,
} from "@/server/http/api-handler";

export const GET = withApiHandler<{ params: Promise<{ id: string }> }>(
  { name: "reports.id.get" },
  async ({ context }) => {
    const { id } = await context.params;
    const reportId = requireIntParam(id, "ID de informe");

    const report = await prisma.report.findUnique({
      where: { id: reportId },
      include: {
        author: { select: { id: true, name: true, email: true, role: true } },
      },
    });

    if (!report) {
      throw new AppError("Informe no encontrado", 404, "NOT_FOUND");
    }

    return NextResponse.json({ report });
  }
);

export const DELETE = withApiHandler<{ params: Promise<{ id: string }> }>(
  { name: "reports.id.delete", roles: ["ADMIN"] },
  async ({ req, context, session }) => {
    const { id } = await context.params;
    const reportId = requireIntParam(id, "ID de informe");

    const existing = await prisma.report.findUnique({ where: { id: reportId } });
    if (!existing) {
      throw new AppError("Informe no encontrado", 404, "NOT_FOUND");
    }

    await prisma.report.delete({ where: { id: reportId } });
    await logAudit({
      session,
      action: "DELETE",
      entity: "Report",
      entityId: reportId,
      entityLabel: `${existing.reportCode} ${existing.title}`,
      req,
    });
    await invalidateCache(DASHBOARD_CACHE_KEY);
    return NextResponse.json({ ok: true });
  }
);
