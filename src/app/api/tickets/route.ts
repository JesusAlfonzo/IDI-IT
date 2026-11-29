import { NextResponse } from "next/server";
import { prisma } from "@server/db/prisma";
import { createWithSequentialCode } from "@server/db/sequences";
import { invalidateCache, DASHBOARD_CACHE_KEY } from "@server/db/redis";
import { logAudit } from "@server/security/audit";
import { computeTicketDeadlines, evaluateTicketSla } from "@server/services/sla";
import { notify } from "@server/jobs/notify";
import { createTicketSchema } from "@/shared/schemas/tickets";
import {
  buildPaginationMeta,
  parseOptionalPagination,
} from "@/shared/schemas/pagination";
import { parseJsonBody, withApiHandler } from "@/server/http/api-handler";
import type { Prisma, TicketPriority, TicketStatus } from "@prisma/client";

async function generateTicketCode(offset = 0): Promise<string> {
  const count = await prisma.ticket.count();
  let seq = count + 1 + offset;
  while (true) {
    const code = `TKT-${String(seq).padStart(4, "0")}`;
    const exists = await prisma.ticket.findUnique({ where: { ticketCode: code } });
    if (!exists) return code;
    seq++;
  }
}

export const GET = withApiHandler({ name: "tickets.get" }, async ({ req }) => {
  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status") as TicketStatus | null;
  const priority = searchParams.get("priority") as TicketPriority | null;
  const slaFilter = searchParams.get("sla") || searchParams.get("slaStatus");
  const sort = searchParams.get("sort");
  const pag = parseOptionalPagination(searchParams, 25, 100);

  const where: Prisma.TicketWhereInput = {};
  if (status && status !== ("ALL" as unknown as TicketStatus)) where.status = status;
  if (priority && priority !== ("ALL" as unknown as TicketPriority))
    where.priority = priority;

  const hasSlaFilter = Boolean(slaFilter) && slaFilter !== "ALL";
  if (
    hasSlaFilter &&
    (slaFilter === "VENCIDO" ||
      slaFilter === "EN_RIESGO" ||
      slaFilter === "ATENCION")
  ) {
    if (!where.status) {
      where.status = { in: ["ABIERTO", "EN_PROGRESO"] };
    } else if (where.status === "RESUELTO" || where.status === "CERRADO") {
      where.status = { in: [] };
    }
  }

  const include = {
    asset: { select: { id: true, assetCode: true, name: true, category: true } },
    assignedTo: { select: { id: true, name: true } },
  } satisfies Prisma.TicketInclude;

  const orderBy: Prisma.TicketOrderByWithRelationInput[] =
    sort === "urgent"
      ? [
          { status: "asc" },
          { resolutionDueAt: { sort: "asc", nulls: "last" } },
          { createdAt: "desc" },
        ]
      : [{ createdAt: "desc" }];

  if (pag.enabled && !hasSlaFilter) {
    const [tickets, total] = await Promise.all([
      prisma.ticket.findMany({
        where,
        include,
        orderBy,
        skip: pag.skip,
        take: pag.pageSize,
      }),
      prisma.ticket.count({ where }),
    ]);

    const now = new Date();
    const enriched = tickets.map((t) => ({
      ...t,
      sla: evaluateTicketSla(t, now),
    }));

    return NextResponse.json({
      tickets: enriched,
      pagination: buildPaginationMeta(total, pag.page, pag.pageSize),
    });
  }

  const tickets = await prisma.ticket.findMany({
    where,
    include,
    orderBy,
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

  if (pag.enabled) {
    const total = enriched.length;
    const paged = enriched.slice(pag.skip, pag.skip + pag.pageSize);
    return NextResponse.json({
      tickets: paged,
      pagination: buildPaginationMeta(total, pag.page, pag.pageSize),
    });
  }

  return NextResponse.json({ tickets: enriched });
});

export const POST = withApiHandler(
  { name: "tickets.post", roles: ["ADMIN", "TECH"] },
  async ({ req, session }) => {
    const d = await parseJsonBody(req, createTicketSchema);
    const now = new Date();
    const deadlines = await computeTicketDeadlines(d.priority, now);

    const ticket = await createWithSequentialCode({
      lockName: "ticket:TKT",
      generateCode: (offset) => generateTicketCode(offset),
      createRecord: (ticketCode) =>
        prisma.ticket.create({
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
        }),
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
  }
);
