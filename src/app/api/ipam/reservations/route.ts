import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { ASSET_CATEGORIES } from "@/lib/constants";
import type { AssetCategory } from "@prisma/client";

const schema = z.object({
  action: z.enum(["reserve", "adopt_rogue"]).default("reserve"),
  subnetId: z.coerce.number().int().positive(),
  ipAddress: z.string().trim().min(7),
  label: z.string().trim().min(2),
  macAddress: z.string().trim().optional().nullable(),
  category: z
    .enum(["COMPUTADORA", "SERVIDOR", "RED", "PERIFERICO", "TELEFONIA_IP", "OTRO"])
    .optional(),
  subcategory: z.string().trim().optional(),
});

async function nextCode(category: AssetCategory): Promise<string> {
  const prefix =
    ASSET_CATEGORIES.find((c) => c.value === category)?.prefix || "IT-OTR";
  const count = await prisma.asset.count({ where: { category } });
  let seq = count + 1;
  while (true) {
    const candidate = `${prefix}-${String(seq).padStart(3, "0")}`;
    const exists = await prisma.asset.findUnique({ where: { assetCode: candidate } });
    if (!exists) return candidate;
    seq++;
  }
}

export async function POST(req: NextRequest) {
  const { session, error } = await requireAuth(["ADMIN", "TECH"]);
  if (error) return error;

  const body = await req.json();
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }

  const d = parsed.data;
  if (d.action === "adopt_rogue") {
    const cat = d.category || "OTRO";
    const catMeta = ASSET_CATEGORIES.find((c) => c.value === cat);
    const assetCode = await nextCode(cat);
    const asset = await prisma.asset.create({
      data: {
        assetCode,
        name: d.label,
        category: cat,
        subcategory: d.subcategory || catMeta?.subcategories[0] || "Otro",
        status: "OPERATIVO",
        monitorEnabled: true,
        monitorHost: d.ipAddress,
        specs: {
          ipAddress: d.ipAddress,
          ...(d.macAddress ? { macAddress: d.macAddress } : {}),
        },
        notes: "Registrado desde detección en Mapa de Red (IPAM).",
      },
    });

    await logAudit({
      session,
      action: "ADOPT_ROGUE_HOST",
      entity: "Asset",
      entityId: asset.id,
      entityLabel: `${asset.assetCode} ${asset.name} (${d.ipAddress})`,
      req,
    });

    return NextResponse.json({ asset }, { status: 201 });
  }

  const reservation = await prisma.ipReservation.upsert({
    where: {
      subnetId_ipAddress: { subnetId: d.subnetId, ipAddress: d.ipAddress },
    },
    update: { label: d.label, macAddress: d.macAddress || null },
    create: {
      subnetId: d.subnetId,
      ipAddress: d.ipAddress,
      label: d.label,
      macAddress: d.macAddress || null,
    },
  });

  await logAudit({
    session,
    action: "RESERVE_IP",
    entity: "IpReservation",
    entityId: reservation.id,
    entityLabel: `${d.ipAddress} — ${d.label}`,
    req,
  });

  return NextResponse.json({ reservation }, { status: 201 });
}

export async function DELETE(req: NextRequest) {
  const { session, error } = await requireAuth(["ADMIN", "TECH"]);
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const id = Number(searchParams.get("id"));
  if (Number.isNaN(id)) {
    return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  }

  const existing = await prisma.ipReservation.findUnique({ where: { id } });
  await prisma.ipReservation.delete({ where: { id } });
  if (existing) {
    await logAudit({
      session,
      action: "DELETE",
      entity: "IpReservation",
      entityId: id,
      entityLabel: `${existing.ipAddress} — ${existing.label}`,
      req,
    });
  }
  return NextResponse.json({ ok: true });
}
