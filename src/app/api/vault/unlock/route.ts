import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { unlockVault, getVaultUnlockTtl } from "@/lib/vault";
import { logAudit } from "@/lib/audit";

export async function GET() {
  const { session, error } = await requireAuth(["ADMIN", "TECH"]);
  if (error) return error;

  const ttlSeconds = await getVaultUnlockTtl(session);
  return NextResponse.json({
    unlocked: ttlSeconds > 0,
    ttlSeconds,
  });
}

export async function POST(req: NextRequest) {
  const { session, error } = await requireAuth(["ADMIN", "TECH"]);
  if (error) return error;

  const { password } = (await req.json().catch(() => ({}))) as { password?: string };
  if (!password) {
    return NextResponse.json({ error: "Ingresa tu contraseña." }, { status: 400 });
  }

  const res = await unlockVault(session, password);
  await logAudit({
    session,
    action: res.ok ? "VAULT_UNLOCK" : "VAULT_UNLOCK_FAILED",
    entity: "Vault",
    entityLabel: "Desbloqueo temporal de bóveda (10 min)",
    req,
  });

  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: 401 });
  }

  return NextResponse.json(res);
}
