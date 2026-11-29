import { NextResponse } from "next/server";
import { prisma } from "@server/db/prisma";
import { createWithSequentialCode } from "@server/db/sequences";
import { logAudit } from "@server/security/audit";
import { invalidateCache, DASHBOARD_CACHE_KEY } from "@server/db/redis";
import { ASSET_CATEGORIES } from "@shared/constants";
import { createAssetSchema } from "@/shared/schemas/assets";
import {
  buildPaginationMeta,
  parseOptionalPagination,
} from "@/shared/schemas/pagination";
import {
  AppError,
  parseJsonBody,
  parseOptionalDate,
  withApiHandler,
} from "@/server/http/api-handler";
import type { AssetCategory, AssetStatus, Prisma } from "@prisma/client";

async function generateNextAssetCode(
  category: AssetCategory,
  offset = 0
): Promise<string> {
  const catMeta = ASSET_CATEGORIES.find((c) => c.value === category);
  const prefix = catMeta?.prefix || "IT-EQ";
  const count = await prisma.asset.count({ where: { category } });
  let seq = count + 1 + offset;
  while (true) {
    const candidate = `${prefix}-${String(seq).padStart(3, "0")}`;
    const exists = await prisma.asset.findUnique({ where: { assetCode: candidate } });
    if (!exists) return candidate;
    seq++;
  }
}

export const GET = withApiHandler({ name: "assets.get" }, async ({ req }) => {
  const { searchParams } = new URL(req.url);
  const search = searchParams.get("search")?.trim();
  const category = searchParams.get("category") as AssetCategory | null;
  const status = searchParams.get("status") as AssetStatus | null;
  const departmentId = searchParams.get("departmentId");
  const pag = parseOptionalPagination(searchParams, 25, 100);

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

  if (searchParams.get("compact") === "1") {
    const assets = await prisma.asset.findMany({
      where,
      select: {
        id: true,
        assetCode: true,
        name: true,
        status: true,
        category: true,
        subcategory: true,
        serialNumber: true,
        assignedEmployeeId: true,
        departmentId: true,
        monitorEnabled: true,
        monitorHost: true,
        specs: true,
      },
      orderBy: { assetCode: "asc" },
      ...(pag.enabled ? { skip: pag.skip, take: pag.pageSize } : {}),
    });

    if (pag.enabled) {
      const total = await prisma.asset.count({ where });
      return NextResponse.json({
        assets,
        pagination: buildPaginationMeta(total, pag.page, pag.pageSize),
      });
    }

    return NextResponse.json({ assets });
  }

  const include = {
    department: { select: { id: true, name: true } },
    assignedEmployee: { select: { id: true, fullName: true, position: true } },
    supplierRef: { select: { id: true, name: true } },
    _count: {
      select: {
        software: true,
        maintenances: true,
        tickets: true,
        licenseSeats: true,
      },
    },
  } satisfies Prisma.AssetInclude;

  if (pag.enabled) {
    const [assets, total] = await Promise.all([
      prisma.asset.findMany({
        where,
        include,
        orderBy: { createdAt: "desc" },
        skip: pag.skip,
        take: pag.pageSize,
      }),
      prisma.asset.count({ where }),
    ]);

    return NextResponse.json({
      assets,
      pagination: buildPaginationMeta(total, pag.page, pag.pageSize),
    });
  }

  const assets = await prisma.asset.findMany({
    where,
    include,
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ assets });
});

export const POST = withApiHandler(
  { name: "assets.post", roles: ["ADMIN", "TECH"] },
  async ({ req, session }) => {
    const d = await parseJsonBody(req, createAssetSchema);
    const explicitCode =
      d.assetCode && d.assetCode.length > 0 ? d.assetCode.toUpperCase() : null;

    if (explicitCode) {
      const existingCode = await prisma.asset.findUnique({
        where: { assetCode: explicitCode },
      });
      if (existingCode) {
        throw new AppError(
          `El código ${explicitCode} ya está registrado.`,
          409,
          "CONFLICT"
        );
      }
    }

    const buildAssetRecord = (assetCode: string) =>
      prisma.asset.create({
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
          purchaseDate: parseOptionalDate(d.purchaseDate, "Fecha de compra"),
          warrantyExpiry: parseOptionalDate(
            d.warrantyExpiry,
            "Vencimiento de garantía"
          ),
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

    const asset = explicitCode
      ? await buildAssetRecord(explicitCode)
      : await createWithSequentialCode({
          lockName: `asset:${d.category}`,
          generateCode: (offset) => generateNextAssetCode(d.category, offset),
          createRecord: buildAssetRecord,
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
  }
);
