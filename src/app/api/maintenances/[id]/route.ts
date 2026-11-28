import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@server/db/prisma";
import { requireAuth } from "@server/security/auth";
import { logAudit } from "@server/security/audit";
import { invalidateCache, DASHBOARD_CACHE_KEY } from "@server/db/redis";

const updateSchema = z.object({
  status: z.enum(["PROGRAMADO", "EN_PROCESO", "COMPLETADO"]).optional(),
  completedDate: z.string().optional().nullable(),
  nextDueDate: z.string().optional().nullable(),
  description: z.string().trim().min(3).optional(),
  partsReplaced: z.string().trim().optional().nullable(),
  cost: z.coerce.number().nonnegative().optional().nullable(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireAuth(["ADMIN", "TECH"]);
  if (error) return error;

  const { id } = await context.params;
  const maintId = Number(id);
  if (Number.isNaN(maintId)) {
    return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  }

  try {
    const before = await prisma.maintenance.findUnique({ where: { id: maintId } });
    if (!before) {
      return NextResponse.json({ error: "Mantenimiento no encontrado" }, { status: 404 });
    }
    const body = await req.json();
    const parsed = updateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const data: Record<string, unknown> = {};
    if (d.status !== undefined) {
      data.status = d.status;
      if (d.status === "COMPLETADO" && !d.completedDate) {
        data.completedDate = new Date();
      }
    }
    if (d.completedDate !== undefined)
      data.completedDate = d.completedDate ? new Date(d.completedDate) : null;
    if (d.nextDueDate !== undefined)
      data.nextDueDate = d.nextDueDate ? new Date(d.nextDueDate) : null;
    if (d.description !== undefined) data.description = d.description;
    if (d.partsReplaced !== undefined) data.partsReplaced = d.partsReplaced || null;
    if (d.cost !== undefined) data.cost = d.cost ?? null;

    const maintenance = await prisma.maintenance.update({
      where: { id: maintId },
      data,
    });

    if (d.status === "EN_PROCESO") {
      await prisma.asset.update({
        where: { id: maintenance.assetId },
        data: { status: "EN_MANTENIMIENTO" },
      });
    } else if (d.status === "COMPLETADO") {
      await prisma.asset.update({
        where: { id: maintenance.assetId },
        data: { status: "OPERATIVO" },
      });
    }

    await logAudit({
      session,
      action: d.status !== undefined && d.status !== before.status ? "STATUS_CHANGE" : "UPDATE",
      entity: "Maintenance",
      entityId: maintenance.id,
      entityLabel: `${maintenance.type} (Equipo #${maintenance.assetId})`,
      before: { status: before.status, description: before.description, cost: before.cost },
      after: { status: maintenance.status, description: maintenance.description, cost: maintenance.cost },
      req,
    });

    await invalidateCache(DASHBOARD_CACHE_KEY);
    return NextResponse.json({ maintenance });
  } catch {
    return NextResponse.json(
      { error: "No se pudo actualizar el mantenimiento." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireAuth(["ADMIN"]);
  if (error) return error;

  const { id } = await context.params;
  const maintId = Number(id);
  if (Number.isNaN(maintId)) {
    return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  }

  const existing = await prisma.maintenance.findUnique({ where: { id: maintId } });
  await prisma.maintenance.delete({ where: { id: maintId } });
  if (existing) {
    await logAudit({
      session,
      action: "DELETE",
      entity: "Maintenance",
      entityId: maintId,
      entityLabel: `${existing.type} (Equipo #${existing.assetId})`,
      req,
    });
  }
  await invalidateCache(DASHBOARD_CACHE_KEY);
  return NextResponse.json({ ok: true });
}
