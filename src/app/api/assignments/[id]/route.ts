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

    if (existing.returnedDate) {
      throw new AppError(
        "Esta acta ya fue devuelta anteriormente.",
        400,
        "VALIDATION_ERROR"
      );
    }

    const returnedDate =
      typeof body.returnedDate === "string" && body.returnedDate.trim()
        ? parseOptionalDate(body.returnedDate, "Fecha de devolución") || new Date()
        : new Date();

    const assignment = await prisma.$transaction(async (tx) => {
      const fresh = await tx.assignment.findUnique({
        where: { id: assignmentId },
      });
      if (!fresh) {
        throw new AppError("Acta no encontrada", 404, "NOT_FOUND");
      }
      if (fresh.returnedDate) {
        throw new AppError(
          "Esta acta ya fue devuelta anteriormente.",
          400,
          "VALIDATION_ERROR"
        );
      }

      const updated = await tx.assignment.update({
        where: { id: assignmentId },
        data: {
          returnedDate,
          conditionNotes:
            typeof body.conditionNotes === "string"
              ? body.conditionNotes
              : fresh.conditionNotes,
        },
      });

      const [asset, otherActive] = await Promise.all([
        tx.asset.findUnique({
          where: { id: fresh.assetId },
          select: { id: true, assignedEmployeeId: true, status: true },
        }),
        tx.assignment.findFirst({
          where: {
            assetId: fresh.assetId,
            returnedDate: null,
            id: { not: assignmentId },
          },
          select: { id: true },
        }),
      ]);

      if (
        asset &&
        !otherActive &&
        asset.assignedEmployeeId === fresh.employeeId
      ) {
        await tx.asset.update({
          where: { id: fresh.assetId },
          data: {
            assignedEmployeeId: null,
            ...(asset.status !== "DADO_DE_BAJA" ? { status: "EN_ALMACEN" } : {}),
          },
        });
      }

      return updated;
    });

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
