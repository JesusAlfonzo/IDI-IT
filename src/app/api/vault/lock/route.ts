import { NextResponse } from "next/server";
import { lockVault } from "@server/security/vault";
import { logAudit } from "@server/security/audit";
import { withApiHandler } from "@/server/http/api-handler";

export const POST = withApiHandler(
  { name: "vault.lock", roles: ["ADMIN", "TECH"] },
  async ({ req, session }) => {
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
);
