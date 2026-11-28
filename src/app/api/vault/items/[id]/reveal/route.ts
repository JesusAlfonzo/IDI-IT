import { NextResponse } from "next/server";
import { prisma } from "@server/db/prisma";
import { isVaultUnlocked, canAccessVaultItem } from "@server/security/vault";
import { logAudit } from "@server/security/audit";
import { evaluatePasswordStrength } from "@/lib/password-generator";
import {
  AppError,
  requireIntParam,
  safeDecryptSecret,
  withApiHandler,
} from "@/server/http/api-handler";

export const GET = withApiHandler<{ params: Promise<{ id: string }> }>(
  { name: "vault.items.reveal", roles: ["ADMIN", "TECH"] },
  async ({ req, context, session }) => {
    const unlocked = await isVaultUnlocked(session);
    if (!unlocked) {
      throw new AppError(
        "Bóveda bloqueada. Confirma tu contraseña del sistema para revelar secretos.",
        423,
        "VAULT_LOCKED",
        { extra: { locked: true } }
      );
    }

    const { id } = await context.params;
    const itemId = requireIntParam(id, "ID de credencial");

    const item = await prisma.vaultItem.findUnique({ where: { id: itemId } });
    if (!item || !canAccessVaultItem(session.role, item.visibility)) {
      throw new AppError("Credencial no encontrada", 404, "NOT_FOUND");
    }

    const secret = safeDecryptSecret(item.secretEnc, "secreto de bóveda");
    const notes = item.notesEnc
      ? safeDecryptSecret(item.notesEnc, "notas de bóveda")
      : null;

    await prisma.vaultItem.update({
      where: { id: itemId },
      data: { lastViewedAt: new Date() },
    });

    await logAudit({
      session,
      action: "VIEW_SECRET",
      entity: "VaultItem",
      entityId: item.id,
      entityLabel: item.title,
      req,
    });

    const accessHistory = await prisma.auditLog.findMany({
      where: {
        entity: "VaultItem",
        entityId: String(item.id),
        action: { in: ["VIEW_SECRET", "PASSWORD_CHANGE", "CREATE"] },
      },
      orderBy: { createdAt: "desc" },
      take: 15,
      select: { id: true, userName: true, action: true, createdAt: true, ip: true },
    });

    return NextResponse.json({
      secret,
      notes,
      strength: evaluatePasswordStrength(secret),
      accessHistory,
    });
  }
);
