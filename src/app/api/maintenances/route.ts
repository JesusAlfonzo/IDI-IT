import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@server/db/prisma";
import { requireAuth } from "@server/security/auth";
import { logAudit } from "@server/security/audit";
import { registerMovement } from "@server/services/stock";
import { invalidateCache, DASHBOARD_CACHE_KEY } from "@server/db/redis";
import type { MaintenanceStatus, MaintenanceType, Prisma } from "@prisma/client";

const maintenanceSchema = z.object({
  assetId: z.coerce.number().int().positive("Selecciona un equipo"),
  technicianId: z.coerce.number().int().positive().optional().nullable(),
  type: z.enum(["PREVENTIVO", "CORRECTIVO", "ACTUALIZACION", "LIMPIEZA", "RESPALDO"]),
  status: z.enum(["PROGRAMADO", "EN_PROCESO", "COMPLETADO"]).default("PROGRAMADO"),
  scheduledDate: z.string().min(1, "Fecha programada requerida"),
  completedDate: z.string().optional().nullable(),
  nextDueDate: z.string().optional().nullable(),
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

  const maintenances = await prisma.maintenance.findMany({
    where,
    include: {
      asset: {
        select: { id: true, assetCode: true, name: true, category: true, serialNumber: true },
      },
      technician: { select: { id: true, name: true } },
    },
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
    const maintenance = await prisma.maintenance.create({
      data: {
        assetId: d.assetId,
        technicianId: d.technicianId || session.userId,
        type: d.type,
        status: d.status,
        scheduledDate: new Date(d.scheduledDate),
        completedDate: d.completedDate
          ? new Date(d.completedDate)
          : d.status === "COMPLETADO"
            ? new Date()
            : null,
        nextDueDate: d.nextDueDate ? new Date(d.nextDueDate) : null,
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
        await registerMovement(
          {
            itemId: su.itemId,
            locationId: su.locationId,
            quantity: su.quantity,
            type: "SALIDA",
            maintenanceId: maintenance.id,
            assetId: d.assetId,
            notes: `Usado en mantenimiento #${maintenance.id} (${maintenance.asset.assetCode})`,
          },
          session
        );
      }
    }

    if (d.status === "EN_PROCESO") {
      await prisma.asset.update({
        where: { id: d.assetId },
        data: { status: "EN_MANTENIMIENTO" },
      });
    } else if (d.status === "COMPLETADO") {
      await prisma.asset.update({
        where: { id: d.assetId },
        data: { status: "OPERATIVO" },
      });
    }

    await logAudit({
      session,
      action: "CREATE",
      entity: "Maintenance",
      entityId: maintenance.id,
      entityLabel: `${maintenance.type} — ${maintenance.asset.assetCode}`,
      after: { type: maintenance.type, status: maintenance.status, assetId: maintenance.assetId },
      req,
    });

    await invalidateCache(DASHBOARD_CACHE_KEY);
    return NextResponse.json({ maintenance }, { status: 201 });
  } catch (err) {
    console.error("Create maintenance error:", err);
    return NextResponse.json(
      { error: "No se pudo registrar el mantenimiento." },
      { status: 500 }
    );
  }
}
