import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@server/db/prisma";
import { requireAuth } from "@server/security/auth";
import { logAudit } from "@server/security/audit";

const supplierSchema = z.object({
  name: z.string().trim().min(2, "Nombre del proveedor requerido"),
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
  active: z.boolean().optional().default(true),
});

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const search = searchParams.get("search")?.trim();

  const suppliers = await prisma.supplier.findMany({
    where: search
      ? {
          OR: [
            { name: { contains: search, mode: "insensitive" } },
            { category: { contains: search, mode: "insensitive" } },
            { contactName: { contains: search, mode: "insensitive" } },
          ],
        }
      : undefined,
    include: {
      _count: {
        select: { licenses: true, contracts: true, stockItems: true, assets: true },
      },
    },
    orderBy: { name: "asc" },
  });

  return NextResponse.json({ suppliers });
}

export async function POST(req: NextRequest) {
  const { session, error } = await requireAuth(["ADMIN", "TECH"]);
  if (error) return error;

  try {
    const body = await req.json();
    const parsed = supplierSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const exists = await prisma.supplier.findUnique({ where: { name: d.name } });
    if (exists) {
      return NextResponse.json(
        { error: "Ya existe un proveedor con ese nombre." },
        { status: 409 }
      );
    }

    const supplier = await prisma.supplier.create({
      data: {
        name: d.name,
        category: d.category || null,
        taxId: d.taxId || null,
        contactName: d.contactName || null,
        phone: d.phone || null,
        email: d.email || null,
        supportPhone: d.supportPhone || null,
        supportEmail: d.supportEmail || null,
        portalUrl: d.portalUrl || null,
        accountNumber: d.accountNumber || null,
        slaDescription: d.slaDescription || null,
        notes: d.notes || null,
        active: d.active,
      },
    });

    await logAudit({
      session,
      action: "CREATE",
      entity: "Supplier",
      entityId: supplier.id,
      entityLabel: supplier.name,
      after: { name: supplier.name, category: supplier.category, taxId: supplier.taxId },
      req,
    });

    return NextResponse.json({ supplier }, { status: 201 });
  } catch (err) {
    console.error("Create supplier error:", err);
    return NextResponse.json(
      { error: "No se pudo crear el proveedor." },
      { status: 500 }
    );
  }
}
