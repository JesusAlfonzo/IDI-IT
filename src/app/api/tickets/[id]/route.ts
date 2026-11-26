import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { invalidateCache, DASHBOARD_CACHE_KEY } from "@/lib/redis";

const updateTicketSchema = z.object({
  status: z.enum(["ABIERTO", "EN_PROGRESO", "RESUELTO", "CERRADO"]).optional(),
  priority: z.enum(["BAJA", "MEDIA", "ALTA", "CRITICA"]).optional(),
  assignedToId: z.coerce.number().int().positive().optional().nullable(),
  resolution: z.string().trim().optional().nullable(),
  convertToMaintenance: z.boolean().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireAuth(["ADMIN", "TECH"]);
  if (error) return error;

  const { id } = await context.params;
  const ticketId = Number(id);
  if (Number.isNaN(ticketId)) {
    return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  }

  try {
    const body = await req.json();
    const parsed = updateTicketSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Datos inválidos" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const data: Record<string, unknown> = {};
    if (d.status !== undefined) {
      data.status = d.status;
      if (d.status === "RESUELTO" || d.status === "CERRADO") {
        data.resolvedAt = new Date();
      }
    }
    if (d.priority !== undefined) data.priority = d.priority;
    if (d.assignedToId !== undefined) data.assignedToId = d.assignedToId || null;
    if (d.resolution !== undefined) data.resolution = d.resolution || null;

    const ticket = await prisma.ticket.update({
      where: { id: ticketId },
      data,
    });

    if (d.convertToMaintenance && ticket.assetId) {
      await prisma.maintenance.create({
        data: {
          assetId: ticket.assetId,
          technicianId: ticket.assignedToId || session.userId,
          type: "CORRECTIVO",
          status: "COMPLETADO",
          scheduledDate: ticket.createdAt,
          completedDate: new Date(),
          description: `[Ticket ${ticket.ticketCode}] ${ticket.title}. Solución: ${
            ticket.resolution || ticket.description
          }`,
        },
      });
    }

    await invalidateCache(DASHBOARD_CACHE_KEY);
    return NextResponse.json({ ticket });
  } catch {
    return NextResponse.json(
      { error: "No se pudo actualizar el ticket." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { error } = await requireAuth(["ADMIN"]);
  if (error) return error;

  const { id } = await context.params;
  const ticketId = Number(id);
  if (Number.isNaN(ticketId)) {
    return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  }

  await prisma.ticket.delete({ where: { id: ticketId } });
  await invalidateCache(DASHBOARD_CACHE_KEY);
  return NextResponse.json({ ok: true });
}
