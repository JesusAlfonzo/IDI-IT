import { NextResponse } from "next/server";
import { unlockVault, getVaultUnlockTtl } from "@server/security/vault";
import { logAudit } from "@server/security/audit";
import { AppError, parseJsonBody, withApiHandler } from "@/server/http/api-handler";
import { z } from "zod";

const unlockSchema = z.object({
  password: z.string().min(1, "Ingresa tu contraseña."),
});

export const GET = withApiHandler(
  { name: "vault.unlock.status", roles: ["ADMIN", "TECH"] },
  async ({ session }) => {
    const ttlSeconds = await getVaultUnlockTtl(session);
    return NextResponse.json({
      unlocked: ttlSeconds > 0,
      ttlSeconds,
    });
  }
);

export const POST = withApiHandler(
  { name: "vault.unlock.post", roles: ["ADMIN", "TECH"] },
  async ({ req, session }) => {
    const { password } = await parseJsonBody(req, unlockSchema);

    const res = await unlockVault(session, password);
    await logAudit({
      session,
      action: res.ok ? "VAULT_UNLOCK" : "VAULT_UNLOCK_FAILED",
      entity: "Vault",
      entityLabel: "Desbloqueo temporal de bóveda (10 min)",
      req,
    });

    if (!res.ok) {
      if (res.status === 503) {
        return NextResponse.json(
          {
            error:
              res.error ||
              "Servicio Redis no disponible para desbloquear la bóveda temporal.",
            code: "SERVICE_UNAVAILABLE",
          },
          { status: 503 }
        );
      }
      if (res.status === 429) {
        return NextResponse.json(
          {
            error: res.error || "Demasiados intentos fallidos. Espera 15 minutos.",
            code: "RATE_LIMITED",
          },
          { status: 429 }
        );
      }
      if (res.status === 403) {
        throw new AppError(
          res.error || "Tu rol no tiene acceso a la bóveda.",
          403,
          "FORBIDDEN"
        );
      }
      throw new AppError(res.error || "Contraseña incorrecta.", 401, "UNAUTHORIZED");
    }

    return NextResponse.json(res);
  }
);
