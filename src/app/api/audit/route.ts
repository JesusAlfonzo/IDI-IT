import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const entity = searchParams.get("entity");
  const entityId = searchParams.get("entityId");

  // Permitir a TECH/VIEWER ver únicamente el historial de un equipo específico
  const isSingleAssetLookup = entity === "Asset" && Boolean(entityId);
  const { error } = await requireAuth(isSingleAssetLookup ? undefined : ["ADMIN"]);
  if (error) return error;

  const userId = searchParams.get("userId");
  const action = searchParams.get("action");
  const from = searchParams.get("from");
  const to = searchParams.get("to");
  const page = Math.max(1, Number(searchParams.get("page") || 1));
  const pageSize = Math.min(200, Math.max(10, Number(searchParams.get("pageSize") || 50)));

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
    if (from) where.createdAt.gte = new Date(from);
    if (to) {
      const end = new Date(to);
      end.setHours(23, 59, 59, 999);
      where.createdAt.lte = end;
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
