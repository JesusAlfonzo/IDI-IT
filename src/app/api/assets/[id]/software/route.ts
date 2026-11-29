import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@server/db/prisma";
import { requireAuth } from "@server/security/auth";
import { logAudit } from "@server/security/audit";

const softwareSchema = z.object({
  name: z.string().trim().min(1, "Nombre del software requerido"),
  version: z.string().trim().optional().nullable(),
  licenseType: z.string().trim().optional().nullable(),
  licenseKey: z.string().trim().optional().nullable(),
  expiryDate: z.string().optional().nullable(),
  notes: z.string().trim().optional().nullable(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireAuth(["ADMIN", "TECH"]);
  if (error) return error;

  const { id } = await context.params;
  const assetId = Number(id);
  if (Number.isNaN(assetId)) {
    return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  }

  try {
    const body = await req.json();
    const parsed = softwareSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos" },
        { status: 400 }
      );
    }

    const asset = await prisma.asset.findUnique({
      where: { id: assetId },
      select: { id: true },
    });
    if (!asset) {
      return NextResponse.json({ error: "Equipo no encontrado" }, { status: 404 });
    }

    const d = parsed.data;
    const software = await prisma.assetSoftware.create({
      data: {
        assetId,
        name: d.name,
        version: d.version || null,
        licenseType: d.licenseType || null,
        licenseKey: d.licenseKey || null,
        expiryDate: d.expiryDate ? new Date(d.expiryDate) : null,
        notes: d.notes || null,
      },
    });

    await logAudit({
      session,
      action: "CREATE",
      entity: "AssetSoftware",
      entityId: software.id,
      entityLabel: `${software.name} (Equipo #${assetId})`,
      after: {
        name: software.name,
        version: software.version,
        licenseKey: software.licenseKey ? "••••••••" : null,
      },
      req,
    });

    return NextResponse.json({ software }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "No se pudo agregar el software." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireAuth(["ADMIN", "TECH"]);
  if (error) return error;

  const { id } = await context.params;
  const assetId = Number(id);
  if (!Number.isInteger(assetId) || assetId <= 0) {
    return NextResponse.json({ error: "ID de equipo inválido" }, { status: 400 });
  }

  const { searchParams } = new URL(req.url);
  const softwareIdRaw = searchParams.get("softwareId");
  const softwareId = softwareIdRaw ? Number(softwareIdRaw) : NaN;
  if (!Number.isInteger(softwareId) || softwareId <= 0) {
    return NextResponse.json({ error: "softwareId inválido" }, { status: 400 });
  }

  const existing = await prisma.assetSoftware.findFirst({
    where: { id: softwareId, assetId },
  });
  if (!existing) {
    return NextResponse.json(
      { error: "Software no encontrado en este equipo" },
      { status: 404 }
    );
  }

  await prisma.assetSoftware.delete({ where: { id: existing.id } });
  await logAudit({
    session,
    action: "DELETE",
    entity: "AssetSoftware",
    entityId: existing.id,
    entityLabel: `${existing.name} (Equipo #${existing.assetId})`,
    req,
  });
  return NextResponse.json({ ok: true });
}
