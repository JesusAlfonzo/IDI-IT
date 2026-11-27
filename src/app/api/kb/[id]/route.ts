import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

const updateSchema = z.object({
  action: z.enum(["helpful"]).optional(),
  title: z.string().trim().min(3).optional(),
  category: z.string().trim().min(2).optional(),
  tags: z.array(z.string().trim()).optional(),
  problem: z.string().trim().min(5).optional(),
  solution: z.string().trim().min(5).optional(),
  pinned: z.boolean().optional(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { error } = await requireAuth();
  if (error) return error;

  const { id } = await context.params;
  const articleId = Number(id);
  if (Number.isNaN(articleId)) {
    return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  }

  const article = await prisma.kbArticle.update({
    where: { id: articleId },
    data: { viewsCount: { increment: 1 } },
    include: {
      author: { select: { id: true, name: true } },
      sourceTicket: { select: { id: true, ticketCode: true, title: true } },
      attachments: { orderBy: { createdAt: "desc" } },
    },
  }).catch(() => null);

  if (!article) {
    return NextResponse.json({ error: "Guía no encontrada" }, { status: 404 });
  }

  return NextResponse.json({ article });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const articleId = Number(id);
  if (Number.isNaN(articleId)) {
    return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  }

  const body = await req.json();
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }

  if (parsed.data.action === "helpful") {
    const { error } = await requireAuth();
    if (error) return error;
    const article = await prisma.kbArticle.update({
      where: { id: articleId },
      data: { helpfulCount: { increment: 1 } },
    });
    return NextResponse.json({ article });
  }

  const { session, error } = await requireAuth(["ADMIN", "TECH"]);
  if (error) return error;

  const { action: _ignore, ...fields } = parsed.data;
  void _ignore;
  const article = await prisma.kbArticle.update({
    where: { id: articleId },
    data: fields,
  });

  await logAudit({
    session,
    action: "UPDATE",
    entity: "KbArticle",
    entityId: article.id,
    entityLabel: article.title,
    req,
  });

  return NextResponse.json({ article });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireAuth(["ADMIN"]);
  if (error) return error;

  const { id } = await context.params;
  const articleId = Number(id);
  if (Number.isNaN(articleId)) {
    return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  }

  const existing = await prisma.kbArticle.findUnique({ where: { id: articleId } });
  await prisma.kbArticle.delete({ where: { id: articleId } });
  if (existing) {
    await logAudit({
      session,
      action: "DELETE",
      entity: "KbArticle",
      entityId: articleId,
      entityLabel: existing.title,
      req,
    });
  }

  return NextResponse.json({ ok: true });
}
