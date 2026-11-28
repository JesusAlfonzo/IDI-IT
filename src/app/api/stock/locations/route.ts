import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@server/db/prisma";
import { logAudit } from "@server/security/audit";
import { parseJsonBody, withApiHandler } from "@/server/http/api-handler";

const locSchema = z.object({
  name: z.string().trim().min(2, "Nombre del almacén requerido"),
  details: z.string().trim().optional().nullable(),
  active: z.boolean().optional().default(true),
});

const patchLocSchema = z.object({
  id: z.coerce.number().int().positive("ID de almacén requerido"),
  name: z.string().trim().min(2).optional(),
  details: z.string().trim().optional().nullable(),
  active: z.boolean().optional(),
});

export const GET = withApiHandler({ name: "stock.locations.get" }, async () => {
  const locations = await prisma.stockLocation.findMany({
    orderBy: { id: "asc" },
  });

  return NextResponse.json({ locations });
});

export const POST = withApiHandler(
  { name: "stock.locations.post", roles: ["ADMIN"] },
  async ({ req, session }) => {
    const data = await parseJsonBody(req, locSchema);

    const location = await prisma.stockLocation.create({
      data: {
        name: data.name,
        details: data.details || null,
        active: data.active,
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
);

export const PATCH = withApiHandler(
  { name: "stock.locations.patch", roles: ["ADMIN"] },
  async ({ req, session }) => {
    const body = await parseJsonBody(req, patchLocSchema);

    const location = await prisma.stockLocation.update({
      where: { id: body.id },
      data: {
        ...(body.name ? { name: body.name } : {}),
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
);
