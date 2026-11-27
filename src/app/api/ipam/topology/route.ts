import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

export async function GET() {
  const { error } = await requireAuth();
  if (error) return error;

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
}

export async function POST(req: NextRequest) {
  const { session, error } = await requireAuth(["ADMIN", "TECH"]);
  if (error) return error;

  const { assetId, parentAssetId, uplinkPort } = (await req.json()) as {
    assetId: number;
    parentAssetId: number | null;
    uplinkPort?: string | null;
  };

  if (!assetId || assetId === parentAssetId) {
    return NextResponse.json(
      { error: "Un equipo no puede conectarse a sí mismo." },
      { status: 400 }
    );
  }

  const updated = await prisma.asset.update({
    where: { id: Number(assetId) },
    data: {
      parentAssetId: parentAssetId ? Number(parentAssetId) : null,
      uplinkPort: uplinkPort?.trim() || null,
    },
  });

  await logAudit({
    session,
    action: "TOPOLOGY_LINK",
    entity: "Asset",
    entityId: updated.id,
    entityLabel: `${updated.assetCode} ${updated.name}`,
    changes: { parentAssetId, uplinkPort },
    req,
  });

  return NextResponse.json({ asset: updated });
}
