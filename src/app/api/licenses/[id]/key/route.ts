import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@server/db/prisma";
import { isVaultUnlocked } from "@server/security/vault";
import { logAudit } from "@server/security/audit";
import {
  AppError,
  requireIntParam,
  safeDecryptSecret,
  withApiHandler,
} from "@/server/http/api-handler";

export const GET = withApiHandler<{ params: Promise<{ id: string }> }>(
  { name: "licenses.key.get", roles: ["ADMIN", "TECH"] },
  async ({ req, context, session }) => {
    const unlocked = await isVaultUnlocked(session);
    if (!unlocked) {
      throw new AppError(
        "Bóveda bloqueada. Confirma tu contraseña para ver claves.",
        423,
        "VAULT_LOCKED",
        { extra: { locked: true } }
      );
    }

    const { id } = await context.params;
    const licenseId = requireIntParam(id, "ID de licencia");

    const lic = await prisma.license.findUnique({ where: { id: licenseId } });
    if (!lic || !lic.licenseKeyEnc) {
      throw new AppError(
        "Esta licencia no tiene clave guardada.",
        404,
        "NOT_FOUND"
      );
    }

    const licenseKey = safeDecryptSecret(lic.licenseKeyEnc, "clave de licencia");

    await logAudit({
      session,
      action: "VIEW_SECRET",
      entity: "License",
      entityId: lic.id,
      entityLabel: `Clave de licencia: ${lic.name}`,
      req: req as NextRequest,
    });

    return NextResponse.json({ licenseKey });
  }
);
