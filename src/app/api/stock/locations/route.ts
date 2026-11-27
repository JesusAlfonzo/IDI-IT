import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

const locSchema = z.object({
  name: z.string().trim().min(2, "Nombre del almacén requerido"),
  details: z.string().trim().optional().nullable(),
  active: z.boolean().optional().default(true),
});

export async function GET() {
  const { error } = await requireAuth();
  if (error) return error;

  const locations = await prisma.stockLocation.findMany({
    orderBy: { id: "asc" },
  });

  return NextResponse.json({ locations });
}

export async function POST(req: NextRequest) {
  const { session, error } = await requireAuth(["ADMIN"]);
  if (error) return error;

  const body = await req.json();
  const parsed = locSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.errors[0]?.message || "Datos inválidos" },
      { status: 400 }
    );
  }

  const location = await prisma.stockLocation.create({
    data: {
      name: parsed.data.name,
      details: parsed.data.details || null,
      active: parsed.data.active,
    },
  });

  await logAudit({
    session,
    action: "CREATE",
    entity: "StockLocation",
    entityId: location.id,
    entityLabel: location.name,
    req,
  });

  return NextResponse.json({ location }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const { session, error } = await requireAuth(["ADMIN"]);
  if (error) return error;

  const body = (await req.json()) as {
    id: number;
    name?: string;
    details?: string | null;
    active?: boolean;
  };
  if (!body.id) {
    return NextResponse.json({ error: "ID requerido" }, { status: 400 });
  }

  const location = await prisma.stockLocation.update({
    where: { id: Number(body.id) },
    data: {
      ...(body.name ? { name: body.name.trim() } : {}),
      ...(body.details !== undefined ? { details: body.details || null } : {}),
      ...(typeof body.active === "boolean" ? { active: body.active } : {}),
    },
  });

  await logAudit({
    session,
    action: "UPDATE",
    entity: "StockLocation",
    entityId: location.id,
    entityLabel: location.name,
    req,
  });

  return NextResponse.json({ location });
}
