import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { scanSubnet } from "@/lib/ipam";
import { logAudit } from "@/lib/audit";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireAuth(["ADMIN", "TECH"]);
  if (error) return error;

  const { id } = await context.params;
  const subnetId = Number(id);
  if (Number.isNaN(subnetId)) {
    return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  }

  try {
    const res = await scanSubnet(subnetId);
    await logAudit({
      session,
      action: "SUBNET_SCAN",
      entity: "Subnet",
      entityId: subnetId,
      changes: { vivos: res.aliveCount, resumen: res.summary },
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
