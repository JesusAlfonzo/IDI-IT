import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { error } = await requireAuth();
  if (error) return error;

  const { id } = await context.params;
  const assetId = Number(id);
  if (Number.isNaN(assetId)) {
    return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  }

  const { searchParams } = new URL(req.url);
  const range = searchParams.get("range") === "7d" ? 7 * 24 : 24;
  const since = new Date(Date.now() - range * 60 * 60 * 1000);

  const checks = await prisma.monitorCheck.findMany({
    where: { assetId, checkedAt: { gte: since } },
    orderBy: { checkedAt: "asc" },
    take: 500,
    select: { up: true, latencyMs: true, checkedAt: true },
  });

  const upCount = checks.filter((c) => c.up).length;
  const uptimePct =
    checks.length > 0 ? Math.round((upCount / checks.length) * 1000) / 10 : null;
  const validLat = checks.filter((c) => c.up && c.latencyMs != null);
  const avgLatencyMs =
    validLat.length > 0
      ? Math.round(
          validLat.reduce((acc, c) => acc + (c.latencyMs || 0), 0) / validLat.length
        )
      : null;

  return NextResponse.json({
    checks,
    summary: { total: checks.length, upCount, uptimePct, avgLatencyMs },
  });
}
