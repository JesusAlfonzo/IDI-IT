import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { buildAnnualCostSummary } from "@/lib/finance";

export async function GET(req: NextRequest) {
  const { error } = await requireAuth(["ADMIN", "VIEWER"]);
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const year = Number(searchParams.get("year")) || new Date().getFullYear();

  const [current, previous] = await Promise.all([
    buildAnnualCostSummary(year),
    buildAnnualCostSummary(year - 1),
  ]);

  return NextResponse.json({
    ...current,
    previousYearTotal: previous.byType.total,
  });
}
