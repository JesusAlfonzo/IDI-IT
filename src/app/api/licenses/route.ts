import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@server/db/prisma";
import { requireAuth } from "@server/security/auth";
import { logAudit } from "@server/security/audit";
import { encryptSecret } from "@server/security/crypto";
import { evaluateLicenseSeats } from "@server/services/licenses";
import { annualizeAmount } from "@server/services/finance";
import { invalidateCache, DASHBOARD_CACHE_KEY } from "@server/db/redis";

const licenseSchema = z.object({
  name: z.string().trim().min(2, "Nombre de licencia requerido"),
  vendor: z.string().trim().optional().nullable(),
  matchPattern: z.string().trim().max(500).optional().nullable(),
  supplierId: z.coerce.number().int().positive().optional().nullable(),
  licenseType: z
    .enum(["SUSCRIPCION", "PERPETUA", "OEM", "VOLUMEN", "GRATUITA"])
    .default("SUSCRIPCION"),
  seatsTotal: z.coerce.number().int().min(1).default(1),
  licenseKey: z.string().trim().optional().nullable(),
  accountEmail: z.string().trim().optional().nullable(),
  startDate: z.string().optional().nullable(),
  expiryDate: z.string().optional().nullable(),
  autoRenew: z.boolean().optional().default(false),
  cost: z.coerce.number().nonnegative().optional().nullable(),
  currency: z.enum(["USD", "Bs"]).default("USD"),
  billingCycle: z.enum(["MENSUAL", "TRIMESTRAL", "ANUAL", "UNICO"]).default("ANUAL"),
  notes: z.string().trim().optional().nullable(),
});

export async function GET() {
  const { error } = await requireAuth();
  if (error) return error;

  const rows = await prisma.license.findMany({
    include: {
      supplier: { select: { id: true, name: true } },
      _count: { select: { seats: { where: { releasedAt: null } } } },
    },
    orderBy: [{ expiryDate: "asc" }, { name: "asc" }],
  });

  const licenses = rows.map((r) => {
    const seatMeta = evaluateLicenseSeats(r.seatsTotal, r._count.seats);
    const { licenseKeyEnc, ...safe } = r;
    return {
      ...safe,
      hasKey: Boolean(licenseKeyEnc),
      ...seatMeta,
      annualCost: r.cost ? annualizeAmount(Number(r.cost), r.billingCycle) : 0,
    };
  });

  return NextResponse.json({ licenses });
}

export async function POST(req: NextRequest) {
  const { session, error } = await requireAuth(["ADMIN", "TECH"]);
  if (error) return error;

  try {
    const body = await req.json();
    const parsed = licenseSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const created = await prisma.license.create({
      data: {
        name: d.name,
        vendor: d.vendor || null,
        matchPattern: d.matchPattern || null,
        supplierId: d.supplierId || null,
        licenseType: d.licenseType,
        seatsTotal: d.seatsTotal,
        licenseKeyEnc: d.licenseKey ? encryptSecret(d.licenseKey) : null,
        accountEmail: d.accountEmail || null,
        startDate: d.startDate ? new Date(d.startDate) : null,
        expiryDate: d.expiryDate ? new Date(d.expiryDate) : null,
        autoRenew: d.autoRenew,
        cost: d.cost ?? null,
        currency: d.currency,
        billingCycle: d.billingCycle,
        notes: d.notes || null,
      },
    });

    const { licenseKeyEnc, ...safe } = created;
    await logAudit({
      session,
      action: "CREATE",
      entity: "License",
      entityId: created.id,
      entityLabel: created.name,
      after: {
        name: created.name,
        seatsTotal: created.seatsTotal,
        cost: created.cost,
        currency: created.currency,
        ...(licenseKeyEnc ? { licenseKey: "••••" } : {}),
      },
      req,
    });

    await invalidateCache(DASHBOARD_CACHE_KEY);
    return NextResponse.json(
      { license: { ...safe, hasKey: Boolean(licenseKeyEnc) } },
      { status: 201 }
    );
  } catch (err) {
    console.error("Create license error:", err);
    return NextResponse.json(
      { error: "No se pudo crear la licencia." },
      { status: 500 }
    );
  }
}
