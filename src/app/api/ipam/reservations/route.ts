import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@server/db/prisma";
import { createWithSequentialCode } from "@server/db/sequences";
import { logAudit } from "@server/security/audit";
import { ASSET_CATEGORIES } from "@shared/constants";
import type { AssetCategory } from "@prisma/client";
import {
  AppError,
  parseJsonBody,
  requireIntParam,
  withApiHandler,
} from "@/server/http/api-handler";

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

async function nextCode(category: AssetCategory, offset = 0): Promise<string> {
  const prefix =
    ASSET_CATEGORIES.find((c) => c.value === category)?.prefix || "IT-OTR";
  const count = await prisma.asset.count({ where: { category } });
  let seq = count + 1 + offset;
  while (true) {
    const candidate = `${prefix}-${String(seq).padStart(3, "0")}`;
    const exists = await prisma.asset.findUnique({ where: { assetCode: candidate } });
    if (!exists) return candidate;
    seq++;
  }
}

export const POST = withApiHandler(
  { name: "ipam.reservations.post", roles: ["ADMIN", "TECH"] },
  async ({ req, session }) => {
    const d = await parseJsonBody(req, schema);

    if (d.action === "adopt_rogue") {
      const cat = d.category || "OTRO";
      const catMeta = ASSET_CATEGORIES.find((c) => c.value === cat);
      const asset = await createWithSequentialCode({
        lockName: `asset:${cat}`,
        generateCode: (offset) => nextCode(cat, offset),
        createRecord: (assetCode) =>
          prisma.asset.create({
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
          }),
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
);

export const DELETE = withApiHandler(
  { name: "ipam.reservations.delete", roles: ["ADMIN", "TECH"] },
  async ({ req, session }) => {
    const { searchParams } = new URL(req.url);
    const id = requireIntParam(searchParams.get("id"), "ID de reserva");

    const existing = await prisma.ipReservation.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError("Reserva de IP no encontrada", 404, "NOT_FOUND");
    }

    await prisma.ipReservation.delete({ where: { id } });
    await logAudit({
      session,
      action: "DELETE",
      entity: "IpReservation",
      entityId: id,
      entityLabel: `${existing.ipAddress} — ${existing.label}`,
      req,
    });
    return NextResponse.json({ ok: true });
  }
);
