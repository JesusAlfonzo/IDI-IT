import { NextResponse } from "next/server";
import { buildAnnualCostSummary } from "@server/services/finance";
import { withApiHandler } from "@/server/http/api-handler";

export const GET = withApiHandler(
  { name: "costs.get", roles: ["ADMIN", "VIEWER"] },
  async ({ req }) => {
    const { searchParams } = new URL(req.url);
    const rawYear = Number(searchParams.get("year"));
    const year =
      Number.isInteger(rawYear) && rawYear >= 2000 && rawYear <= 2100
        ? rawYear
        : new Date().getFullYear();

    const [current, previous] = await Promise.all([
      buildAnnualCostSummary(year),
      buildAnnualCostSummary(year - 1),
    ]);

    return NextResponse.json({
      ...current,
      previousYearTotal: previous.byType.total,
    });
  }
);
