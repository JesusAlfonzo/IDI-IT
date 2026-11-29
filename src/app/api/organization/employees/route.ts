import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@server/db/prisma";
import { requireAuth } from "@server/security/auth";
import { logAudit } from "@server/security/audit";
import { invalidateCache } from "@server/db/redis";

const empSchema = z.object({
  fullName: z.string().trim().min(2, "Nombre completo requerido"),
  position: z.string().trim().optional().nullable(),
  email: z.string().trim().optional().nullable(),
  phone: z.string().trim().optional().nullable(),
  departmentId: z.coerce.number().int().positive().optional().nullable(),
});

export async function GET() {
  const { error } = await requireAuth();
  if (error) return error;

  const employees = await prisma.employee.findMany({
    include: {
      department: { select: { id: true, name: true } },
      licenseSeats: {
        where: { releasedAt: null },
        include: { license: { select: { id: true, name: true } } },
      },
      _count: {
        select: {
          assets: true,
          assignments: true,
          licenseSeats: { where: { releasedAt: null } },
        },
      },
    },
    orderBy: [{ active: "desc" }, { fullName: "asc" }],
  });

  return NextResponse.json({ employees });
}

export async function POST(req: NextRequest) {
  const { session, error } = await requireAuth(["ADMIN", "TECH"]);
  if (error) return error;

  try {
    const body = await req.json();
    const parsed = empSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos" },
        { status: 400 }
      );
    }

    const employee = await prisma.employee.create({
      data: {
        fullName: parsed.data.fullName,
        position: parsed.data.position || null,
        email: parsed.data.email || null,
        phone: parsed.data.phone || null,
        departmentId: parsed.data.departmentId || null,
      },
      include: { department: { select: { id: true, name: true } } },
    });

    await logAudit({
      session,
      action: "CREATE",
      entity: "Employee",
      entityId: employee.id,
      entityLabel: employee.fullName,
      after: { fullName: employee.fullName, position: employee.position },
      req,
    });

    await invalidateCache("catalog:departments");
    return NextResponse.json({ employee }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "No se pudo registrar el empleado." },
      { status: 500 }
    );
  }
}
