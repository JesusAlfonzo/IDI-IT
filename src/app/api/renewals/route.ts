import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { collectRenewals } from "@/lib/renewals";

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const fromParam = searchParams.get("from");
  const toParam = searchParams.get("to");

  const now = new Date();
  const from = fromParam
    ? new Date(fromParam)
    : new Date(now.getFullYear(), now.getMonth(), 1);
  const to = toParam
    ? new Date(toParam)
    : new Date(now.getTime() + 95 * 24 * 60 * 60 * 1000);

  const events = await collectRenewals(from, to, now);
  return NextResponse.json({ events });
}
