import { NextResponse } from "next/server";
import { prisma } from "@server/db/prisma";
import { logAudit } from "@server/security/audit";
import { encryptSecret } from "@server/security/crypto";
import { canAccessVaultItem, isVaultUnlocked } from "@server/security/vault";
import { updateVaultItemSchema } from "@/shared/schemas/vault";
import {
  AppError,
  parseJsonBody,
  requireIntParam,
  withApiHandler,
} from "@/server/http/api-handler";

const VAULT_LOCKED_MESSAGE =
  "La bóveda está bloqueada. Desbloquéala primero para modificar o eliminar credenciales.";

export const PATCH = withApiHandler<{ params: Promise<{ id: string }> }>(
  { name: "vault.items.patch", roles: ["ADMIN", "TECH"] },
  async ({ req, context, session }) => {
    if (!(await isVaultUnlocked(session))) {
      return NextResponse.json(
        { error: VAULT_LOCKED_MESSAGE, code: "FORBIDDEN" },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const itemId = requireIntParam(id, "ID de credencial");

    const existing = await prisma.vaultItem.findUnique({ where: { id: itemId } });
    if (!existing || !canAccessVaultItem(session.role, existing.visibility)) {
      throw new AppError("Credencial no encontrada", 404, "NOT_FOUND");
    }

    const d = await parseJsonBody(req, updateVaultItemSchema);
    const data: Record<string, unknown> = { updatedById: session.userId };
    if (d.folderId !== undefined) data.folderId = d.folderId || null;
    if (d.title !== undefined) data.title = d.title;
    if (d.kind !== undefined) data.kind = d.kind;
    if (d.username !== undefined) data.username = d.username || null;
    if (d.url !== undefined) data.url = d.url || null;
    if (d.host !== undefined) data.host = d.host || null;
    if (d.assetId !== undefined) data.assetId = d.assetId || null;
    if (d.rotateEveryDays !== undefined) data.rotateEveryDays = d.rotateEveryDays || null;
    if (d.visibility !== undefined && session.role === "ADMIN") {
      data.visibility = d.visibility;
    }
    if (d.secret && d.secret.length > 0) {
      data.secretEnc = encryptSecret(d.secret);
      data.passwordChangedAt = new Date();
    }
    if (d.notes !== undefined) {
      data.notesEnc = d.notes ? encryptSecret(d.notes) : null;
    }

    const updated = await prisma.vaultItem.update({
      where: { id: itemId },
      data,
      select: { id: true, title: true, kind: true, visibility: true },
    });

    await logAudit({
      session,
      action: d.secret ? "PASSWORD_CHANGE" : "UPDATE",
      entity: "VaultItem",
      entityId: updated.id,
      entityLabel: updated.title,
      before: { title: existing.title, visibility: existing.visibility },
      after: {
        title: updated.title,
        visibility: updated.visibility,
        ...(d.secret ? { secret: "••••" } : {}),
      },
      req,
    });

    return NextResponse.json({ item: updated });
  }
);

export const DELETE = withApiHandler<{ params: Promise<{ id: string }> }>(
  { name: "vault.items.delete", roles: ["ADMIN"] },
  async ({ req, context, session }) => {
    if (!(await isVaultUnlocked(session))) {
      return NextResponse.json(
        { error: VAULT_LOCKED_MESSAGE, code: "FORBIDDEN" },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const itemId = requireIntParam(id, "ID de credencial");

    const existing = await prisma.vaultItem.findUnique({ where: { id: itemId } });
    if (!existing) {
      throw new AppError("Credencial no encontrada", 404, "NOT_FOUND");
    }

    await prisma.vaultItem.delete({ where: { id: itemId } });
    await logAudit({
      session,
      action: "DELETE",
      entity: "VaultItem",
      entityId: itemId,
      entityLabel: existing.title,
      req,
    });

    return NextResponse.json({ ok: true });
  }
);
