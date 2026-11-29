import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@server/db/prisma";
import { requireAuth } from "@server/security/auth";
import { logAudit } from "@server/security/audit";
import { registerMovement } from "@server/services/stock";
import { invalidateCache, DASHBOARD_CACHE_KEY } from "@server/db/redis";
import { AppError, parseOptionalDate, parseRequiredDate } from "@/server/http/api-handler";
import {
  buildPaginationMeta,
  parseOptionalPagination,
} from "@/shared/schemas/pagination";
import {
  clampRecurrenceDays,
  computeNextMaintenanceDate,
  normalizeChecklist,
} from "@server/services/lifecycle";
import { Prisma, type MaintenanceStatus, type MaintenanceType } from "@prisma/client";

const checklistItemSchema = z.object({
  label: z.string().trim().min(1),
  done: z.boolean().default(false),
});

const maintenanceSchema = z.object({
  assetId: z.coerce.number().int().positive("Selecciona un equipo"),
  technicianId: z.coerce.number().int().positive().optional().nullable(),
  type: z.enum(["PREVENTIVO", "CORRECTIVO", "ACTUALIZACION", "LIMPIEZA", "RESPALDO"]),
  status: z.enum(["PROGRAMADO", "EN_PROCESO", "COMPLETADO"]).default("PROGRAMADO"),
  scheduledDate: z.string().min(1, "Fecha programada requerida"),
  completedDate: z.string().optional().nullable(),
  nextDueDate: z.string().optional().nullable(),
  recurrenceDays: z.preprocess(
    (v) => (v === "" || v === null ? null : v === undefined ? undefined : Number(v)),
    z.number().nullable().optional()
  ),
  checklist: z.array(checklistItemSchema).optional().nullable(),
  description: z.string().trim().min(3, "Describe el mantenimiento"),
  partsReplaced: z.string().trim().optional().nullable(),
  cost: z.coerce.number().nonnegative().optional().nullable(),
  currency: z.enum(["USD", "Bs"]).optional().default("USD"),
  stockUsed: z
    .array(
      z.object({
        itemId: z.coerce.number().int().positive(),
        locationId: z.coerce.number().int().positive(),
        quantity: z.coerce.number().int().positive(),
      })
    )
    .optional(),
});

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status") as MaintenanceStatus | null;
  const type = searchParams.get("type") as MaintenanceType | null;
  const assetId = searchParams.get("assetId");

  const where: Prisma.MaintenanceWhereInput = {};
  if (status && status !== ("ALL" as unknown as MaintenanceStatus)) where.status = status;
  if (type && type !== ("ALL" as unknown as MaintenanceType)) where.type = type;
  if (assetId) {
    const idNum = Number(assetId);
    if (!Number.isNaN(idNum)) where.assetId = idNum;
  }

  const pag = parseOptionalPagination(searchParams, 25, 100);
  const include = {
    asset: {
      select: { id: true, assetCode: true, name: true, category: true, serialNumber: true },
    },
    technician: { select: { id: true, name: true } },
  } as const;

  if (pag.enabled) {
    const [maintenances, total] = await Promise.all([
      prisma.maintenance.findMany({
        where,
        include,
        orderBy: { scheduledDate: "desc" },
        skip: (pag.page - 1) * pag.pageSize,
        take: pag.pageSize,
      }),
      prisma.maintenance.count({ where }),
    ]);

    return NextResponse.json({
      maintenances,
      pagination: buildPaginationMeta(total, pag.page, pag.pageSize),
    });
  }

  const maintenances = await prisma.maintenance.findMany({
    where,
    include,
    orderBy: { scheduledDate: "desc" },
  });

  return NextResponse.json({ maintenances });
}

