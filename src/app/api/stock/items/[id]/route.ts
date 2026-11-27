import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { totalQuantity } from "@/lib/stock";

const updateSchema = z.object({
  name: z.string().trim().min(2).optional(),
  category: z
    .enum([
      "TONER_TINTA",
      "CABLE",
      "ALMACENAMIENTO",
      "MEMORIA",
      "PERIFERICO",
      "REPUESTO",
      "RED",
      "ENERGIA",
      "OTRO",
    ])
    .optional(),
  unit: z.string().trim().optional(),
  minStock: z.coerce.number().int().min(0).optional(),
  compatibleWith: z.string().trim().optional().nullable(),
  supplierId: z.coerce.number().int().positive().optional().nullable(),
  unitCost: z.coerce.number().nonnegative().optional().nullable(),
  currency: z.enum(["USD", "Bs"]).optional(),
  active: z.boolean().optional(),
  notes: z.string().trim().optional().nullable(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { error } = await requireAuth();
  if (error) return error;

  const { id } = await context.params;
  const itemId = Number(id);
  if (Number.isNaN(itemId)) {
    return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  }

  const sixMonthsAgo = new Date();
  sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 5);
  sixMonthsAgo.setDate(1);
  sixMonthsAgo.setHours(0, 0, 0, 0);

  const item = await prisma.stockItem.findUnique({
    where: { id: itemId },
    include: {
      supplier: { select: { id: true, name: true } },
      levels: { include: { location: true } },
      movements: {
        include: {
          location: true,
          toLocation: true,
          ticket: { select: { id: true, ticketCode: true, title: true } },
          maintenance: { select: { id: true, type: true } },
          asset: { select: { id: true, assetCode: true, name: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      },
    },
  });

  if (!item) {
    return NextResponse.json({ error: "Artículo no encontrado" }, { status: 404 });
  }

  // Consumo mensual últimos 6 meses
  const months: { key: string; label: string; salidas: number; entradas: number }[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date();
    d.setMonth(d.getMonth() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    months.push({
      key,
      label: d.toLocaleDateString("es-ES", { month: "short", year: "2-digit" }),
      salidas: 0,
      entradas: 0,
    });
  }

  for (const m of item.movements) {
    const d = new Date(m.createdAt);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const bucket = months.find((b) => b.key === key);
    if (!bucket) continue;
    if (m.type === "SALIDA") bucket.salidas += m.quantity;
    if (m.type === "ENTRADA") bucket.entradas += m.quantity;
  }

  const totalQty = totalQuantity(item.levels);
  return NextResponse.json({
    item: { ...item, totalQty, lowStock: totalQty <= item.minStock },
    consumption6m: months,
  });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireAuth(["ADMIN", "TECH"]);
  if (error) return error;

  const { id } = await context.params;
  const itemId = Number(id);
  if (Number.isNaN(itemId)) {
    return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  }

  const before = await prisma.stockItem.findUnique({ where: { id: itemId } });
  if (!before) {
    return NextResponse.json({ error: "Artículo no encontrado" }, { status: 404 });
  }

  const body = await req.json();
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.errors[0]?.message || "Datos inválidos" },
      { status: 400 }
    );
  }

  const item = await prisma.stockItem.update({
    where: { id: itemId },
    data: parsed.data,
  });

  await logAudit({
    session,
    action: "UPDATE",
    entity: "StockItem",
    entityId: item.id,
    entityLabel: `${item.sku} ${item.name}`,
    before: { minStock: before.minStock, unitCost: before.unitCost },
    after: { minStock: item.minStock, unitCost: item.unitCost },
    req,
  });

  return NextResponse.json({ item });
}
