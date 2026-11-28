import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@server/db/prisma";
import { logAudit } from "@server/security/audit";
import { encryptSecret } from "@server/security/crypto";
import { evaluateLicenseSeats, advanceRenewalDate } from "@server/services/licenses";
import { invalidateCache, DASHBOARD_CACHE_KEY } from "@server/db/redis";
import {
  AppError,
  parseJsonBody,
  parseOptionalDate,
  requireIntParam,
  withApiHandler,
} from "@/server/http/api-handler";

const updateSchema = z.object({
  action: z.enum(["renew"]).optional(),
  name: z.string().trim().min(2).optional(),
  vendor: z.string().trim().optional().nullable(),
  supplierId: z.coerce.number().int().positive().optional().nullable(),
  licenseType: z
    .enum(["SUSCRIPCION", "PERPETUA", "OEM", "VOLUMEN", "GRATUITA"])
    .optional(),
  seatsTotal: z.coerce.number().int().min(1).optional(),
  licenseKey: z.string().trim().optional().nullable(),
  accountEmail: z.string().trim().optional().nullable(),
  startDate: z.string().optional().nullable(),
  expiryDate: z.string().optional().nullable(),
  autoRenew: z.boolean().optional(),
  cost: z.coerce.number().nonnegative().optional().nullable(),
  currency: z.enum(["USD", "Bs"]).optional(),
  billingCycle: z.enum(["MENSUAL", "TRIMESTRAL", "ANUAL", "UNICO"]).optional(),
  notes: z.string().trim().optional().nullable(),
});

export const GET = withApiHandler<{ params: Promise<{ id: string }> }>(
  { name: "licenses.id.get" },
  async ({ context }) => {
    const { id } = await context.params;
    const licenseId = requireIntParam(id, "ID de licencia");

    const lic = await prisma.license.findUnique({
      where: { id: licenseId },
      include: {
        supplier: {
          select: { id: true, name: true, supportPhone: true, supportEmail: true },
        },
        seats: {
          include: {
            asset: { select: { id: true, assetCode: true, name: true, category: true } },
            employee: { select: { id: true, fullName: true, position: true } },
          },
          orderBy: [{ releasedAt: "asc" }, { assignedAt: "desc" }],
        },
      },
    });

    if (!lic) {
      throw new AppError("Licencia no encontrada", 404, "NOT_FOUND");
    }

    const activeCount = lic.seats.filter((s) => !s.releasedAt).length;
    const seatMeta = evaluateLicenseSeats(lic.seatsTotal, activeCount);
    const { licenseKeyEnc, ...safe } = lic;

    return NextResponse.json({
      license: { ...safe, hasKey: Boolean(licenseKeyEnc), ...seatMeta },
    });
  }
);

export const PATCH = withApiHandler<{ params: Promise<{ id: string }> }>(
  { name: "licenses.id.patch", roles: ["ADMIN", "TECH"] },
  async ({ req, context, session }) => {
    const { id } = await context.params;
    const licenseId = requireIntParam(id, "ID de licencia");

    const existing = await prisma.license.findUnique({ where: { id: licenseId } });
    if (!existing) {
      throw new AppError("Licencia no encontrada", 404, "NOT_FOUND");
    }

    const d = await parseJsonBody(req, updateSchema);
    const data: Record<string, unknown> = {};

    if (d.action === "renew") {
      data.expiryDate = advanceRenewalDate(existing.expiryDate, existing.billingCycle);
    } else {
      if (d.name !== undefined) data.name = d.name;
      if (d.vendor !== undefined) data.vendor = d.vendor || null;
      if (d.supplierId !== undefined) data.supplierId = d.supplierId || null;
      if (d.licenseType !== undefined) data.licenseType = d.licenseType;
      if (d.seatsTotal !== undefined) data.seatsTotal = d.seatsTotal;
      if (d.licenseKey !== undefined) {
        data.licenseKeyEnc = d.licenseKey ? encryptSecret(d.licenseKey) : null;
      }
      if (d.accountEmail !== undefined) data.accountEmail = d.accountEmail || null;
      if (d.startDate !== undefined)
        data.startDate = parseOptionalDate(d.startDate, "Fecha de inicio");
      if (d.expiryDate !== undefined)
        data.expiryDate = parseOptionalDate(d.expiryDate, "Fecha de vencimiento");
      if (d.autoRenew !== undefined) data.autoRenew = d.autoRenew;
      if (d.cost !== undefined) data.cost = d.cost ?? null;
      if (d.currency !== undefined) data.currency = d.currency;
      if (d.billingCycle !== undefined) data.billingCycle = d.billingCycle;
      if (d.notes !== undefined) data.notes = d.notes || null;
    }

    const updated = await prisma.license.update({
      where: { id: licenseId },
      data,
    });

    const { licenseKeyEnc, ...safe } = updated;
    await logAudit({
      session,
      action: d.action === "renew" ? "RENEW" : "UPDATE",
      entity: "License",
      entityId: updated.id,
      entityLabel: updated.name,
      before: {
        seatsTotal: existing.seatsTotal,
        expiryDate: existing.expiryDate,
        cost: existing.cost,
      },
      after: {
        seatsTotal: updated.seatsTotal,
        expiryDate: updated.expiryDate,
        cost: updated.cost,
        ...(d.licenseKey !== undefined ? { licenseKey: "••••" } : {}),
      },
      req,
    });

    await invalidateCache(DASHBOARD_CACHE_KEY);
    return NextResponse.json({
      license: { ...safe, hasKey: Boolean(licenseKeyEnc) },
    });
  }
);

export const DELETE = withApiHandler<{ params: Promise<{ id: string }> }>(
  { name: "licenses.id.delete", roles: ["ADMIN"] },
  async ({ req, context, session }) => {
    const { id } = await context.params;
    const licenseId = requireIntParam(id, "ID de licencia");

    const existing = await prisma.license.findUnique({ where: { id: licenseId } });
    if (!existing) {
      throw new AppError("Licencia no encontrada", 404, "NOT_FOUND");
    }

    await prisma.license.delete({ where: { id: licenseId } });
    await logAudit({
      session,
      action: "DELETE",
      entity: "License",
      entityId: licenseId,
      entityLabel: existing.name,
      req,
    });
    await invalidateCache(DASHBOARD_CACHE_KEY);
    return NextResponse.json({ ok: true });
  }
);
