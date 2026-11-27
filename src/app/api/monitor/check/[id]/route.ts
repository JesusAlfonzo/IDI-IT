import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { checkSingleAsset } from "@/lib/monitor";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { error } = await requireAuth(["ADMIN", "TECH"]);
  if (error) return error;

  const { id } = await context.params;
  const assetId = Number(id);
  if (Number.isNaN(assetId)) {
    return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  }

  const res = await checkSingleAsset(assetId);
  if (!res) {
    return NextResponse.json(
      { error: "Equipo no encontrado o sin dirección IP/host configurada." },
      { status: 400 }
    );
  }

  return NextResponse.json(res);
}
