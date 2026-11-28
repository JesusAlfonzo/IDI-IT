import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@server/db/prisma";
import { requireAuth } from "@server/security/auth";
import { logAudit } from "@server/security/audit";
import { getCachedJson, setCachedJson, invalidateCache } from "@server/db/redis";

const DEPTS_CACHE_KEY = "catalog:departments";

const deptSchema = z.object({
  name: z.string().trim().min(2, "Nombre de departamento requerido"),
  location: z.string().trim().optional().nullable(),
});

export async function GET() {
  const { error } = await requireAuth();
  if (error) return error;

  const cached = await getCachedJson<{ departments: unknown[] }>(DEPTS_CACHE_KEY);
  if (cached) return NextResponse.json(cached);

  const departments = await prisma.department.findMany({
    include: {
      _count: { select: { employees: true, assets: true } },
    },
    orderBy: { name: "asc" },
  });

  await setCachedJson(DEPTS_CACHE_KEY, { departments }, 120);
  return NextResponse.json({ departments });
}

export async function POST(req: NextRequest) {
  const { session, error } = await requireAuth(["ADMIN", "TECH"]);
  if (error) return error;

  try {
    const body = await req.json();
    const parsed = deptSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos" },
        { status: 400 }
      );
    }

    const department = await prisma.department.create({
      data: {
        name: parsed.data.name,
        location: parsed.data.location || null,
      },
    });

    await logAudit({
      session,
      action: "CREATE",
      entity: "Department",
      entityId: department.id,
      entityLabel: department.name,
      after: { name: department.name, location: department.location },
      req,
    });

    await invalidateCache(DEPTS_CACHE_KEY);
    return NextResponse.json({ department }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Ese departamento ya existe o hubo un error." },
      { status: 409 }
    );
  }
}
