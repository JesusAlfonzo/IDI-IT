import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@server/security/auth";
import { scanSubnet } from "@server/services/ipam";
import { logAudit } from "@server/security/audit";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireAuth(["ADMIN", "TECH"]);
  if (error) return error;

  const { id } = await context.params;
  const subnetId = Number(id);
  if (Number.isNaN(subnetId) || subnetId <= 0) {
    return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  }

  const body = await req.json().catch(() => ({}));
  const rawBlock = Number(body?.blockIndex ?? 0);
  const blockIndex =
    Number.isFinite(rawBlock) && rawBlock >= 0 ? Math.floor(rawBlock) : 0;

  try {
    const res = await scanSubnet(subnetId, blockIndex);
    await logAudit({
      session,
      action: "SUBNET_SCAN",
      entity: "Subnet",
      entityId: subnetId,
      changes: {
        bloque: res.blockIndex,
        escaneadas: res.scannedIps,
        vivos: res.aliveCount,
        resumen: res.summary,
      },
      req,
    });
    return NextResponse.json(res);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Error escaneando subred" },
      { status: 400 }
    );
  }
}
