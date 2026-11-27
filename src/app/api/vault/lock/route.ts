import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { lockVault } from "@/lib/vault";
import { logAudit } from "@/lib/audit";

export async function POST(req: NextRequest) {
  const { session, error } = await requireAuth(["ADMIN", "TECH"]);
  if (error) return error;

  await lockVault(session);
  await logAudit({
    session,
    action: "VAULT_LOCK",
    entity: "Vault",
    entityLabel: "Bloqueo manual de bóveda",
    req,
  });

  return NextResponse.json({ ok: true, unlocked: false });
}
