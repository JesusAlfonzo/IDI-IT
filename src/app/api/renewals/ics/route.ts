import { NextResponse } from "next/server";
import { collectRenewals, generateIcsCalendar } from "@server/jobs/renewals";
import { withApiHandler } from "@/server/http/api-handler";

export const GET = withApiHandler({ name: "renewals.ics" }, async () => {
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth(), 1);
  const to = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);

  const events = await collectRenewals(from, to, now);
  const ics = generateIcsCalendar(events);

  return new NextResponse(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'attachment; filename="renovaciones_idi_it.ics"',
    },
  });
});
