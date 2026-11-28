import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@server/db/prisma";
import { logAudit } from "@server/security/audit";
import {
  AppError,
  parseJsonBody,
  requireIntParam,
  withApiHandler,
} from "@/server/http/api-handler";

const commentSchema = z.object({
  message: z.string().trim().min(1, "Escribe un comentario"),
});

export const POST = withApiHandler<{ params: Promise<{ id: string }> }>(
  { name: "tickets.comments.post", roles: ["ADMIN", "TECH"] },
  async ({ req, context, session }) => {
    const { id } = await context.params;
    const ticketId = requireIntParam(id, "ID de ticket");
    const { message } = await parseJsonBody(req, commentSchema);

    const ticket = await prisma.ticket.findUnique({ where: { id: ticketId } });
    if (!ticket) {
      throw new AppError("Ticket no encontrado", 404, "NOT_FOUND");
    }

    const now = new Date();
    const event = await prisma.ticketEvent.create({
      data: {
        ticketId,
        userId: session.userId,
        userName: session.name,
        type: "COMMENT",
        message,
      },
    });

    if (!ticket.firstResponseAt) {
      await prisma.ticket.update({
        where: { id: ticketId },
        data: {
          firstResponseAt: now,
          ...(ticket.responseDueAt && now > ticket.responseDueAt
            ? { slaResponseBreached: true }
            : {}),
        },
      });
    }

    await logAudit({
      session,
      action: "COMMENT",
      entity: "Ticket",
      entityId: ticketId,
      entityLabel: ticket.ticketCode,
      changes: { comentario: message.slice(0, 140) },
      req,
    });

    return NextResponse.json({ event }, { status: 201 });
  }
);
