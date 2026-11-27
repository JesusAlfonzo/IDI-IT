import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { invalidateCache, DASHBOARD_CACHE_KEY } from "@/lib/redis";
import { logAudit } from "@/lib/audit";
import { computeTicketDeadlines, evaluateTicketSla } from "@/lib/sla";
import { notify } from "@/lib/notify";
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
  const slaFilter = searchParams.get("sla"); // EN_RIESGO | VENCIDO | ATENCION
  const sort = searchParams.get("sort"); // urgent | recent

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

  const now = new Date();
  let enriched = tickets.map((t) => ({
    ...t,
    sla: evaluateTicketSla(t, now),
  }));

  if (slaFilter === "EN_RIESGO") {
    enriched = enriched.filter((t) => t.sla.state === "EN_RIESGO");
  } else if (slaFilter === "VENCIDO") {
    enriched = enriched.filter((t) => t.sla.state === "VENCIDO");
  } else if (slaFilter === "ATENCION") {
    enriched = enriched.filter(
      (t) => t.sla.state === "VENCIDO" || t.sla.state === "EN_RIESGO"
    );
  }

  if (sort === "urgent") {
    const rank: Record<string, number> = {
      VENCIDO: 0,
      EN_RIESGO: 1,
      OK: 2,
      SIN_SLA: 3,
      CUMPLIDO: 4,
    };
    enriched.sort((a, b) => {
      const ra = rank[a.sla.state] ?? 5;
      const rb = rank[b.sla.state] ?? 5;
      if (ra !== rb) return ra - rb;
      const da = a.resolutionDueAt ? new Date(a.resolutionDueAt).getTime() : Infinity;
      const db = b.resolutionDueAt ? new Date(b.resolutionDueAt).getTime() : Infinity;
      return da - db;
    });
  }

  return NextResponse.json({ tickets: enriched });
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
    const now = new Date();
    const [ticketCode, deadlines] = await Promise.all([
      generateTicketCode(),
      computeTicketDeadlines(d.priority, now),
    ]);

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
        responseDueAt: deadlines.responseDueAt,
        resolutionDueAt: deadlines.resolutionDueAt,
      },
      include: {
        asset: { select: { id: true, assetCode: true, name: true } },
        assignedTo: { select: { id: true, name: true } },
      },
    });

    await prisma.ticketEvent.create({
      data: {
        ticketId: ticket.id,
        userId: session.userId,
        userName: session.name,
        type: "STATUS",
        message: `Ticket creado con prioridad ${ticket.priority}.`,
      },
    });

    await logAudit({
      session,
      action: "CREATE",
      entity: "Ticket",
      entityId: ticket.id,
      entityLabel: `${ticket.ticketCode} ${ticket.title}`,
      after: {
        ticketCode: ticket.ticketCode,
        priority: ticket.priority,
        status: ticket.status,
        reporterName: ticket.reporterName,
      },
      req,
    });

    const isCritical = ticket.priority === "CRITICA";
    void notify(isCritical ? "TICKET_CRITICAL" : "TICKET_NEW", {
      title: `${isCritical ? "🚨 Ticket CRÍTICO" : "🎫 Nuevo Ticket"}: ${ticket.ticketCode} (${ticket.priority})`,
      body: `${ticket.title}\nReportó: ${ticket.reporterName}${ticket.departmentName ? ` — ${ticket.departmentName}` : ""}${ticket.asset ? `\nEquipo: ${ticket.asset.assetCode} ${ticket.asset.name}` : ""}`,
      urlPath: `/tickets/${ticket.id}`,
      critical: isCritical,
    });

    await invalidateCache(DASHBOARD_CACHE_KEY);
    return NextResponse.json(
      { ticket: { ...ticket, sla: evaluateTicketSla(ticket, now) } },
      { status: 201 }
    );
  } catch (err) {
    console.error("Create ticket error:", err);
    return NextResponse.json(
      { error: "No se pudo crear el ticket." },
      { status: 500 }
    );
  }
}
