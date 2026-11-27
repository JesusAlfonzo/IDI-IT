import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { isVaultUnlocked, canAccessVaultItem } from "@/lib/vault";
import { decryptSecret } from "@/lib/crypto";
import { logAudit } from "@/lib/audit";
import { evaluatePasswordStrength } from "@/lib/password-generator";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireAuth(["ADMIN", "TECH"]);
  if (error) return error;

  const unlocked = await isVaultUnlocked(session);
  if (!unlocked) {
    return NextResponse.json(
      {
        error: "Bóveda bloqueada. Confirma tu contraseña del sistema para revelar secretos.",
        locked: true,
      },
      { status: 423 }
    );
  }

  const { id } = await context.params;
  const itemId = Number(id);
  if (Number.isNaN(itemId)) {
    return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  }

  const item = await prisma.vaultItem.findUnique({ where: { id: itemId } });
  if (!item || !canAccessVaultItem(session.role, item.visibility)) {
    return NextResponse.json({ error: "Credencial no encontrada" }, { status: 404 });
  }

  const secret = decryptSecret(item.secretEnc);
  const notes = item.notesEnc ? decryptSecret(item.notesEnc) : null;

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
