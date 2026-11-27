import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { generateNextSku, registerMovement, totalQuantity } from "@/lib/stock";
import { invalidateCache, DASHBOARD_CACHE_KEY } from "@/lib/redis";

const itemSchema = z.object({
  sku: z.string().trim().optional(),
  name: z.string().trim().min(2, "Nombre del artículo requerido"),
  category: z.enum([
    "TONER_TINTA",
    "CABLE",
    "ALMACENAMIENTO",
    "MEMORIA",
    "PERIFERICO",
    "REPUESTO",
    "RED",
    "ENERGIA",
    "OTRO",
  ]),
  unit: z.string().trim().default("unidad"),
  minStock: z.coerce.number().int().min(0).default(1),
  compatibleWith: z.string().trim().optional().nullable(),
  supplierId: z.coerce.number().int().positive().optional().nullable(),
  unitCost: z.coerce.number().nonnegative().optional().nullable(),
  currency: z.enum(["USD", "Bs"]).default("USD"),
  notes: z.string().trim().optional().nullable(),
  initialQuantity: z.coerce.number().int().min(0).optional(),
  initialLocationId: z.coerce.number().int().positive().optional(),
});

export async function GET() {
  const { error } = await requireAuth();
  if (error) return error;

  const [rows, locations] = await Promise.all([
    prisma.stockItem.findMany({
      where: { active: true },
      include: {
        supplier: { select: { id: true, name: true } },
        levels: { include: { location: true } },
      },
      orderBy: [{ category: "asc" }, { name: "asc" }],
    }),
    prisma.stockLocation.findMany({ where: { active: true }, orderBy: { id: "asc" } }),
  ]);

  const items = rows.map((r) => {
    const total = totalQuantity(r.levels);
    return {
      ...r,
      totalQty: total,
      lowStock: total <= r.minStock,
    };
  });

  return NextResponse.json({ items, locations });
}

export async function POST(req: NextRequest) {
  const { session, error } = await requireAuth(["ADMIN", "TECH"]);
  if (error) return error;

  try {
    const body = await req.json();
    const parsed = itemSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Datos inválidos" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const sku =
      d.sku && d.sku.length > 0 ? d.sku.toUpperCase() : await generateNextSku(d.category);

    const item = await prisma.stockItem.create({
      data: {
        sku,
        name: d.name,
        category: d.category,
        unit: d.unit || "unidad",
        minStock: d.minStock,
        compatibleWith: d.compatibleWith || null,
        supplierId: d.supplierId || null,
        unitCost: d.unitCost ?? null,
        currency: d.currency,
        notes: d.notes || null,
      },
    });

    await logAudit({
      session,
      action: "CREATE",
      entity: "StockItem",
      entityId: item.id,
      entityLabel: `${item.sku} ${item.name}`,
      after: { sku: item.sku, name: item.name, minStock: item.minStock },
      req,
    });

    if (d.initialQuantity && d.initialQuantity > 0 && d.initialLocationId) {
      await registerMovement(
        {
          itemId: item.id,
          type: "ENTRADA",
          quantity: d.initialQuantity,
          locationId: d.initialLocationId,
          unitCost: d.unitCost ?? null,
          currency: d.currency,
          notes: "Inventario inicial",
        },
        session
      );
    }

    await invalidateCache(DASHBOARD_CACHE_KEY);
    return NextResponse.json({ item }, { status: 201 });
  } catch (err) {
    console.error("Create stock item error:", err);
    return NextResponse.json(
      { error: "No se pudo crear el artículo de stock." },
      { status: 500 }
    );
  }
}
