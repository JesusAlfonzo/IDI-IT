import { NextResponse } from "next/server";
import { prisma } from "@server/db/prisma";
import { logAudit } from "@server/security/audit";
import { encryptSecret } from "@server/security/crypto";
import { createVaultItemSchema } from "@/shared/schemas/vault";
import { parseJsonBody, withApiHandler } from "@/server/http/api-handler";

export const GET = withApiHandler(
  { name: "vault.items.get", roles: ["ADMIN", "TECH"] },
  async ({ req, session }) => {
    const { searchParams } = new URL(req.url);
    const folderId = searchParams.get("folderId");
    const assetId = searchParams.get("assetId");
    const search = searchParams.get("search")?.trim();

    const rows = await prisma.vaultItem.findMany({
      where: {
        ...(session.role === "TECH" ? { visibility: "COMPARTIDA" } : {}),
        ...(folderId && folderId !== "ALL" && !Number.isNaN(Number(folderId))
          ? { folderId: Number(folderId) }
          : {}),
        ...(assetId && !Number.isNaN(Number(assetId))
          ? { assetId: Number(assetId) }
          : {}),
        ...(search
          ? {
              OR: [
                { title: { contains: search, mode: "insensitive" } },
                { username: { contains: search, mode: "insensitive" } },
                { host: { contains: search, mode: "insensitive" } },
                { url: { contains: search, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      select: {
        id: true,
        folderId: true,
        title: true,
        kind: true,
        username: true,
        url: true,
        host: true,
        assetId: true,
        visibility: true,
        rotateEveryDays: true,
        passwordChangedAt: true,
        lastViewedAt: true,
        createdAt: true,
        updatedAt: true,
        folder: { select: { id: true, name: true } },
        asset: { select: { id: true, assetCode: true, name: true } },
      },
      orderBy: [{ title: "asc" }],
    });

    const now = Date.now();
    const items = rows.map((r) => {
      const daysSinceChange = Math.floor(
        (now - new Date(r.passwordChangedAt).getTime()) / (24 * 60 * 60 * 1000)
      );
      const rotationDue =
        r.rotateEveryDays != null && daysSinceChange >= r.rotateEveryDays;
      return { ...r, daysSinceChange, rotationDue };
    });

    return NextResponse.json({ items });
  }
);

export const POST = withApiHandler(
  { name: "vault.items.post", roles: ["ADMIN", "TECH"] },
  async ({ req, session }) => {
    const d = await parseJsonBody(req, createVaultItemSchema);
    const visibility =
      session.role === "ADMIN" ? d.visibility : ("COMPARTIDA" as const);

    const item = await prisma.vaultItem.create({
      data: {
        folderId: d.folderId || null,
        title: d.title,
        kind: d.kind,
        username: d.username || null,
        secretEnc: encryptSecret(d.secret),
        url: d.url || null,
        host: d.host || null,
        notesEnc: d.notes ? encryptSecret(d.notes) : null,
        assetId: d.assetId || null,
        visibility,
        rotateEveryDays: d.rotateEveryDays || null,
        createdById: session.userId,
        updatedById: session.userId,
      },
      select: {
        id: true,
        title: true,
        kind: true,
        visibility: true,
      },
    });

    await logAudit({
      session,
      action: "CREATE",
      entity: "VaultItem",
      entityId: item.id,
      entityLabel: item.title,
      after: {
        title: item.title,
        kind: item.kind,
        visibility: item.visibility,
        secret: "••••",
      },
      req,
    });

    return NextResponse.json({ item }, { status: 201 });
  }
);
