import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { invalidateCache, DASHBOARD_CACHE_KEY } from "@/lib/redis";
import { logAudit } from "@/lib/audit";
import { computeTicketDeadlines, evaluateTicketSla } from "@/lib/sla";
import { registerMovement } from "@/lib/stock";

const updateTicketSchema = z.object({
  status: z.enum(["ABIERTO", "EN_PROGRESO", "RESUELTO", "CERRADO"]).optional(),
  priority: z.enum(["BAJA", "MEDIA", "ALTA", "CRITICA"]).optional(),
  assignedToId: z.coerce.number().int().positive().optional().nullable(),
  resolution: z.string().trim().optional().nullable(),
  convertToMaintenance: z.boolean().optional(),
  stockUsed: z
    .array(
      z.object({
        itemId: z.coerce.number().int().positive(),
        locationId: z.coerce.number().int().positive(),
        quantity: z.coerce.number().int().positive(),
      })
    )
    .optional(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { error } = await requireAuth();
  if (error) return error;

  const { id } = await context.params;
  const ticketId = Number(id);
  if (Number.isNaN(ticketId)) {
    return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  }

  const ticket = await prisma.ticket.findUnique({
    where: { id: ticketId },
    include: {
      asset: { select: { id: true, assetCode: true, name: true, category: true } },
      assignedTo: { select: { id: true, name: true, email: true } },
      events: { orderBy: { createdAt: "asc" } },
      stockMovements: {
        include: {
          item: { select: { id: true, sku: true, name: true, unit: true } },
          location: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: "desc" },
      },
    },
  });

  if (!ticket) {
    return NextResponse.json({ error: "Ticket no encontrado" }, { status: 404 });
  }

  return NextResponse.json({
    ticket: { ...ticket, sla: evaluateTicketSla(ticket) },
  });
}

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
    const existing = await prisma.ticket.findUnique({ where: { id: ticketId } });
    if (!existing) {
      return NextResponse.json({ error: "Ticket no encontrado" }, { status: 404 });
    }

    const body = await req.json();
    const parsed = updateTicketSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Datos inválidos" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const now = new Date();
    const data: Record<string, unknown> = {};
    const eventsToCreate: { type: string; message: string }[] = [];

    if (d.status !== undefined && d.status !== existing.status) {
      data.status = d.status;
      eventsToCreate.push({
        type: "STATUS",
        message: `Estado cambiado de ${existing.status} a ${d.status}.`,
      });
      if (!existing.firstResponseAt && d.status !== "ABIERTO") {
        data.firstResponseAt = now;
        if (existing.responseDueAt && now > existing.responseDueAt) {
          data.slaResponseBreached = true;
        }
      }
      if (d.status === "RESUELTO" || d.status === "CERRADO") {
        data.resolvedAt = now;
        if (existing.resolutionDueAt && now > existing.resolutionDueAt) {
          data.slaResolutionBreached = true;
        }
      }
    }

    if (d.priority !== undefined && d.priority !== existing.priority) {
      data.priority = d.priority;
      const deadlines = await computeTicketDeadlines(d.priority, existing.createdAt);
      data.responseDueAt = deadlines.responseDueAt;
      data.resolutionDueAt = deadlines.resolutionDueAt;
      eventsToCreate.push({
        type: "PRIORITY",
        message: `Prioridad cambiada de ${existing.priority} a ${d.priority} (plazos SLA recalculados).`,
      });
    }

    if (d.assignedToId !== undefined && d.assignedToId !== existing.assignedToId) {
      data.assignedToId = d.assignedToId || null;
      eventsToCreate.push({
        type: "ASSIGN",
        message: d.assignedToId
          ? `Ticket reasignado al usuario #${d.assignedToId}.`
          : "Ticket dejado sin asignar.",
      });
    }

    if (d.resolution !== undefined) {
      data.resolution = d.resolution || null;
    }

    const ticket = await prisma.ticket.update({
      where: { id: ticketId },
      data,
    });

    for (const ev of eventsToCreate) {
      await prisma.ticketEvent.create({
        data: {
          ticketId: ticket.id,
          userId: session.userId,
          userName: session.name,
          type: ev.type,
          message: ev.message,
        },
      });
    }

    if (d.stockUsed && d.stockUsed.length > 0) {
      for (const su of d.stockUsed) {
        await registerMovement(
          {
            itemId: su.itemId,
            locationId: su.locationId,
            quantity: su.quantity,
            type: "SALIDA",
            ticketId: ticket.id,
            assetId: ticket.assetId || null,
            notes: `Usado en ticket ${ticket.ticketCode}`,
          },
          session
        );
      }
    }

    if (d.convertToMaintenance && ticket.assetId) {
      await prisma.maintenance.create({
        data: {
          assetId: ticket.assetId,
          technicianId: ticket.assignedToId || session.userId,
          type: "CORRECTIVO",
          status: "COMPLETADO",
          scheduledDate: ticket.createdAt,
          completedDate: now,
          description: `[Ticket ${ticket.ticketCode}] ${ticket.title}. Solución: ${
            ticket.resolution || ticket.description
          }`,
        },
      });
    }

    await logAudit({
      session,
      action: d.status !== undefined && d.status !== existing.status ? "STATUS_CHANGE" : "UPDATE",
      entity: "Ticket",
      entityId: ticket.id,
      entityLabel: `${ticket.ticketCode} ${ticket.title}`,
      before: {
        status: existing.status,
        priority: existing.priority,
        assignedToId: existing.assignedToId,
        resolution: existing.resolution,
      },
      after: {
        status: ticket.status,
        priority: ticket.priority,
        assignedToId: ticket.assignedToId,
        resolution: ticket.resolution,
      },
      req,
    });

    await invalidateCache(DASHBOARD_CACHE_KEY);
    return NextResponse.json({ ticket: { ...ticket, sla: evaluateTicketSla(ticket, now) } });
  } catch (err) {
    console.error("Update ticket error:", err);
    return NextResponse.json(
      { error: "No se pudo actualizar el ticket." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireAuth(["ADMIN"]);
  if (error) return error;

  const { id } = await context.params;
  const ticketId = Number(id);
  if (Number.isNaN(ticketId)) {
    return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  }

  const existing = await prisma.ticket.findUnique({ where: { id: ticketId } });
  await prisma.ticket.delete({ where: { id: ticketId } });
  if (existing) {
    await logAudit({
      session,
      action: "DELETE",
      entity: "Ticket",
      entityId: ticketId,
      entityLabel: `${existing.ticketCode} ${existing.title}`,
      req,
    });
  }
  await invalidateCache(DASHBOARD_CACHE_KEY);
  return NextResponse.json({ ok: true });
}
