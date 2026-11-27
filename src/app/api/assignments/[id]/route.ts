import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { invalidateCache, DASHBOARD_CACHE_KEY } from "@/lib/redis";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { error } = await requireAuth();
  if (error) return error;

  const { id } = await context.params;
  const assignmentId = Number(id);
  if (Number.isNaN(assignmentId)) {
    return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  }

  const assignment = await prisma.assignment.findUnique({
    where: { id: assignmentId },
    include: {
      asset: { include: { department: true } },
      employee: { include: { department: true } },
      assignedBy: { select: { id: true, name: true, email: true } },
    },
  });

  if (!assignment) {
    return NextResponse.json({ error: "Acta no encontrada" }, { status: 404 });
  }

  return NextResponse.json({ assignment });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireAuth(["ADMIN", "TECH"]);
  if (error) return error;

  const { id } = await context.params;
  const assignmentId = Number(id);
  if (Number.isNaN(assignmentId)) {
    return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  }

  const body = await req.json();
  const existing = await prisma.assignment.findUnique({ where: { id: assignmentId } });
  if (!existing) {
    return NextResponse.json({ error: "Acta no encontrada" }, { status: 404 });
  }

  const returnedDate = body.returnedDate ? new Date(body.returnedDate) : new Date();

  const [assignment] = await prisma.$transaction([
    prisma.assignment.update({
      where: { id: assignmentId },
      data: {
        returnedDate,
        conditionNotes: body.conditionNotes ?? existing.conditionNotes,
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
