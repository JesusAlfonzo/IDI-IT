import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { invalidateCache, DASHBOARD_CACHE_KEY } from "@/lib/redis";
import type { Prisma, TicketPriority, TicketStatus } from "@prisma/client";

const ticketSchema = z.object({
  assetId: z.coerce.number().int().positive().optional().nullable(),
  reporterName: z.string().trim().min(2, "Nombre de quien reporta es requerido"),
  departmentName: z.string().trim().optional().nullable(),
  title: z.string().trim().min(3, "Título de la falla requerido"),
  description: z.string().trim().min(3, "Describe el problema"),
  priority: z.enum(["BAJA", "MEDIA", "ALTA", "CRITICA"]).default("MEDIA"),
  assignedToId: z.coerce.number().int().positive().optional().nullable(),
});

async function generateTicketCode(): Promise<string> {
  const count = await prisma.ticket.count();
  let seq = count + 1;
  while (true) {
    const code = `TKT-${String(seq).padStart(4, "0")}`;
    const exists = await prisma.ticket.findUnique({ where: { ticketCode: code } });
    if (!exists) return code;
    seq++;
  }
}

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status") as TicketStatus | null;
  const priority = searchParams.get("priority") as TicketPriority | null;

  const where: Prisma.TicketWhereInput = {};
  if (status && status !== ("ALL" as unknown as TicketStatus)) where.status = status;
  if (priority && priority !== ("ALL" as unknown as TicketPriority))
    where.priority = priority;

  const tickets = await prisma.ticket.findMany({
    where,
    include: {
      asset: { select: { id: true, assetCode: true, name: true, category: true } },
      assignedTo: { select: { id: true, name: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ tickets });
}

export async function POST(req: NextRequest) {
  const { session, error } = await requireAuth(["ADMIN", "TECH"]);
  if (error) return error;

  try {
    const body = await req.json();
    const parsed = ticketSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Datos inválidos" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const ticketCode = await generateTicketCode();
    const ticket = await prisma.ticket.create({
      data: {
        ticketCode,
        assetId: d.assetId || null,
        reporterName: d.reporterName,
        departmentName: d.departmentName || null,
        title: d.title,
        description: d.description,
        priority: d.priority,
        status: "ABIERTO",
        assignedToId: d.assignedToId || session.userId,
      },
      include: {
        asset: { select: { id: true, assetCode: true, name: true } },
        assignedTo: { select: { id: true, name: true } },
      },
    });

    await invalidateCache(DASHBOARD_CACHE_KEY);
    return NextResponse.json({ ticket }, { status: 201 });
  } catch (err) {
    console.error("Create ticket error:", err);
    return NextResponse.json(
      { error: "No se pudo crear el ticket." },
      { status: 500 }
    );
  }
}
