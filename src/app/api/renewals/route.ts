import { NextResponse } from "next/server";
import { collectRenewals } from "@server/jobs/renewals";
import { parseOptionalDate, withApiHandler } from "@/server/http/api-handler";

export const GET = withApiHandler({ name: "renewals.get" }, async ({ req }) => {
  const { searchParams } = new URL(req.url);
  const fromParam = searchParams.get("from");
  const toParam = searchParams.get("to");

  const now = new Date();
  const from =
    parseOptionalDate(fromParam, "Fecha desde") ||
    new Date(now.getFullYear(), now.getMonth(), 1);
  const to =
    parseOptionalDate(toParam, "Fecha hasta") ||
    new Date(now.getTime() + 95 * 24 * 60 * 60 * 1000);

  const events = await collectRenewals(from, to, now);
  return NextResponse.json({ events });
});
