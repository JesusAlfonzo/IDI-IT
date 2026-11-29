import { NextResponse } from "next/server";
import { prisma } from "@server/db/prisma";
import { invalidateCache, DASHBOARD_CACHE_KEY } from "@server/db/redis";
import { logAudit } from "@server/security/audit";
import { computeTicketDeadlines, evaluateTicketSla } from "@server/services/sla";
import { registerMovement } from "@server/services/stock";
import { updateTicketSchema } from "@/shared/schemas/tickets";
import {
  AppError,
  parseJsonBody,
  requireIntParam,
  withApiHandler,
} from "@/server/http/api-handler";

export const GET = withApiHandler<{ params: Promise<{ id: string }> }>(
  { name: "tickets.id.get" },
  async ({ context }) => {
    const { id } = await context.params;
    const ticketId = requireIntParam(id, "ID de ticket");

    const ticket = await prisma.ticket.findUnique({
      where: { id: ticketId },
      include: {
        asset: {
          select: { id: true, assetCode: true, name: true, category: true },
        },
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
      throw new AppError("Ticket no encontrado", 404, "NOT_FOUND");
    }

    return NextResponse.json({
      ticket: { ...ticket, sla: evaluateTicketSla(ticket) },
    });
  }
);

export const PATCH = withApiHandler<{ params: Promise<{ id: string }> }>(
  { name: "tickets.id.patch", roles: ["ADMIN", "TECH"] },
  async ({ req, context, session }) => {
    const { id } = await context.params;
    const ticketId = requireIntParam(id, "ID de ticket");

    const existing = await prisma.ticket.findUnique({ where: { id: ticketId } });
    if (!existing) {
      throw new AppError("Ticket no encontrado", 404, "NOT_FOUND");
    }

    const d = await parseJsonBody(req, updateTicketSchema);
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
      const deadlines = await computeTicketDeadlines(
        d.priority,
        existing.createdAt
      );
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

    const ticket = await prisma.$transaction(async (tx) => {
      const updated = await tx.ticket.update({
        where: { id: ticketId },
        data,
      });

      for (const ev of eventsToCreate) {
        await tx.ticketEvent.create({
          data: {
            ticketId: updated.id,
            userId: session.userId,
            userName: session.name,
            type: ev.type,
            message: ev.message,
          },
        });
      }

      if (d.stockUsed && d.stockUsed.length > 0) {
        for (const su of d.stockUsed) {
          try {
            await registerMovement(
              {
                itemId: su.itemId,
                locationId: su.locationId,
                quantity: su.quantity,
                type: "SALIDA",
                ticketId: updated.id,
                assetId: updated.assetId || null,
                notes: `Usado en ticket ${updated.ticketCode}`,
              },
              session,
              tx
            );
          } catch (err) {
            if (err instanceof AppError) throw err;
            throw new AppError(
              err instanceof Error
                ? err.message
                : "No se pudo descontar el repuesto del stock.",
              400,
              "VALIDATION_ERROR"
            );
          }
        }
      }

      if (d.convertToMaintenance && updated.assetId) {
        const alreadyConverted = await tx.maintenance.findFirst({
          where: {
            assetId: updated.assetId,
            description: { startsWith: `[Ticket ${updated.ticketCode}]` },
          },
          select: { id: true },
        });

        if (!alreadyConverted) {
          await tx.maintenance.create({
            data: {
              assetId: updated.assetId,
              technicianId: updated.assignedToId || session.userId,
              type: "CORRECTIVO",
              status: "COMPLETADO",
              scheduledDate: updated.createdAt,
              completedDate: now,
              description: `[Ticket ${updated.ticketCode}] ${updated.title}. Solución: ${
                updated.resolution || updated.description
              }`,
            },
          });
        }
      }

      return updated;
    });

    await logAudit({
      session,
      action:
        d.status !== undefined && d.status !== existing.status
          ? "STATUS_CHANGE"
          : "UPDATE",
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
    return NextResponse.json({
      ticket: { ...ticket, sla: evaluateTicketSla(ticket, now) },
    });
  }
);

export const DELETE = withApiHandler<{ params: Promise<{ id: string }> }>(
  { name: "tickets.id.delete", roles: ["ADMIN"] },
  async ({ req, context, session }) => {
    const { id } = await context.params;
    const ticketId = requireIntParam(id, "ID de ticket");

    const existing = await prisma.ticket.findUnique({ where: { id: ticketId } });
    if (!existing) {
      throw new AppError("Ticket no encontrado", 404, "NOT_FOUND");
    }

    await prisma.ticket.delete({ where: { id: ticketId } });
    await logAudit({
      session,
      action: "DELETE",
      entity: "Ticket",
      entityId: ticketId,
      entityLabel: `${existing.ticketCode} ${existing.title}`,
      req,
    });
    await invalidateCache(DASHBOARD_CACHE_KEY);
    return NextResponse.json({ ok: true });
  }
);
