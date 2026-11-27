import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

const assignSchema = z.object({
  assetId: z.coerce.number().int().positive().optional().nullable(),
  employeeId: z.coerce.number().int().positive().optional().nullable(),
  notes: z.string().trim().optional().nullable(),
  allowOveruse: z.boolean().optional().default(false),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireAuth(["ADMIN", "TECH"]);
  if (error) return error;

  const { id } = await context.params;
  const licenseId = Number(id);
  if (Number.isNaN(licenseId)) {
    return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  }

  const body = await req.json();
  const parsed = assignSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.errors[0]?.message || "Datos inválidos" },
      { status: 400 }
    );
  }

  const { assetId, employeeId, notes, allowOveruse } = parsed.data;
  if (!assetId && !employeeId) {
    return NextResponse.json(
      { error: "Selecciona al menos un equipo o un empleado para asignar el puesto." },
      { status: 400 }
    );
  }

  const lic = await prisma.license.findUnique({
    where: { id: licenseId },
    include: {
      _count: { select: { seats: { where: { releasedAt: null } } } },
    },
  });

  if (!lic) {
    return NextResponse.json({ error: "Licencia no encontrada" }, { status: 404 });
  }

  if (lic._count.seats >= lic.seatsTotal && !allowOveruse) {
    return NextResponse.json(
      {
        error: `No quedan puestos disponibles (${lic._count.seats}/${lic.seatsTotal}). Libera un puesto o amplía la licencia.`,
        overuseBlocked: true,
      },
      { status: 409 }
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

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireAuth(["ADMIN", "TECH"]);
  if (error) return error;

  const { id } = await context.params;
  const licenseId = Number(id);
  const { seatId } = (await req.json()) as { seatId: number };
  if (Number.isNaN(licenseId) || !seatId) {
    return NextResponse.json({ error: "Parámetros inválidos" }, { status: 400 });
  }

  const seat = await prisma.licenseSeat.update({
    where: { id: Number(seatId) },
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
