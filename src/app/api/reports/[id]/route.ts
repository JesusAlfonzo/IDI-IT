import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { invalidateCache, DASHBOARD_CACHE_KEY } from "@/lib/redis";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { error } = await requireAuth();
  if (error) return error;

  const { id } = await context.params;
  const reportId = Number(id);
  if (Number.isNaN(reportId)) {
    return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  }

  const report = await prisma.report.findUnique({
    where: { id: reportId },
    include: {
      author: { select: { id: true, name: true, email: true, role: true } },
    },
  });

  if (!report) {
    return NextResponse.json({ error: "Informe no encontrado" }, { status: 404 });
  }

  return NextResponse.json({ report });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireAuth(["ADMIN"]);
  if (error) return error;

  const { id } = await context.params;
  const reportId = Number(id);
  if (Number.isNaN(reportId)) {
    return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  }

  const existing = await prisma.report.findUnique({ where: { id: reportId } });
  await prisma.report.delete({ where: { id: reportId } });
  if (existing) {
    await logAudit({
      session,
      action: "DELETE",
      entity: "Report",
      entityId: reportId,
      entityLabel: `${existing.reportCode} ${existing.title}`,
      req,
    });
  }
  await invalidateCache(DASHBOARD_CACHE_KEY);
  return NextResponse.json({ ok: true });
}
