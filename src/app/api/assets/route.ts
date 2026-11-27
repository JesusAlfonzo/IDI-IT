import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { invalidateCache, DASHBOARD_CACHE_KEY } from "@/lib/redis";
import { ASSET_CATEGORIES } from "@/lib/constants";
import type { AssetCategory, AssetStatus, Prisma } from "@prisma/client";

const assetSchema = z.object({
  assetCode: z.string().trim().optional(),
  name: z.string().trim().min(2, "El nombre del equipo es requerido"),
  category: z.enum([
    "COMPUTADORA",
    "SERVIDOR",
    "RED",
    "PERIFERICO",
    "TELEFONIA_IP",
    "OTRO",
  ]),
  subcategory: z.string().trim().min(1, "La subcategoría es requerida"),
  brand: z.string().trim().optional().nullable(),
  model: z.string().trim().optional().nullable(),
  serialNumber: z.string().trim().optional().nullable(),
  status: z
    .enum(["OPERATIVO", "EN_MANTENIMIENTO", "EN_ALMACEN", "DANADO", "DADO_DE_BAJA"])
    .default("OPERATIVO"),
  location: z.string().trim().optional().nullable(),
  departmentId: z.coerce.number().int().positive().optional().nullable(),
  assignedEmployeeId: z.coerce.number().int().positive().optional().nullable(),
  specs: z.record(z.string(), z.any()).optional().default({}),
  purchaseDate: z.string().optional().nullable(),
  warrantyExpiry: z.string().optional().nullable(),
  supplier: z.string().trim().optional().nullable(),
  supplierId: z.coerce.number().int().positive().optional().nullable(),
  purchaseCost: z.coerce.number().nonnegative().optional().nullable(),
  currency: z.enum(["USD", "Bs"]).optional().default("USD"),
  notes: z.string().trim().optional().nullable(),
  monitorEnabled: z.boolean().optional().default(false),
  monitorHost: z.string().trim().optional().nullable(),
  monitorMethod: z.enum(["PING", "TCP", "HTTP"]).optional().default("PING"),
  monitorPort: z.coerce.number().int().positive().max(65535).optional().nullable(),
  isCritical: z.boolean().optional().default(false),
});

async function generateNextAssetCode(category: AssetCategory): Promise<string> {
  const catMeta = ASSET_CATEGORIES.find((c) => c.value === category);
  const prefix = catMeta?.prefix || "IT-EQ";
  const count = await prisma.asset.count({ where: { category } });
  let seq = count + 1;
  while (true) {
    const candidate = `${prefix}-${String(seq).padStart(3, "0")}`;
    const exists = await prisma.asset.findUnique({ where: { assetCode: candidate } });
    if (!exists) return candidate;
    seq++;
  }
}

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const search = searchParams.get("search")?.trim();
  const category = searchParams.get("category") as AssetCategory | null;
  const status = searchParams.get("status") as AssetStatus | null;
  const departmentId = searchParams.get("departmentId");

  const where: Prisma.AssetWhereInput = {};
  if (category && category !== ("ALL" as unknown as AssetCategory)) {
    where.category = category;
  }
  if (status && status !== ("ALL" as unknown as AssetStatus)) {
    where.status = status;
  }
  if (departmentId && departmentId !== "ALL") {
    const depId = Number(departmentId);
    if (!Number.isNaN(depId)) where.departmentId = depId;
  }
  if (search) {
    where.OR = [
      { assetCode: { contains: search, mode: "insensitive" } },
      { name: { contains: search, mode: "insensitive" } },
      { brand: { contains: search, mode: "insensitive" } },
      { model: { contains: search, mode: "insensitive" } },
      { serialNumber: { contains: search, mode: "insensitive" } },
      { subcategory: { contains: search, mode: "insensitive" } },
      { location: { contains: search, mode: "insensitive" } },
    ];
  }

  const assets = await prisma.asset.findMany({
    where,
    include: {
      department: { select: { id: true, name: true } },
      assignedEmployee: { select: { id: true, fullName: true, position: true } },
      supplierRef: { select: { id: true, name: true } },
      _count: { select: { software: true, maintenances: true, tickets: true, licenseSeats: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ assets });
}

export async function POST(req: NextRequest) {
  const { session, error } = await requireAuth(["ADMIN", "TECH"]);
  if (error) return error;

  try {
    const body = await req.json();
    const parsed = assetSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Datos inválidos" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const assetCode =
      d.assetCode && d.assetCode.length > 0
        ? d.assetCode.toUpperCase()
        : await generateNextAssetCode(d.category);

    const existingCode = await prisma.asset.findUnique({ where: { assetCode } });
    if (existingCode) {
      return NextResponse.json(
        { error: `El código ${assetCode} ya está registrado.` },
        { status: 409 }
      );
    }

    const asset = await prisma.asset.create({
      data: {
        assetCode,
        name: d.name,
        category: d.category,
        subcategory: d.subcategory,
        brand: d.brand || null,
        model: d.model || null,
        serialNumber: d.serialNumber || null,
        status: d.status,
        location: d.location || null,
        departmentId: d.departmentId || null,
        assignedEmployeeId: d.assignedEmployeeId || null,
        specs: d.specs || {},
        purchaseDate: d.purchaseDate ? new Date(d.purchaseDate) : null,
        warrantyExpiry: d.warrantyExpiry ? new Date(d.warrantyExpiry) : null,
        supplier: d.supplier || null,
        supplierId: d.supplierId || null,
        purchaseCost: d.purchaseCost ?? null,
        currency: d.currency,
        notes: d.notes || null,
        monitorEnabled: d.monitorEnabled,
        monitorHost: d.monitorHost || (d.specs?.ipAddress as string) || null,
        monitorMethod: d.monitorMethod,
        monitorPort: d.monitorPort ?? null,
        isCritical: d.isCritical,
      },
      include: {
        department: { select: { id: true, name: true } },
        assignedEmployee: { select: { id: true, fullName: true } },
      },
    });

    await logAudit({
      session,
      action: "CREATE",
      entity: "Asset",
      entityId: asset.id,
      entityLabel: `${asset.assetCode} ${asset.name}`,
      after: {
        assetCode: asset.assetCode,
        name: asset.name,
        category: asset.category,
        status: asset.status,
        isCritical: asset.isCritical,
        monitorEnabled: asset.monitorEnabled,
      },
      req,
    });

    await invalidateCache(DASHBOARD_CACHE_KEY);
    return NextResponse.json({ asset }, { status: 201 });
  } catch (err) {
    console.error("Create asset error:", err);
    return NextResponse.json(
      { error: "No se pudo registrar el equipo." },
      { status: 500 }
    );
  }
}
