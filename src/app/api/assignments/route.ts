import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@server/db/prisma";
import { createWithSequentialCode } from "@server/db/sequences";
import { requireAuth } from "@server/security/auth";
import { logAudit } from "@server/security/audit";
import { invalidateCache, DASHBOARD_CACHE_KEY } from "@server/db/redis";
import { AppError } from "@/server/http/api-handler";

const assignmentSchema = z.object({
  assetId: z.coerce.number().int().positive("Selecciona un equipo"),
  employeeId: z.coerce.number().int().positive("Selecciona un empleado"),
  assignedDate: z.string().optional(),
  conditionNotes: z.string().trim().optional().nullable(),
});

async function generateActaNumber(offset = 0): Promise<string> {
  const year = new Date().getFullYear();
  const count = await prisma.assignment.count();
  let seq = count + 1 + offset;
  while (true) {
    const candidate = `ACTA-${year}-${String(seq).padStart(3, "0")}`;
    const exists = await prisma.assignment.findUnique({
      where: { actaNumber: candidate },
    });
    if (!exists) return candidate;
    seq++;
  }
}

export async function GET() {
  const { error } = await requireAuth();
  if (error) return error;

  const assignments = await prisma.assignment.findMany({
    include: {
      asset: {
        select: {
          id: true,
          assetCode: true,
          name: true,
          category: true,
          brand: true,
          model: true,
          serialNumber: true,
        },
      },
      employee: {
        include: { department: { select: { id: true, name: true } } },
      },
      assignedBy: { select: { id: true, name: true } },
    },
    orderBy: { assignedDate: "desc" },
  });

  return NextResponse.json({ assignments });
}

export async function POST(req: NextRequest) {
  const { session, error } = await requireAuth(["ADMIN", "TECH"]);
  if (error) return error;

  try {
    const body = await req.json();
    const parsed = assignmentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos" },
        { status: 400 }
      );
    }

    const { assetId, employeeId, assignedDate, conditionNotes } = parsed.data;
    const parsedAssignedDate = assignedDate ? new Date(assignedDate) : new Date();
    if (Number.isNaN(parsedAssignedDate.getTime())) {
      return NextResponse.json(
        { error: "Fecha de asignación inválida." },
        { status: 400 }
      );
    }

    const assignment = await createWithSequentialCode({
      lockName: "assignment:ACTA",
      generateCode: (offset) => generateActaNumber(offset),
      createRecord: (actaNumber) =>
        prisma.$transaction(async (tx) => {
          const employee = await tx.employee.findUnique({
            where: { id: employeeId },
          });
          if (!employee) {
            throw new AppError("Empleado no encontrado.", 404, "NOT_FOUND");
          }

          const asset = await tx.asset.findUnique({
            where: { id: assetId },
            select: { id: true, status: true },
          });
          if (!asset) {
            throw new AppError("Equipo no encontrado.", 404, "NOT_FOUND");
          }
          if (asset.status === "DADO_DE_BAJA") {
            throw new AppError(
              "No se puede asignar un equipo dado de baja.",
              400,
              "VALIDATION_ERROR"
            );
          }

          const activeAssignment = await tx.assignment.findFirst({
            where: { assetId, returnedDate: null },
            select: { id: true },
          });
          if (activeAssignment) {
            throw new AppError(
              "Este equipo ya tiene un acta de asignación vigente. Registra su devolución antes de reasignarlo.",
              409,
              "CONFLICT"
            );
          }

          const created = await tx.assignment.create({
            data: {
              actaNumber,
              assetId,
              employeeId,
              assignedByUserId: session.userId,
              assignedDate: parsedAssignedDate,
              conditionNotes: conditionNotes || null,
            },
            include: {
              asset: true,
              employee: { include: { department: true } },
              assignedBy: { select: { id: true, name: true } },
            },
          });

          await tx.asset.update({
            where: { id: assetId },
            data: {
              assignedEmployeeId: employeeId,
              departmentId: employee.departmentId ?? undefined,
              status: "OPERATIVO",
            },
          });

          return created;
        }),
    });

    await logAudit({
      session,
      action: "CREATE",
      entity: "Assignment",
      entityId: assignment.id,
      entityLabel: `${assignment.actaNumber} — ${assignment.asset.assetCode} → ${assignment.employee.fullName}`,
      after: { actaNumber: assignment.actaNumber, assetId, employeeId },
      req,
    });

    await invalidateCache(DASHBOARD_CACHE_KEY);
    return NextResponse.json({ assignment }, { status: 201 });
  } catch (err) {
    if (err instanceof AppError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.status }
      );
    }
    console.error("Create assignment error:", err);
    return NextResponse.json(
      { error: "No se pudo registrar la asignación." },
      { status: 500 }
    );
  }
}
