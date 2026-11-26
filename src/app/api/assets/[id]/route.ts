import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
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
  purchaseCost: z.coerce.number().nonnegative().optional().nullable(),
  notes: z.string().trim().optional().nullable(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { error } = await requireAuth();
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
      software: { orderBy: { createdAt: "desc" } },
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
  const { error } = await requireAuth(["ADMIN", "TECH"]);
  if (error) return error;

  const { id } = await context.params;
  const assetId = Number(id);
  if (Number.isNaN(assetId)) {
    return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  }

  try {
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
    if (d.purchaseCost !== undefined) data.purchaseCost = d.purchaseCost ?? null;
    if (d.notes !== undefined) data.notes = d.notes || null;

    const asset = await prisma.asset.update({
      where: { id: assetId },
      data,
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
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { error } = await requireAuth(["ADMIN"]);
  if (error) return error;

  const { id } = await context.params;
  const assetId = Number(id);
  if (Number.isNaN(assetId)) {
    return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  }

  try {
    await prisma.asset.delete({ where: { id: assetId } });
    await invalidateCache(DASHBOARD_CACHE_KEY);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "No se pudo eliminar el equipo." },
      { status: 500 }
    );
  }
}
