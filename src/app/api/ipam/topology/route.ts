import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@server/db/prisma";
import { logAudit } from "@server/security/audit";
import {
  AppError,
  parseJsonBody,
  withApiHandler,
} from "@/server/http/api-handler";

const linkSchema = z.object({
  assetId: z.coerce.number().int().positive("Equipo inválido"),
  parentAssetId: z.coerce.number().int().positive().optional().nullable(),
  uplinkPort: z.string().trim().optional().nullable(),
});

export const GET = withApiHandler({ name: "ipam.topology.get" }, async () => {
  const assets = await prisma.asset.findMany({
    where: { status: { not: "DADO_DE_BAJA" } },
    select: {
      id: true,
      assetCode: true,
      name: true,
      category: true,
      subcategory: true,
      location: true,
      specs: true,
      monitorEnabled: true,
      monitorHost: true,
      hostState: true,
      lastLatencyMs: true,
      isCritical: true,
      parentAssetId: true,
      uplinkPort: true,
    },
    orderBy: [{ category: "asc" }, { assetCode: "asc" }],
  });

  const nodes = assets.map((a) => {
    const sp = (a.specs || {}) as Record<string, string>;
    return {
      ...a,
      ipAddress: sp.ipAddress || a.monitorHost || null,
    };
  });

  return NextResponse.json({ nodes });
});

export const POST = withApiHandler(
  { name: "ipam.topology.post", roles: ["ADMIN", "TECH"] },
  async ({ req, session }) => {
    const { assetId, parentAssetId, uplinkPort } = await parseJsonBody(
      req,
      linkSchema
    );

    if (assetId === parentAssetId) {
      throw new AppError(
        "Un equipo no puede conectarse a sí mismo.",
        400,
        "VALIDATION_ERROR"
      );
    }

    const updated = await prisma.asset.update({
      where: { id: assetId },
      data: {
        parentAssetId: parentAssetId || null,
        uplinkPort: uplinkPort || null,
      },
    });

    await logAudit({
      session,
      action: "TOPOLOGY_LINK",
      entity: "Asset",
      entityId: updated.id,
      entityLabel: `${updated.assetCode} ${updated.name}`,
      changes: { parentAssetId: parentAssetId || null, uplinkPort: uplinkPort || null },
      req,
    });

    return NextResponse.json({ asset: updated });
  }
);
