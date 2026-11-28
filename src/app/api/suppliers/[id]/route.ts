import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@server/db/prisma";
import { logAudit } from "@server/security/audit";
import { annualizeAmount } from "@server/services/finance";
import {
  AppError,
  parseJsonBody,
  requireIntParam,
  withApiHandler,
} from "@/server/http/api-handler";

const updateSchema = z.object({
  name: z.string().trim().min(2).optional(),
  category: z.string().trim().optional().nullable(),
  taxId: z.string().trim().optional().nullable(),
  contactName: z.string().trim().optional().nullable(),
  phone: z.string().trim().optional().nullable(),
  email: z.string().trim().optional().nullable(),
  supportPhone: z.string().trim().optional().nullable(),
  supportEmail: z.string().trim().optional().nullable(),
  portalUrl: z.string().trim().optional().nullable(),
  accountNumber: z.string().trim().optional().nullable(),
  slaDescription: z.string().trim().optional().nullable(),
  notes: z.string().trim().optional().nullable(),
  active: z.boolean().optional(),
});

export const GET = withApiHandler<{ params: Promise<{ id: string }> }>(
  { name: "suppliers.id.get" },
  async ({ context }) => {
    const { id } = await context.params;
    const supplierId = requireIntParam(id, "ID de proveedor");

    const supplier = await prisma.supplier.findUnique({
      where: { id: supplierId },
      include: {
        licenses: {
          select: {
            id: true,
            name: true,
            seatsTotal: true,
            expiryDate: true,
            cost: true,
            currency: true,
            billingCycle: true,
          },
          orderBy: { name: "asc" },
        },
        contracts: {
          select: {
            id: true,
            title: true,
            type: true,
            endDate: true,
            cost: true,
            currency: true,
            billingCycle: true,
          },
          orderBy: { createdAt: "desc" },
        },
        stockItems: {
          select: {
            id: true,
            sku: true,
            name: true,
            unitCost: true,
            currency: true,
          },
        },
        assets: {
          select: {
            id: true,
            assetCode: true,
            name: true,
            category: true,
            purchaseCost: true,
            currency: true,
          },
        },
      },
    });

    if (!supplier) {
      throw new AppError("Proveedor no encontrado", 404, "NOT_FOUND");
    }

    let annualUsd = 0;
    let annualBs = 0;
    for (const l of supplier.licenses) {
      if (!l.cost) continue;
      const amt = annualizeAmount(Number(l.cost), l.billingCycle);
      if (l.currency === "USD") annualUsd += amt;
      else annualBs += amt;
    }
    for (const c of supplier.contracts) {
      if (!c.cost) continue;
      const amt = annualizeAmount(Number(c.cost), c.billingCycle);
      if (c.currency === "USD") annualUsd += amt;
      else annualBs += amt;
    }

    return NextResponse.json({
      supplier,
      annualRecurring: {
        USD: Math.round(annualUsd * 100) / 100,
        Bs: Math.round(annualBs * 100) / 100,
      },
    });
  }
);

export const PATCH = withApiHandler<{ params: Promise<{ id: string }> }>(
  { name: "suppliers.id.patch", roles: ["ADMIN", "TECH"] },
  async ({ req, context, session }) => {
    const { id } = await context.params;
    const supplierId = requireIntParam(id, "ID de proveedor");

    const before = await prisma.supplier.findUnique({ where: { id: supplierId } });
    if (!before) {
      throw new AppError("Proveedor no encontrado", 404, "NOT_FOUND");
    }

    const data = await parseJsonBody(req, updateSchema);
    const supplier = await prisma.supplier.update({
      where: { id: supplierId },
      data,
    });

    await logAudit({
      session,
      action: "UPDATE",
      entity: "Supplier",
      entityId: supplier.id,
      entityLabel: supplier.name,
      before: before as unknown as Record<string, unknown>,
      after: supplier as unknown as Record<string, unknown>,
      req,
    });

    return NextResponse.json({ supplier });
  }
);

export const DELETE = withApiHandler<{ params: Promise<{ id: string }> }>(
  { name: "suppliers.id.delete", roles: ["ADMIN"] },
  async ({ req, context, session }) => {
    const { id } = await context.params;
    const supplierId = requireIntParam(id, "ID de proveedor");

    const existing = await prisma.supplier.findUnique({ where: { id: supplierId } });
    if (!existing) {
      throw new AppError("Proveedor no encontrado", 404, "NOT_FOUND");
    }

    await prisma.supplier.delete({ where: { id: supplierId } });
    await logAudit({
      session,
      action: "DELETE",
      entity: "Supplier",
      entityId: supplierId,
      entityLabel: existing.name,
      req,
    });
    return NextResponse.json({ ok: true });
  }
);
