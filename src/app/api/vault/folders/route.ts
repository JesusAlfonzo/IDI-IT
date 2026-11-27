import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

const folderSchema = z.object({
  name: z.string().trim().min(2, "Nombre de carpeta requerido"),
  icon: z.string().trim().optional().nullable(),
  sortOrder: z.coerce.number().int().optional().default(0),
});

export async function GET() {
  const { session, error } = await requireAuth(["ADMIN", "TECH"]);
  if (error) return error;

  const folders = await prisma.vaultFolder.findMany({
    include: {
      _count: {
        select: {
          items:
            session.role === "ADMIN"
              ? true
              : { where: { visibility: "COMPARTIDA" } },
        },
      },
    },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });

  return NextResponse.json({ folders });
}

export async function POST(req: NextRequest) {
  const { session, error } = await requireAuth(["ADMIN"]);
  if (error) return error;

  const body = await req.json();
  const parsed = folderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.errors[0]?.message || "Datos inválidos" },
      { status: 400 }
    );
  }

  const folder = await prisma.vaultFolder.create({
    data: {
      name: parsed.data.name,
      icon: parsed.data.icon || null,
      sortOrder: parsed.data.sortOrder,
    },
  });

  await logAudit({
    session,
    action: "CREATE",
    entity: "VaultFolder",
    entityId: folder.id,
    entityLabel: folder.name,
    req,
  });

  return NextResponse.json({ folder }, { status: 201 });
}
