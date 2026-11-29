import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@server/db/prisma";
import { requireAuth } from "@server/security/auth";
import { logAudit } from "@server/security/audit";
import { invalidateCache, DASHBOARD_CACHE_KEY } from "@server/db/redis";
import {
  clampRecurrenceDays,
  computeNextMaintenanceDate,
  normalizeChecklist,
} from "@server/services/lifecycle";

const checklistItemSchema = z.object({
  label: z.string().trim().min(1),
  done: z.boolean().default(false),
});

const updateSchema = z.object({
  status: z.enum(["PROGRAMADO", "EN_PROCESO", "COMPLETADO"]).optional(),
  completedDate: z.string().optional().nullable(),
  nextDueDate: z.string().optional().nullable(),
  recurrenceDays: z.preprocess(
    (v) => (v === "" || v === null ? null : v === undefined ? undefined : Number(v)),
    z.number().nullable().optional()
  ),
  checklist: z.array(checklistItemSchema).optional().nullable(),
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
    const data: Prisma.MaintenanceUpdateInput = {};
    let resolvedCompletedDate: Date | null | undefined;
    if (d.status !== undefined) {
      data.status = d.status;
      if (d.status === "COMPLETADO" && !d.completedDate) {
        resolvedCompletedDate = new Date();
        data.completedDate = resolvedCompletedDate;
      }
    }
    if (d.completedDate !== undefined) {
      resolvedCompletedDate = d.completedDate ? new Date(d.completedDate) : null;
      data.completedDate = resolvedCompletedDate;
    }

    const effectiveRecurrence =
      d.recurrenceDays !== undefined
        ? clampRecurrenceDays(d.recurrenceDays)
        : before.recurrenceDays;
    if (d.recurrenceDays !== undefined) {
      data.recurrenceDays = effectiveRecurrence;
    }

    if (d.nextDueDate !== undefined && d.nextDueDate !== null && d.nextDueDate !== "") {
      data.nextDueDate = new Date(d.nextDueDate);
    } else if (
      effectiveRecurrence &&
      effectiveRecurrence > 0 &&
      (!before.nextDueDate ||
        d.recurrenceDays !== undefined ||
        (d.status === "COMPLETADO" && before.status !== "COMPLETADO"))
    ) {
      const baseDate =
        resolvedCompletedDate ?? before.completedDate ?? before.scheduledDate;
      data.nextDueDate = computeNextMaintenanceDate(baseDate, effectiveRecurrence);
    } else if (d.nextDueDate === null || d.nextDueDate === "") {
      data.nextDueDate = null;
    }

    if (d.checklist !== undefined) {
      data.checklist =
        d.checklist === null
          ? Prisma.DbNull
          : (normalizeChecklist(d.checklist) as unknown as Prisma.InputJsonValue);
    }
    if (d.description !== undefined) data.description = d.description;
    if (d.partsReplaced !== undefined) data.partsReplaced = d.partsReplaced || null;
    if (d.cost !== undefined) data.cost = d.cost ?? null;

    const txResult = await prisma.$transaction(async (tx) => {
      const current = await tx.maintenance.findUnique({
        where: { id: maintId },
        include: { asset: { select: { id: true, status: true } } },
      });
      if (!current) {
        return null;
      }

      const updated = await tx.maintenance.update({
        where: { id: maintId },
        data,
      });

      if (d.status === "EN_PROCESO" && current.asset.status !== "DADO_DE_BAJA") {
        await tx.asset.update({
          where: { id: updated.assetId },
          data: { status: "EN_MANTENIMIENTO" },
        });
      } else if (
        d.status === "COMPLETADO" &&
        current.asset.status !== "DADO_DE_BAJA" &&
        current.asset.status !== "DANADO"
      ) {
        const otherInProgress = await tx.maintenance.count({
          where: {
            assetId: updated.assetId,
            status: "EN_PROCESO",
            id: { not: maintId },
          },
        });
        if (otherInProgress === 0) {
          await tx.asset.update({
            where: { id: updated.assetId },
            data: { status: "OPERATIVO" },
          });
        }
      }

      let spawnedNextId: number | null = null;
      if (
        current.status !== "COMPLETADO" &&
        updated.status === "COMPLETADO" &&
        updated.recurrenceDays &&
        updated.recurrenceDays > 0
      ) {
        const existingOpen = await tx.maintenance.findFirst({
          where: {
            assetId: updated.assetId,
            status: { in: ["PROGRAMADO", "EN_PROCESO"] },
            type: updated.type,
            id: { not: updated.id },
          },
          select: { id: true },
        });
        if (!existingOpen) {
          const doneAt = updated.completedDate ?? new Date();
          const nextScheduled = computeNextMaintenanceDate(
            doneAt,
            updated.recurrenceDays
          );
          const nextFollowingDue = computeNextMaintenanceDate(
            doneAt,
            updated.recurrenceDays * 2
          );
          const prevChecklist = normalizeChecklist(updated.checklist);
          const resetChecklist = prevChecklist.map((item) => ({
            label: item.label,
            done: false,
          }));

          const spawned = await tx.maintenance.create({
            data: {
              assetId: updated.assetId,
              technicianId: updated.technicianId,
              type: updated.type,
              status: "PROGRAMADO",
              scheduledDate: nextScheduled,
              nextDueDate: nextFollowingDue,
              recurrenceDays: updated.recurrenceDays,
              ...(prevChecklist.length > 0
                ? {
                    checklist: resetChecklist as unknown as Prisma.InputJsonValue,
                  }
                : {}),
              description: updated.description,
              currency: updated.currency,
            },
            select: { id: true },
          });
          spawnedNextId = spawned.id;
        }
      }

      return { maintenance: updated, spawnedNextId };
    });

    if (!txResult) {
      return NextResponse.json({ error: "Mantenimiento no encontrado" }, { status: 404 });
    }

    const { maintenance, spawnedNextId } = txResult;

    await logAudit({
      session,
      action: d.status !== undefined && d.status !== before.status ? "STATUS_CHANGE" : "UPDATE",
      entity: "Maintenance",
      entityId: maintenance.id,
      entityLabel: `${maintenance.type} (Equipo #${maintenance.assetId})`,
      before: { status: before.status, description: before.description, cost: before.cost },
      after: {
        status: maintenance.status,
        description: maintenance.description,
        cost: maintenance.cost,
        spawnedNextId,
      },
      req,
    });

    await invalidateCache(DASHBOARD_CACHE_KEY);
    return NextResponse.json({ maintenance, spawnedNextId });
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

  const existing = await prisma.maintenance.findUnique({
    where: { id: maintId },
    include: { asset: { select: { id: true, status: true } } },
  });
  if (!existing) {
    return NextResponse.json(
      { error: "Mantenimiento no encontrado" },
      { status: 404 }
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.maintenance.delete({ where: { id: maintId } });

    if (existing.status === "EN_PROCESO" && existing.asset.status !== "DADO_DE_BAJA") {
      const remainingInProgress = await tx.maintenance.count({
        where: {
          assetId: existing.assetId,
          status: "EN_PROCESO",
        },
      });
      if (remainingInProgress === 0) {
        await tx.asset.update({
          where: { id: existing.assetId },
          data: { status: "OPERATIVO" },
        });
      }
    }
  });

  await logAudit({
    session,
    action: "DELETE",
    entity: "Maintenance",
    entityId: maintId,
    entityLabel: `${existing.type} (Equipo #${existing.assetId})`,
    req,
  });

  await invalidateCache(DASHBOARD_CACHE_KEY);
  return NextResponse.json({ ok: true });
}
