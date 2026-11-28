import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@server/db/prisma";
import { requireAuth } from "@server/security/auth";
import { logAudit } from "@server/security/audit";
import { computeContractNoticeDeadline } from "@server/jobs/renewals";
import { annualizeAmount } from "@server/services/finance";
import { invalidateCache, DASHBOARD_CACHE_KEY } from "@server/db/redis";

const contractSchema = z.object({
  title: z.string().trim().min(2, "Título del contrato requerido"),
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
    .default("OTRO"),
  supplierId: z.coerce.number().int().positive().optional().nullable(),
  startDate: z.string().min(1, "Fecha de inicio requerida"),
  endDate: z.string().optional().nullable(),
  noticeDays: z.coerce.number().int().min(0).default(30),
  autoRenew: z.boolean().optional().default(false),
  cost: z.coerce.number().nonnegative().optional().nullable(),
  currency: z.enum(["USD", "Bs"]).default("USD"),
  billingCycle: z.enum(["MENSUAL", "TRIMESTRAL", "ANUAL", "UNICO"]).default("MENSUAL"),
  coverage: z.string().trim().optional().nullable(),
  documentUrl: z.string().trim().optional().nullable(),
  notes: z.string().trim().optional().nullable(),
});

export async function GET() {
  const { error } = await requireAuth();
  if (error) return error;

  const rows = await prisma.contract.findMany({
    include: {
      supplier: { select: { id: true, name: true } },
      _count: { select: { attachments: true } },
    },
    orderBy: [{ endDate: "asc" }, { createdAt: "desc" }],
  });

  const contracts = rows.map((c) => ({
    ...c,
    noticeDeadline: c.endDate
      ? computeContractNoticeDeadline(c.endDate, c.noticeDays).toISOString()
      : null,
    annualCost: c.cost ? annualizeAmount(Number(c.cost), c.billingCycle) : 0,
  }));

  return NextResponse.json({ contracts });
}

export async function POST(req: NextRequest) {
  const { session, error } = await requireAuth(["ADMIN", "TECH"]);
  if (error) return error;

  try {
    const body = await req.json();
    const parsed = contractSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const contract = await prisma.contract.create({
      data: {
        title: d.title,
        contractNumber: d.contractNumber || null,
        type: d.type,
        supplierId: d.supplierId || null,
        startDate: new Date(d.startDate),
        endDate: d.endDate ? new Date(d.endDate) : null,
        noticeDays: d.noticeDays,
        autoRenew: d.autoRenew,
        cost: d.cost ?? null,
        currency: d.currency,
        billingCycle: d.billingCycle,
        coverage: d.coverage || null,
        documentUrl: d.documentUrl || null,
        notes: d.notes || null,
      },
      include: { supplier: { select: { id: true, name: true } } },
    });

    await logAudit({
      session,
      action: "CREATE",
      entity: "Contract",
      entityId: contract.id,
      entityLabel: contract.title,
      after: {
        title: contract.title,
        type: contract.type,
        cost: contract.cost,
        currency: contract.currency,
        endDate: contract.endDate,
      },
      req,
    });

    await invalidateCache(DASHBOARD_CACHE_KEY);
    return NextResponse.json({ contract }, { status: 201 });
  } catch (err) {
    console.error("Create contract error:", err);
    return NextResponse.json(
      { error: "No se pudo crear el contrato." },
      { status: 500 }
    );
  }
}
