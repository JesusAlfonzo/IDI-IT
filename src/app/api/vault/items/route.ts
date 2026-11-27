import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { encryptSecret } from "@/lib/crypto";

const itemSchema = z.object({
  folderId: z.coerce.number().int().positive().optional().nullable(),
  title: z.string().trim().min(2, "Título requerido"),
  kind: z
    .enum(["LOGIN", "WIFI", "SERVIDOR", "CUENTA_CLOUD", "API_KEY", "NOTA_SEGURA"])
    .default("LOGIN"),
  username: z.string().trim().optional().nullable(),
  secret: z.string().min(1, "La contraseña / clave es requerida"),
  url: z.string().trim().optional().nullable(),
  host: z.string().trim().optional().nullable(),
  notes: z.string().trim().optional().nullable(),
  assetId: z.coerce.number().int().positive().optional().nullable(),
  visibility: z.enum(["COMPARTIDA", "SOLO_ADMIN"]).default("COMPARTIDA"),
  rotateEveryDays: z.coerce.number().int().positive().optional().nullable(),
});

export async function GET(req: NextRequest) {
  const { session, error } = await requireAuth(["ADMIN", "TECH"]);
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const folderId = searchParams.get("folderId");
  const assetId = searchParams.get("assetId");
  const search = searchParams.get("search")?.trim();

  const rows = await prisma.vaultItem.findMany({
    where: {
      ...(session.role === "TECH" ? { visibility: "COMPARTIDA" } : {}),
      ...(folderId && folderId !== "ALL" ? { folderId: Number(folderId) } : {}),
      ...(assetId ? { assetId: Number(assetId) } : {}),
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

export async function POST(req: NextRequest) {
  const { session, error } = await requireAuth(["ADMIN", "TECH"]);
  if (error) return error;

  try {
    const body = await req.json();
    const parsed = itemSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Datos inválidos" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    // Un técnico no puede crear credenciales SOLO_ADMIN que él mismo no vería
    const visibility = session.role === "ADMIN" ? d.visibility : "COMPARTIDA";

    const created = await prisma.vaultItem.create({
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
        folderId: true,
      },
    });

    await logAudit({
      session,
      action: "CREATE",
      entity: "VaultItem",
      entityId: created.id,
      entityLabel: created.title,
      after: {
        title: created.title,
        kind: created.kind,
        visibility: created.visibility,
        secret: "••••",
      },
      req,
    });

    return NextResponse.json({ item: created }, { status: 201 });
  } catch (err) {
    console.error("Create vault item error:", err);
    return NextResponse.json(
      { error: "No se pudo guardar la credencial." },
      { status: 500 }
    );
  }
}
