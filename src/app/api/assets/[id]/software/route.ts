import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";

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
  const { error } = await requireAuth(["ADMIN", "TECH"]);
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
        { error: parsed.error.errors[0]?.message || "Datos inválidos" },
        { status: 400 }
      );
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

    return NextResponse.json({ software }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "No se pudo agregar el software." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const { error } = await requireAuth(["ADMIN", "TECH"]);
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const softwareId = Number(searchParams.get("softwareId"));
  if (Number.isNaN(softwareId)) {
    return NextResponse.json({ error: "softwareId inválido" }, { status: 400 });
  }

  await prisma.assetSoftware.delete({ where: { id: softwareId } });
  return NextResponse.json({ ok: true });
}
