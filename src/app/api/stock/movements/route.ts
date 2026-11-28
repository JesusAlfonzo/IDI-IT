import { NextResponse } from "next/server";
import { prisma } from "@server/db/prisma";
import { registerMovement } from "@server/services/stock";
import { invalidateCache, DASHBOARD_CACHE_KEY } from "@server/db/redis";
import { stockMovementSchema } from "@/shared/schemas/stock";
import {
  AppError,
  parseJsonBody,
  withApiHandler,
} from "@/server/http/api-handler";

export const GET = withApiHandler(
  { name: "stock.movements.get" },
  async ({ req }) => {
    const { searchParams } = new URL(req.url);
    const itemId = searchParams.get("itemId");
    const locationId = searchParams.get("locationId");

    const movements = await prisma.stockMovement.findMany({
      where: {
        ...(itemId && !Number.isNaN(Number(itemId))
          ? { itemId: Number(itemId) }
          : {}),
        ...(locationId && !Number.isNaN(Number(locationId))
          ? { locationId: Number(locationId) }
          : {}),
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
);

export const POST = withApiHandler(
  { name: "stock.movements.post", roles: ["ADMIN", "TECH"] },
  async ({ req, session }) => {
    const data = await parseJsonBody(req, stockMovementSchema);
    try {
      const movement = await registerMovement(data, session);
      await invalidateCache(DASHBOARD_CACHE_KEY);
      return NextResponse.json({ movement }, { status: 201 });
    } catch (err) {
      throw new AppError(
        err instanceof Error
          ? err.message
          : "No se pudo registrar el movimiento.",
        400,
        "VALIDATION_ERROR"
      );
    }
  }
);
