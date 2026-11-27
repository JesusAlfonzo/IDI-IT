import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { collectRenewals, generateIcsCalendar } from "@/lib/renewals";

export async function GET() {
  const { error } = await requireAuth();
  if (error) return error;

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
}
