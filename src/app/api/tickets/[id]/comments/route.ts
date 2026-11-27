import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

const commentSchema = z.object({
  message: z.string().trim().min(1, "Escribe un comentario"),
});

export async function POST(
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

  const body = await req.json();
  const parsed = commentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.errors[0]?.message || "Comentario inválido" },
      { status: 400 }
    );
  }

  const ticket = await prisma.ticket.findUnique({ where: { id: ticketId } });
  if (!ticket) {
    return NextResponse.json({ error: "Ticket no encontrado" }, { status: 404 });
  }

  const now = new Date();
  const event = await prisma.ticketEvent.create({
    data: {
      ticketId,
      userId: session.userId,
      userName: session.name,
      type: "COMMENT",
      message: parsed.data.message,
    },
  });

  // Si aún no tenía primera respuesta, marcarla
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
    changes: { comentario: parsed.data.message.slice(0, 140) },
    req,
  });

  return NextResponse.json({ event }, { status: 201 });
}
