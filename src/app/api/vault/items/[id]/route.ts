import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { encryptSecret } from "@/lib/crypto";
import { canAccessVaultItem } from "@/lib/vault";

const updateSchema = z.object({
  folderId: z.coerce.number().int().positive().optional().nullable(),
  title: z.string().trim().min(2).optional(),
  kind: z
    .enum(["LOGIN", "WIFI", "SERVIDOR", "CUENTA_CLOUD", "API_KEY", "NOTA_SEGURA"])
    .optional(),
  username: z.string().trim().optional().nullable(),
  secret: z.string().optional(),
  url: z.string().trim().optional().nullable(),
  host: z.string().trim().optional().nullable(),
  notes: z.string().trim().optional().nullable(),
  assetId: z.coerce.number().int().positive().optional().nullable(),
  visibility: z.enum(["COMPARTIDA", "SOLO_ADMIN"]).optional(),
  rotateEveryDays: z.coerce.number().int().positive().optional().nullable(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireAuth(["ADMIN", "TECH"]);
  if (error) return error;

  const { id } = await context.params;
  const itemId = Number(id);
  if (Number.isNaN(itemId)) {
    return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  }

  const existing = await prisma.vaultItem.findUnique({ where: { id: itemId } });
  if (!existing || !canAccessVaultItem(session.role, existing.visibility)) {
    return NextResponse.json({ error: "Credencial no encontrada" }, { status: 404 });
  }

  const body = await req.json();
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.errors[0]?.message || "Datos inválidos" },
      { status: 400 }
    );
  }

  const d = parsed.data;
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

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireAuth(["ADMIN"]);
  if (error) return error;

  const { id } = await context.params;
  const itemId = Number(id);
  if (Number.isNaN(itemId)) {
    return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  }

  const existing = await prisma.vaultItem.findUnique({ where: { id: itemId } });
  await prisma.vaultItem.delete({ where: { id: itemId } });
  if (existing) {
    await logAudit({
      session,
      action: "DELETE",
      entity: "VaultItem",
      entityId: itemId,
      entityLabel: existing.title,
      req,
    });
  }

  return NextResponse.json({ ok: true });
}
