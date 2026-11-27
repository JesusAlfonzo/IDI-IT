import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { advanceRenewalDate } from "@/lib/licenses";
import { computeContractNoticeDeadline } from "@/lib/renewals";
import { invalidateCache, DASHBOARD_CACHE_KEY } from "@/lib/redis";

const updateSchema = z.object({
  action: z.enum(["renew"]).optional(),
  title: z.string().trim().min(2).optional(),
  contractNumber: z.string().trim().optional().nullable(),
  type: z
    .enum([
      "INTERNET",
      "TELEFONIA",
      "MANTENIMIENTO",
      "SOPORTE",
      "RENTA_EQUIPOS",
      "HOSTING_CLOUD",
      "SEGURIDAD",
      "OTRO",
    ])
    .optional(),
  supplierId: z.coerce.number().int().positive().optional().nullable(),
  startDate: z.string().optional(),
  endDate: z.string().optional().nullable(),
  noticeDays: z.coerce.number().int().min(0).optional(),
  autoRenew: z.boolean().optional(),
  cost: z.coerce.number().nonnegative().optional().nullable(),
  currency: z.enum(["USD", "Bs"]).optional(),
  billingCycle: z.enum(["MENSUAL", "TRIMESTRAL", "ANUAL", "UNICO"]).optional(),
  coverage: z.string().trim().optional().nullable(),
  documentUrl: z.string().trim().optional().nullable(),
  notes: z.string().trim().optional().nullable(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { error } = await requireAuth();
  if (error) return error;

  const { id } = await context.params;
  const contractId = Number(id);
  if (Number.isNaN(contractId)) {
    return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  }

  const contract = await prisma.contract.findUnique({
    where: { id: contractId },
    include: {
      supplier: { select: { id: true, name: true, supportPhone: true, supportEmail: true } },
      attachments: { orderBy: { createdAt: "desc" } },
    },
  });

  if (!contract) {
    return NextResponse.json({ error: "Contrato no encontrado" }, { status: 404 });
  }

  return NextResponse.json({
    contract: {
      ...contract,
      noticeDeadline: contract.endDate
        ? computeContractNoticeDeadline(contract.endDate, contract.noticeDays).toISOString()
        : null,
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
  const contractId = Number(id);
  if (Number.isNaN(contractId)) {
    return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  }

  const existing = await prisma.contract.findUnique({ where: { id: contractId } });
  if (!existing) {
    return NextResponse.json({ error: "Contrato no encontrado" }, { status: 404 });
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
  const data: Record<string, unknown> = {};
  if (d.action === "renew") {
    data.endDate = advanceRenewalDate(existing.endDate, existing.billingCycle);
  } else {
    if (d.title !== undefined) data.title = d.title;
    if (d.contractNumber !== undefined) data.contractNumber = d.contractNumber || null;
    if (d.type !== undefined) data.type = d.type;
    if (d.supplierId !== undefined) data.supplierId = d.supplierId || null;
    if (d.startDate !== undefined) data.startDate = new Date(d.startDate);
    if (d.endDate !== undefined) data.endDate = d.endDate ? new Date(d.endDate) : null;
    if (d.noticeDays !== undefined) data.noticeDays = d.noticeDays;
    if (d.autoRenew !== undefined) data.autoRenew = d.autoRenew;
    if (d.cost !== undefined) data.cost = d.cost ?? null;
    if (d.currency !== undefined) data.currency = d.currency;
    if (d.billingCycle !== undefined) data.billingCycle = d.billingCycle;
    if (d.coverage !== undefined) data.coverage = d.coverage || null;
    if (d.documentUrl !== undefined) data.documentUrl = d.documentUrl || null;
    if (d.notes !== undefined) data.notes = d.notes || null;
  }

  const contract = await prisma.contract.update({
    where: { id: contractId },
    data,
  });

  await logAudit({
    session,
    action: d.action === "renew" ? "RENEW" : "UPDATE",
    entity: "Contract",
    entityId: contract.id,
    entityLabel: contract.title,
    before: { endDate: existing.endDate, cost: existing.cost },
    after: { endDate: contract.endDate, cost: contract.cost },
    req,
  });

  await invalidateCache(DASHBOARD_CACHE_KEY);
  return NextResponse.json({ contract });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireAuth(["ADMIN"]);
  if (error) return error;

  const { id } = await context.params;
  const contractId = Number(id);
  if (Number.isNaN(contractId)) {
    return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  }

  const existing = await prisma.contract.findUnique({ where: { id: contractId } });
  await prisma.contract.delete({ where: { id: contractId } });
  if (existing) {
    await logAudit({
      session,
      action: "DELETE",
      entity: "Contract",
      entityId: contractId,
      entityLabel: existing.title,
      req,
    });
  }
  await invalidateCache(DASHBOARD_CACHE_KEY);
  return NextResponse.json({ ok: true });
}
