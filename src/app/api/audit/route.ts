import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@server/db/prisma";
import {
  AppError,
  parseOptionalDate,
  withApiHandler,
} from "@/server/http/api-handler";

export const GET = withApiHandler(
  { name: "audit.get" },
  async ({ req, session }) => {
    const { searchParams } = new URL(req.url);
    const entity = searchParams.get("entity");
    const entityId = searchParams.get("entityId");

    // Permitir a TECH/VIEWER ver únicamente el historial de un equipo específico
    const isSingleAssetLookup = entity === "Asset" && Boolean(entityId);
    if (!isSingleAssetLookup && session.role !== "ADMIN") {
      throw new AppError(
        "No tienes permisos para consultar la bitácora global.",
        403,
        "FORBIDDEN"
      );
    }

    const userId = searchParams.get("userId");
    const action = searchParams.get("action");
    const from = searchParams.get("from");
    const to = searchParams.get("to");
    const maxPageSize = searchParams.get("export") === "1" ? 5000 : 200;
    const page = Math.max(1, Number(searchParams.get("page") || 1) || 1);
    const pageSize = Math.min(
      maxPageSize,
      Math.max(10, Number(searchParams.get("pageSize") || 50) || 50)
    );

    const where: Prisma.AuditLogWhereInput = {};
    if (entity && entity !== "ALL") where.entity = entity;
    if (entityId) where.entityId = entityId;
    if (action && action !== "ALL") where.action = action;
    if (userId && userId !== "ALL") {
      const uid = Number(userId);
      if (!Number.isNaN(uid)) where.userId = uid;
    }
    if (from || to) {
      where.createdAt = {};
      const fromDate = parseOptionalDate(from, "Fecha inicial");
      const toDate = parseOptionalDate(to, "Fecha final");
      if (fromDate) where.createdAt.gte = fromDate;
      if (toDate) {
        toDate.setHours(23, 59, 59, 999);
        where.createdAt.lte = toDate;
      }
    }

    const [logs, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.auditLog.count({ where }),
    ]);

    return NextResponse.json({
      logs,
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    });
  }
);
