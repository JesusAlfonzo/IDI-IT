import "server-only";
import type { MovementType, StockCategory } from "@prisma/client";
import { prisma } from "@server/db/prisma";
import { notify } from "@server/jobs/notify";
import { logAudit } from "@server/security/audit";
import type { SessionPayload } from "@server/security/auth";

const SKU_PREFIX: Record<StockCategory, string> = {
  TONER_TINTA: "STK-TON",
  CABLE: "STK-CAB",
  ALMACENAMIENTO: "STK-ALM",
  MEMORIA: "STK-MEM",
  PERIFERICO: "STK-PER",
  REPUESTO: "STK-REP",
  RED: "STK-RED",
  ENERGIA: "STK-ENE",
  OTRO: "STK-OTR",
};

export async function generateNextSku(
  category: StockCategory,
  offset = 0
): Promise<string> {
  const prefix = SKU_PREFIX[category] || "STK-IT";
  const count = await prisma.stockItem.count({ where: { category } });
  let seq = count + 1 + offset;
  while (true) {
    const candidate = `${prefix}-${String(seq).padStart(3, "0")}`;
    const exists = await prisma.stockItem.findUnique({ where: { sku: candidate } });
    if (!exists) return candidate;
    seq++;
  }
}

export function computeNewLevels(params: {
  type: MovementType;
  currentOriginQty: number;
  currentDestQty?: number;
  quantity: number;
}): { newOriginQty: number; newDestQty?: number; deltaSigned: number } {
  const { type, currentOriginQty, currentDestQty = 0, quantity } = params;

  if (type !== "AJUSTE" && (!Number.isInteger(quantity) || quantity <= 0)) {
    throw new Error("La cantidad debe ser un número entero mayor a 0.");
  }

  if (type === "ENTRADA") {
    return {
      newOriginQty: currentOriginQty + quantity,
      deltaSigned: quantity,
    };
  }

  if (type === "SALIDA") {
    if (currentOriginQty < quantity) {
      throw new Error(
        `Stock insuficiente en el almacén seleccionado (disponible: ${currentOriginQty}, solicitado: ${quantity}).`
      );
    }
    return {
      newOriginQty: currentOriginQty - quantity,
      deltaSigned: -quantity,
    };
  }

  if (type === "TRANSFERENCIA") {
    if (currentOriginQty < quantity) {
      throw new Error(
        `Stock insuficiente en origen para transferir (disponible: ${currentOriginQty}).`
      );
    }
    return {
      newOriginQty: currentOriginQty - quantity,
      newDestQty: currentDestQty + quantity,
      deltaSigned: 0,
    };
  }

  // AJUSTE: quantity representa el conteo físico real (>= 0)
  if (!Number.isInteger(quantity) || quantity < 0) {
    throw new Error("El conteo físico en un ajuste no puede ser negativo.");
  }
  return {
    newOriginQty: quantity,
    deltaSigned: quantity - currentOriginQty,
  };
}

export function totalQuantity(levels: { quantity: number }[]): number {
  return levels.reduce((acc, l) => acc + l.quantity, 0);
}

export interface RegisterMovementInput {
  itemId: number;
  type: MovementType;
  quantity: number; // para AJUSTE es el conteo físico final
  locationId: number;
  toLocationId?: number | null;
  unitCost?: number | null;
  currency?: string | null;
  ticketId?: number | null;
  maintenanceId?: number | null;
  assetId?: number | null;
  reference?: string | null;
  notes?: string | null;
}

export async function registerMovement(
  input: RegisterMovementInput,
  session?: SessionPayload | null
) {
  if (input.type === "TRANSFERENCIA") {
    if (!input.toLocationId || input.toLocationId === input.locationId) {
      throw new Error("Selecciona un almacén destino distinto al de origen.");
    }
  }

  const result = await prisma.$transaction(async (tx) => {
    const item = await tx.stockItem.findUnique({
      where: { id: input.itemId },
      include: { levels: true },
    });
    if (!item) throw new Error("Artículo de stock no encontrado.");

    const prevTotal = totalQuantity(item.levels);
    const originRow = item.levels.find((l) => l.locationId === input.locationId);
    const destRow = input.toLocationId
      ? item.levels.find((l) => l.locationId === input.toLocationId)
      : undefined;

    const calc = computeNewLevels({
      type: input.type,
      currentOriginQty: originRow?.quantity ?? 0,
      currentDestQty: destRow?.quantity ?? 0,
      quantity: input.quantity,
    });

    await tx.stockLevel.upsert({
      where: {
        itemId_locationId: { itemId: item.id, locationId: input.locationId },
      },
      update: { quantity: calc.newOriginQty },
      create: {
        itemId: item.id,
        locationId: input.locationId,
        quantity: calc.newOriginQty,
      },
    });

    if (input.type === "TRANSFERENCIA" && input.toLocationId && calc.newDestQty !== undefined) {
      await tx.stockLevel.upsert({
        where: {
          itemId_locationId: { itemId: item.id, locationId: input.toLocationId },
        },
        update: { quantity: calc.newDestQty },
        create: {
          itemId: item.id,
          locationId: input.toLocationId,
          quantity: calc.newDestQty,
        },
      });
    }

    if (input.type === "ENTRADA" && input.unitCost != null && input.unitCost >= 0) {
      await tx.stockItem.update({
        where: { id: item.id },
        data: {
          unitCost: input.unitCost,
          ...(input.currency ? { currency: input.currency } : {}),
        },
      });
    }

    const storedQty =
      input.type === "AJUSTE" ? Math.abs(calc.deltaSigned) : input.quantity;

    const movement = await tx.stockMovement.create({
      data: {
        itemId: item.id,
        type: input.type,
        quantity: storedQty,
        locationId: input.locationId,
        toLocationId: input.toLocationId || null,
        unitCost: input.unitCost ?? item.unitCost ?? null,
        currency: input.currency || item.currency || "USD",
        ticketId: input.ticketId || null,
        maintenanceId: input.maintenanceId || null,
        assetId: input.assetId || null,
        userId: session?.userId ?? null,
        reference: input.reference || null,
        notes:
          input.type === "AJUSTE"
            ? `[Conteo físico: ${originRow?.quantity ?? 0} → ${calc.newOriginQty}] ${input.notes || ""}`.trim()
            : input.notes || null,
      },
      include: {
        item: true,
        location: true,
        toLocation: true,
      },
    });

    const newLevels = await tx.stockLevel.findMany({ where: { itemId: item.id } });
    const newTotal = totalQuantity(newLevels);

    return { movement, item, prevTotal, newTotal };
  });

  await logAudit({
    session,
    action: `STOCK_${input.type}`,
    entity: "StockItem",
    entityId: result.item.id,
    entityLabel: `${result.item.sku} ${result.item.name}`,
    changes: {
      tipo: input.type,
      cantidadAnteriorTotal: result.prevTotal,
      cantidadNuevaTotal: result.newTotal,
      almacen: result.movement.location.name,
    },
  });

  // Disparar alerta cuando cruza o cae en o debajo del mínimo
  if (
    result.newTotal <= result.item.minStock &&
    (result.prevTotal > result.item.minStock || input.type === "SALIDA")
  ) {
    void notify("STOCK_LOW", {
      title: `📦 Stock bajo: ${result.item.name}`,
      body: `Quedan ${result.newTotal} ${result.item.unit}(s) en total (mínimo configurado: ${result.item.minStock}).`,
      urlPath: `/stock/${result.item.id}`,
      dedupeKey: `stock-low:${result.item.id}`,
      dedupeSeconds: 6 * 3600,
    });
  }

  return result.movement;
}