export async function POST(req: NextRequest) {
  const { session, error } = await requireAuth(["ADMIN", "TECH"]);
  if (error) return error;

  try {
    const body = await req.json();
    const parsed = maintenanceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const scheduledDate = parseRequiredDate(d.scheduledDate, "Fecha programada");
    const completedDate = d.completedDate
      ? parseOptionalDate(d.completedDate, "Fecha de finalización")
      : d.status === "COMPLETADO"
        ? new Date()
        : null;
    const recurrenceDays = clampRecurrenceDays(d.recurrenceDays);
    const baseDate = completedDate ?? scheduledDate;
    const explicitNextDue = parseOptionalDate(d.nextDueDate, "Próxima fecha");
    const nextDueDate =
      explicitNextDue ??
      (recurrenceDays && recurrenceDays > 0
        ? computeNextMaintenanceDate(baseDate, recurrenceDays)
        : null);
    const checklistItems =
      d.checklist === null
        ? Prisma.DbNull
        : d.checklist !== undefined
          ? (normalizeChecklist(d.checklist) as unknown as Prisma.InputJsonValue)
          : undefined;

    const { maintenance, spawnedNextId } = await prisma.$transaction(async (tx) => {
      const asset = await tx.asset.findUnique({
        where: { id: d.assetId },
        select: { id: true, status: true, assetCode: true },
      });
      if (!asset) {
        throw new AppError("Equipo no encontrado", 404, "NOT_FOUND");
      }

      const created = await tx.maintenance.create({
        data: {
          assetId: d.assetId,
          technicianId: d.technicianId || session.userId,
          type: d.type,
          status: d.status,
          scheduledDate,
          completedDate,
          nextDueDate,
          recurrenceDays,
          ...(checklistItems !== undefined ? { checklist: checklistItems } : {}),
          description: d.description,
          partsReplaced: d.partsReplaced || null,
          cost: d.cost ?? null,
          currency: d.currency,
        },
        include: {
          asset: { select: { id: true, assetCode: true, name: true } },
          technician: { select: { id: true, name: true } },
        },
      });

      if (d.stockUsed && d.stockUsed.length > 0) {
        for (const su of d.stockUsed) {
          try {
            await registerMovement(
              {
                itemId: su.itemId,
                locationId: su.locationId,
                quantity: su.quantity,
                type: "SALIDA",
                maintenanceId: created.id,
                assetId: d.assetId,
                notes: `Usado en mantenimiento #${created.id} (${created.asset.assetCode})`,
              },
              session,
              tx
            );
          } catch (err) {
            if (err instanceof AppError) throw err;
            throw new AppError(
              err instanceof Error
                ? err.message
                : "No se pudo descontar el repuesto del stock.",
              400,
              "VALIDATION_ERROR"
            );
          }
        }
      }

      if (d.status === "EN_PROCESO" && asset.status !== "DADO_DE_BAJA") {
        await tx.asset.update({
          where: { id: d.assetId },
          data: { status: "EN_MANTENIMIENTO" },
        });
      } else if (
        d.status === "COMPLETADO" &&
        asset.status !== "DADO_DE_BAJA" &&
        asset.status !== "DANADO"
      ) {
        await tx.asset.update({
          where: { id: d.assetId },
          data: { status: "OPERATIVO" },
        });
      }

      let nextId: number | null = null;
      if (d.status === "COMPLETADO" && recurrenceDays && recurrenceDays > 0) {
        const existingOpen = await tx.maintenance.findFirst({
          where: {
            assetId: created.assetId,
            status: { in: ["PROGRAMADO", "EN_PROCESO"] },
            type: created.type,
            id: { not: created.id },
          },
          select: { id: true },
        });
        if (!existingOpen) {
          const doneAt = completedDate ?? new Date();
          const nextScheduled = computeNextMaintenanceDate(doneAt, recurrenceDays);
          const nextFollowingDue = computeNextMaintenanceDate(
            doneAt,
            recurrenceDays * 2
          );
          const prevChecklist = normalizeChecklist(created.checklist);
          const resetChecklist = prevChecklist.map((item) => ({
            label: item.label,
            done: false,
          }));

          const spawned = await tx.maintenance.create({
            data: {
              assetId: created.assetId,
              technicianId: created.technicianId,
              type: created.type,
              status: "PROGRAMADO",
              scheduledDate: nextScheduled,
              nextDueDate: nextFollowingDue,
              recurrenceDays,
              ...(prevChecklist.length > 0
                ? {
                    checklist: resetChecklist as unknown as Prisma.InputJsonValue,
                  }
                : {}),
              description: created.description,
              currency: created.currency,
            },
            select: { id: true },
          });
          nextId = spawned.id;
        }
      }

      return { maintenance: created, spawnedNextId: nextId };
    });

    await logAudit({
      session,
      action: "CREATE",
      entity: "Maintenance",
      entityId: maintenance.id,
      entityLabel: `${maintenance.type} — ${maintenance.asset.assetCode}`,
      after: {
        type: maintenance.type,
        status: maintenance.status,
        assetId: maintenance.assetId,
        recurrenceDays: maintenance.recurrenceDays,
        spawnedNextId,
      },
      req,
    });

    await invalidateCache(DASHBOARD_CACHE_KEY);
    return NextResponse.json({ maintenance, spawnedNextId }, { status: 201 });
  } catch (err) {
    if (err instanceof AppError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.status }
      );
    }
    console.error("Create maintenance error:", err);
    return NextResponse.json(
      { error: "No se pudo registrar el mantenimiento." },
      { status: 500 }
    );
  }
}
