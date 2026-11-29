import { NextResponse } from "next/server";
import { prisma } from "@server/db/prisma";
import { logAudit } from "@server/security/audit";
import { invalidateCache, DASHBOARD_CACHE_KEY } from "@server/db/redis";
import { updateAssetSchema } from "@/shared/schemas/assets";
import {
  AppError,
  parseJsonBody,
  parseOptionalDate,
  requireIntParam,
  withApiHandler,
} from "@/server/http/api-handler";

export const GET = withApiHandler<{ params: Promise<{ id: string }> }>(
  { name: "assets.id.get" },
  async ({ context, session }) => {
    const { id } = await context.params;
    const assetId = requireIntParam(id, "ID de equipo");

    const asset = await prisma.asset.findUnique({
      where: { id: assetId },
      include: {
        department: true,
        assignedEmployee: { include: { department: true } },
        supplierRef: {
          select: { id: true, name: true, supportPhone: true, supportEmail: true },
        },
        parentAsset: {
          select: { id: true, assetCode: true, name: true, category: true },
        },
        agentReports: { orderBy: { createdAt: "desc" }, take: 10 },
        software: { orderBy: { createdAt: "desc" }, take: 300 },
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
                where:
                  session.role === "TECH" ? { visibility: "COMPARTIDA" } : undefined,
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
          take: 100,
        },
        tickets: {
          include: { assignedTo: { select: { id: true, name: true } } },
          orderBy: { createdAt: "desc" },
          take: 100,
        },
        assignments: {
          include: {
            employee: { include: { department: true } },
            assignedBy: { select: { id: true, name: true } },
          },
          orderBy: { assignedDate: "desc" },
          take: 100,
        },
      },
    });

    if (!asset) {
      throw new AppError("Equipo no encontrado", 404, "NOT_FOUND");
    }

    const safeAsset = {
      ...asset,
      software: asset.software.map((sw) => ({
        ...sw,
        licenseKey:
          session.role === "VIEWER"
            ? sw.licenseKey
              ? "••••••••"
              : null
            : sw.licenseKey,
      })),
    };

    return NextResponse.json({ asset: safeAsset });
  }
);

export const PATCH = withApiHandler<{ params: Promise<{ id: string }> }>(
  { name: "assets.id.patch", roles: ["ADMIN", "TECH"] },
  async ({ req, context, session }) => {
    const { id } = await context.params;
    const assetId = requireIntParam(id, "ID de equipo");

    const before = await prisma.asset.findUnique({ where: { id: assetId } });
    if (!before) {
      throw new AppError("Equipo no encontrado", 404, "NOT_FOUND");
    }

    const d = await parseJsonBody(req, updateAssetSchema);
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
      data.purchaseDate = parseOptionalDate(d.purchaseDate, "Fecha de compra");
    if (d.warrantyExpiry !== undefined)
      data.warrantyExpiry = parseOptionalDate(
        d.warrantyExpiry,
        "Vencimiento de garantía"
      );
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
  }
);

export const DELETE = withApiHandler<{ params: Promise<{ id: string }> }>(
  { name: "assets.id.delete", roles: ["ADMIN"] },
  async ({ req, context, session }) => {
    const { id } = await context.params;
    const assetId = requireIntParam(id, "ID de equipo");

    const existing = await prisma.asset.findUnique({ where: { id: assetId } });
    if (!existing) {
      throw new AppError("Equipo no encontrado", 404, "NOT_FOUND");
    }

    await prisma.asset.delete({ where: { id: assetId } });
    await logAudit({
      session,
      action: "DELETE",
      entity: "Asset",
      entityId: assetId,
      entityLabel: `${existing.assetCode} ${existing.name}`,
      before: {
        assetCode: existing.assetCode,
        name: existing.name,
        status: existing.status,
      },
      req,
    });
    await invalidateCache(DASHBOARD_CACHE_KEY);
    return NextResponse.json({ ok: true });
  }
);
