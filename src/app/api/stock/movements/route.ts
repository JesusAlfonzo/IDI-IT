import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { registerMovement } from "@/lib/stock";
import { invalidateCache, DASHBOARD_CACHE_KEY } from "@/lib/redis";

const movementSchema = z.object({
  itemId: z.coerce.number().int().positive(),
  type: z.enum(["ENTRADA", "SALIDA", "TRANSFERENCIA", "AJUSTE"]),
  quantity: z.coerce.number().int().min(0),
  locationId: z.coerce.number().int().positive(),
  toLocationId: z.coerce.number().int().positive().optional().nullable(),
  unitCost: z.coerce.number().nonnegative().optional().nullable(),
  currency: z.enum(["USD", "Bs"]).optional().nullable(),
  ticketId: z.coerce.number().int().positive().optional().nullable(),
  maintenanceId: z.coerce.number().int().positive().optional().nullable(),
  assetId: z.coerce.number().int().positive().optional().nullable(),
  reference: z.string().trim().optional().nullable(),
  notes: z.string().trim().optional().nullable(),
});

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const itemId = searchParams.get("itemId");
  const locationId = searchParams.get("locationId");

  const movements = await prisma.stockMovement.findMany({
    where: {
      ...(itemId ? { itemId: Number(itemId) } : {}),
      ...(locationId ? { locationId: Number(locationId) } : {}),
    },
    include: {
      item: { select: { id: true, sku: true, name: true, unit: true } },
      location: { select: { id: true, name: true } },
      toLocation: { select: { id: true, name: true } },
      ticket: { select: { id: true, ticketCode: true } },
      maintenance: { select: { id: true, type: true } },
      asset: { select: { id: true, assetCode: true, name: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return NextResponse.json({ movements });
}

export async function POST(req: NextRequest) {
  const { session, error } = await requireAuth(["ADMIN", "TECH"]);
  if (error) return error;

  try {
    const body = await req.json();
    const parsed = movementSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Datos inválidos" },
        { status: 400 }
      );
    }

    const movement = await registerMovement(parsed.data, session);
    await invalidateCache(DASHBOARD_CACHE_KEY);
    return NextResponse.json({ movement }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "No se pudo registrar el movimiento." },
      { status: 400 }
    );
  }
}
