import { NextResponse } from "next/server";
import { prisma } from "@server/db/prisma";
import { requireIntParam, withApiHandler } from "@/server/http/api-handler";

export const GET = withApiHandler<{ params: Promise<{ id: string }> }>(
  { name: "monitor.history.get" },
  async ({ req, context }) => {
    const { id } = await context.params;
    const assetId = requireIntParam(id, "ID de equipo");

    const { searchParams } = new URL(req.url);
    const range = searchParams.get("range") === "7d" ? 7 * 24 : 24;
    const since = new Date(Date.now() - range * 60 * 60 * 1000);

    const recentChecks = await prisma.monitorCheck.findMany({
      where: { assetId, checkedAt: { gte: since } },
      orderBy: { checkedAt: "desc" },
      take: 500,
      select: { up: true, latencyMs: true, checkedAt: true },
    });
    const checks = recentChecks.reverse();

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
);
