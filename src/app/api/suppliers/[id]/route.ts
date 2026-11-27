import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { annualizeAmount } from "@/lib/finance";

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

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { error } = await requireAuth();
  if (error) return error;

  const { id } = await context.params;
  const supplierId = Number(id);
  if (Number.isNaN(supplierId)) {
    return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  }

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
    return NextResponse.json({ error: "Proveedor no encontrado" }, { status: 404 });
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

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireAuth(["ADMIN", "TECH"]);
  if (error) return error;

  const { id } = await context.params;
  const supplierId = Number(id);
  if (Number.isNaN(supplierId)) {
    return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  }

  const before = await prisma.supplier.findUnique({ where: { id: supplierId } });
  if (!before) {
    return NextResponse.json({ error: "Proveedor no encontrado" }, { status: 404 });
  }

  const body = await req.json();
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.errors[0]?.message || "Datos inválidos" },
      { status: 400 }
    );
  }

  const supplier = await prisma.supplier.update({
    where: { id: supplierId },
    data: parsed.data,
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

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireAuth(["ADMIN"]);
  if (error) return error;

  const { id } = await context.params;
  const supplierId = Number(id);
  if (Number.isNaN(supplierId)) {
    return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  }

  const existing = await prisma.supplier.findUnique({ where: { id: supplierId } });
  await prisma.supplier.delete({ where: { id: supplierId } });
  if (existing) {
    await logAudit({
      session,
      action: "DELETE",
      entity: "Supplier",
      entityId: supplierId,
      entityLabel: existing.name,
      req,
    });
  }
  return NextResponse.json({ ok: true });
}
