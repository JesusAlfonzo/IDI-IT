import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@server/db/prisma";
import { logAudit } from "@server/security/audit";
import {
  AppError,
  parseJsonBody,
  requireIntParam,
  withApiHandler,
} from "@/server/http/api-handler";

const assignSchema = z.object({
  assetId: z.coerce.number().int().positive().optional().nullable(),
  employeeId: z.coerce.number().int().positive().optional().nullable(),
  notes: z.string().trim().optional().nullable(),
  allowOveruse: z.boolean().optional().default(false),
});

const releaseSchema = z.object({
  seatId: z.coerce.number().int().positive("ID de puesto inválido"),
});

export const POST = withApiHandler<{ params: Promise<{ id: string }> }>(
  { name: "licenses.seats.post", roles: ["ADMIN", "TECH"] },
  async ({ req, context, session }) => {
    const { id } = await context.params;
    const licenseId = requireIntParam(id, "ID de licencia");

    const { assetId, employeeId, notes, allowOveruse } = await parseJsonBody(
      req,
      assignSchema
    );
    if (!assetId && !employeeId) {
      throw new AppError(
        "Selecciona al menos un equipo o un empleado para asignar el puesto.",
        400,
        "VALIDATION_ERROR"
      );
    }

    const lic = await prisma.license.findUnique({
      where: { id: licenseId },
      include: {
        _count: { select: { seats: { where: { releasedAt: null } } } },
      },
    });

    if (!lic) {
      throw new AppError("Licencia no encontrada", 404, "NOT_FOUND");
    }

    if (lic._count.seats >= lic.seatsTotal && !allowOveruse) {
      throw new AppError(
        `No quedan puestos disponibles (${lic._count.seats}/${lic.seatsTotal}). Libera un puesto o amplía la licencia.`,
        409,
        "CONFLICT",
        { extra: { overuseBlocked: true } }
      );
    }

    const seat = await prisma.licenseSeat.create({
      data: {
        licenseId,
        assetId: assetId || null,
        employeeId: employeeId || null,
        notes: notes || null,
      },
      include: {
        asset: { select: { id: true, assetCode: true, name: true } },
        employee: { select: { id: true, fullName: true } },
      },
    });

    await logAudit({
      session,
      action: "SEAT_ASSIGN",
      entity: "License",
      entityId: licenseId,
      entityLabel: lic.name,
      changes: {
        equipo: seat.asset ? `${seat.asset.assetCode} ${seat.asset.name}` : null,
        empleado: seat.employee?.fullName || null,
      },
      req,
    });

    return NextResponse.json({ seat }, { status: 201 });
  }
);

export const PATCH = withApiHandler<{ params: Promise<{ id: string }> }>(
  { name: "licenses.seats.patch", roles: ["ADMIN", "TECH"] },
  async ({ req, context, session }) => {
    const { id } = await context.params;
    const licenseId = requireIntParam(id, "ID de licencia");
    const { seatId } = await parseJsonBody(req, releaseSchema);

    const seat = await prisma.licenseSeat.update({
      where: { id: seatId },
      data: { releasedAt: new Date() },
      include: {
        license: { select: { name: true } },
        asset: { select: { assetCode: true } },
        employee: { select: { fullName: true } },
      },
    });

    await logAudit({
      session,
      action: "SEAT_RELEASE",
      entity: "License",
      entityId: licenseId,
      entityLabel: seat.license.name,
      changes: {
        puestoLiberado: seat.asset?.assetCode || seat.employee?.fullName || seat.id,
      },
      req,
    });

    return NextResponse.json({ seat });
  }
);
