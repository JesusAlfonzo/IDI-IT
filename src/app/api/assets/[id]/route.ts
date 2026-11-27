import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { invalidateCache, DASHBOARD_CACHE_KEY } from "@/lib/redis";

const updateAssetSchema = z.object({
  name: z.string().trim().min(2).optional(),
  category: z
    .enum(["COMPUTADORA", "SERVIDOR", "RED", "PERIFERICO", "TELEFONIA_IP", "OTRO"])
    .optional(),
  subcategory: z.string().trim().min(1).optional(),
  brand: z.string().trim().optional().nullable(),
  model: z.string().trim().optional().nullable(),
  serialNumber: z.string().trim().optional().nullable(),
  status: z
    .enum(["OPERATIVO", "EN_MANTENIMIENTO", "EN_ALMACEN", "DANADO", "DADO_DE_BAJA"])
    .optional(),
  location: z.string().trim().optional().nullable(),
  departmentId: z.coerce.number().int().positive().optional().nullable(),
  assignedEmployeeId: z.coerce.number().int().positive().optional().nullable(),
  specs: z.record(z.string(), z.any()).optional(),
  purchaseDate: z.string().optional().nullable(),
  warrantyExpiry: z.string().optional().nullable(),
  supplier: z.string().trim().optional().nullable(),
  supplierId: z.coerce.number().int().positive().optional().nullable(),
  purchaseCost: z.coerce.number().nonnegative().optional().nullable(),
  currency: z.enum(["USD", "Bs"]).optional(),
  notes: z.string().trim().optional().nullable(),
  monitorEnabled: z.boolean().optional(),
  monitorHost: z.string().trim().optional().nullable(),
  monitorMethod: z.enum(["PING", "TCP", "HTTP"]).optional(),
  monitorPort: z.coerce.number().int().positive().max(65535).optional().nullable(),
  isCritical: z.boolean().optional(),
  parentAssetId: z.coerce.number().int().positive().optional().nullable(),
  uplinkPort: z.string().trim().optional().nullable(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireAuth();
  if (error) return error;

  const { id } = await context.params;
  const assetId = Number(id);
  if (Number.isNaN(assetId)) {
    return NextResponse.json({ error: "ID de equipo inválido" }, { status: 400 });
  }

  const asset = await prisma.asset.findUnique({
    where: { id: assetId },
    include: {
      department: true,
      assignedEmployee: { include: { department: true } },
      supplierRef: { select: { id: true, name: true, supportPhone: true, supportEmail: true } },
      parentAsset: { select: { id: true, assetCode: true, name: true, category: true } },
      agentReports: { orderBy: { createdAt: "desc" }, take: 10 },
      software: { orderBy: { createdAt: "desc" } },
      licenseSeats: {
        where: { releasedAt: null },
        include: {
          license: {
            select: {
              id: true,
              name: true,
              vendor: true,
              licenseType: true,
              expiryDate: true,
            },
          },
        },
        orderBy: { assignedAt: "desc" },
      },
      vaultItems:
        session.role === "VIEWER"
          ? false
          : {
              where: session.role === "TECH" ? { visibility: "COMPARTIDA" } : undefined,
              select: {
                id: true,
                title: true,
                kind: true,
                username: true,
                url: true,
                host: true,
                visibility: true,
              },
              orderBy: { title: "asc" },
            },
      stockMovements: {
        include: {
          item: { select: { id: true, sku: true, name: true, unit: true } },
          location: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 30,
      },
      maintenances: {
        include: { technician: { select: { id: true, name: true } } },
        orderBy: { scheduledDate: "desc" },
      },
      tickets: {
        include: { assignedTo: { select: { id: true, name: true } } },
        orderBy: { createdAt: "desc" },
      },
      assignments: {
        include: {
          employee: { include: { department: true } },
          assignedBy: { select: { id: true, name: true } },
        },
        orderBy: { assignedDate: "desc" },
      },
    },
  });

  if (!asset) {
    return NextResponse.json({ error: "Equipo no encontrado" }, { status: 404 });
  }

  return NextResponse.json({ asset });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireAuth(["ADMIN", "TECH"]);
  if (error) return error;

  const { id } = await context.params;
  const assetId = Number(id);
  if (Number.isNaN(assetId)) {
    return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  }

  try {
    const before = await prisma.asset.findUnique({ where: { id: assetId } });
    if (!before) {
      return NextResponse.json({ error: "Equipo no encontrado" }, { status: 404 });
    }

    const body = await req.json();
    const parsed = updateAssetSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Datos inválidos" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const data: Record<string, unknown> = {};
    if (d.name !== undefined) data.name = d.name;
    if (d.category !== undefined) data.category = d.category;
    if (d.subcategory !== undefined) data.subcategory = d.subcategory;
    if (d.brand !== undefined) data.brand = d.brand || null;
    if (d.model !== undefined) data.model = d.model || null;
    if (d.serialNumber !== undefined) data.serialNumber = d.serialNumber || null;
    if (d.status !== undefined) data.status = d.status;
    if (d.location !== undefined) data.location = d.location || null;
    if (d.departmentId !== undefined) data.departmentId = d.departmentId || null;
    if (d.assignedEmployeeId !== undefined)
      data.assignedEmployeeId = d.assignedEmployeeId || null;
    if (d.specs !== undefined) data.specs = d.specs;
    if (d.purchaseDate !== undefined)
      data.purchaseDate = d.purchaseDate ? new Date(d.purchaseDate) : null;
    if (d.warrantyExpiry !== undefined)
      data.warrantyExpiry = d.warrantyExpiry ? new Date(d.warrantyExpiry) : null;
    if (d.supplier !== undefined) data.supplier = d.supplier || null;
    if (d.supplierId !== undefined) data.supplierId = d.supplierId || null;
    if (d.purchaseCost !== undefined) data.purchaseCost = d.purchaseCost ?? null;
    if (d.currency !== undefined) data.currency = d.currency;
    if (d.notes !== undefined) data.notes = d.notes || null;
    if (d.monitorEnabled !== undefined) data.monitorEnabled = d.monitorEnabled;
    if (d.monitorHost !== undefined) data.monitorHost = d.monitorHost || null;
    if (d.monitorMethod !== undefined) data.monitorMethod = d.monitorMethod;
    if (d.monitorPort !== undefined) data.monitorPort = d.monitorPort ?? null;
    if (d.isCritical !== undefined) data.isCritical = d.isCritical;
    if (d.parentAssetId !== undefined && d.parentAssetId !== assetId) {
      data.parentAssetId = d.parentAssetId || null;
    }
    if (d.uplinkPort !== undefined) data.uplinkPort = d.uplinkPort || null;

    const asset = await prisma.asset.update({
      where: { id: assetId },
      data,
    });

    await logAudit({
      session,
      action:
        d.status !== undefined && Object.keys(data).length === 1
          ? "STATUS_CHANGE"
          : "UPDATE",
      entity: "Asset",
      entityId: asset.id,
      entityLabel: `${asset.assetCode} ${asset.name}`,
      before: before as unknown as Record<string, unknown>,
      after: asset as unknown as Record<string, unknown>,
      req,
    });

    await invalidateCache(DASHBOARD_CACHE_KEY);
    return NextResponse.json({ asset });
  } catch (err) {
    console.error("Update asset error:", err);
    return NextResponse.json(
      { error: "No se pudo actualizar el equipo." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireAuth(["ADMIN"]);
  if (error) return error;

  const { id } = await context.params;
  const assetId = Number(id);
  if (Number.isNaN(assetId)) {
    return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  }

  try {
    const existing = await prisma.asset.findUnique({ where: { id: assetId } });
    await prisma.asset.delete({ where: { id: assetId } });
    if (existing) {
      await logAudit({
        session,
        action: "DELETE",
        entity: "Asset",
        entityId: assetId,
        entityLabel: `${existing.assetCode} ${existing.name}`,
        before: { assetCode: existing.assetCode, name: existing.name, status: existing.status },
        req,
      });
    }
    await invalidateCache(DASHBOARD_CACHE_KEY);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "No se pudo eliminar el equipo." },
      { status: 500 }
    );
  }
}
