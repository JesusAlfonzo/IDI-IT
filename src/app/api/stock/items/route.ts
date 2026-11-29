import { NextResponse } from "next/server";
import { prisma } from "@server/db/prisma";
import { createWithSequentialCode } from "@server/db/sequences";
import { logAudit } from "@server/security/audit";
import { generateNextSku, registerMovement, totalQuantity } from "@server/services/stock";
import { invalidateCache, DASHBOARD_CACHE_KEY } from "@server/db/redis";
import { createStockItemSchema } from "@/shared/schemas/stock";
import { parseJsonBody, withApiHandler } from "@/server/http/api-handler";

export const GET = withApiHandler({ name: "stock.items.get" }, async () => {
  const [rows, locations] = await Promise.all([
    prisma.stockItem.findMany({
      where: { active: true },
      include: {
        supplier: { select: { id: true, name: true } },
        levels: { include: { location: true } },
      },
      orderBy: [{ category: "asc" }, { name: "asc" }],
    }),
    prisma.stockLocation.findMany({
      where: { active: true },
      orderBy: { id: "asc" },
    }),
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
});

export const POST = withApiHandler(
  { name: "stock.items.post", roles: ["ADMIN", "TECH"] },
  async ({ req, session }) => {
    const d = await parseJsonBody(req, createStockItemSchema);
    const explicitSku = d.sku && d.sku.length > 0 ? d.sku.toUpperCase() : null;

    const createItemWithInitialStock = (sku: string) =>
      prisma.$transaction(async (tx) => {
        const created = await tx.stockItem.create({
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

        if (d.initialQuantity && d.initialQuantity > 0 && d.initialLocationId) {
          await registerMovement(
            {
              itemId: created.id,
              type: "ENTRADA",
              quantity: d.initialQuantity,
              locationId: d.initialLocationId,
              unitCost: d.unitCost ?? null,
              currency: d.currency,
              notes: "Inventario inicial",
            },
            session,
            tx
          );
        }

        return created;
      });

    const item = explicitSku
      ? await createItemWithInitialStock(explicitSku)
      : await createWithSequentialCode({
          lockName: `stock:${d.category}`,
          generateCode: (offset) => generateNextSku(d.category, offset),
          createRecord: createItemWithInitialStock,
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

    await invalidateCache(DASHBOARD_CACHE_KEY);
    return NextResponse.json({ item }, { status: 201 });
  }
);
