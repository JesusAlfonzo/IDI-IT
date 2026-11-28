import { NextResponse } from "next/server";
import { prisma } from "@server/db/prisma";
import { logAudit } from "@server/security/audit";
import { invalidateCache, DASHBOARD_CACHE_KEY } from "@server/db/redis";
import {
  AppError,
  parseJsonBody,
  parseOptionalDate,
  requireIntParam,
  withApiHandler,
} from "@/server/http/api-handler";

export const GET = withApiHandler<{ params: Promise<{ id: string }> }>(
  { name: "assignments.id.get" },
  async ({ context }) => {
    const { id } = await context.params;
    const assignmentId = requireIntParam(id, "ID de acta");

    const assignment = await prisma.assignment.findUnique({
      where: { id: assignmentId },
      include: {
        asset: { include: { department: true } },
        employee: { include: { department: true } },
        assignedBy: { select: { id: true, name: true, email: true } },
      },
    });

    if (!assignment) {
      throw new AppError("Acta no encontrada", 404, "NOT_FOUND");
    }

    return NextResponse.json({ assignment });
  }
);

export const PATCH = withApiHandler<{ params: Promise<{ id: string }> }>(
  { name: "assignments.id.patch", roles: ["ADMIN", "TECH"] },
  async ({ req, context, session }) => {
    const { id } = await context.params;
    const assignmentId = requireIntParam(id, "ID de acta");
    const body = await parseJsonBody(req);

    const existing = await prisma.assignment.findUnique({
      where: { id: assignmentId },
    });
    if (!existing) {
      throw new AppError("Acta no encontrada", 404, "NOT_FOUND");
    }

    const returnedDate =
      typeof body.returnedDate === "string" && body.returnedDate.trim()
        ? parseOptionalDate(body.returnedDate, "Fecha de devolución") || new Date()
        : new Date();

    const [assignment] = await prisma.$transaction([
      prisma.assignment.update({
        where: { id: assignmentId },
        data: {
          returnedDate,
          conditionNotes:
            typeof body.conditionNotes === "string"
              ? body.conditionNotes
              : existing.conditionNotes,
        },
      }),
      prisma.asset.update({
        where: { id: existing.assetId },
        data: {
          assignedEmployeeId: null,
          status: "EN_ALMACEN",
        },
      }),
    ]);

    await logAudit({
      session,
      action: "UPDATE",
      entity: "Assignment",
      entityId: assignment.id,
      entityLabel: `${assignment.actaNumber} (Devolución)`,
      before: { returnedDate: existing.returnedDate },
      after: { returnedDate: assignment.returnedDate },
      req,
    });

    await invalidateCache(DASHBOARD_CACHE_KEY);
    return NextResponse.json({ assignment });
  }
);
