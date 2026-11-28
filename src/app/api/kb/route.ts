import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@server/db/prisma";
import { requireAuth } from "@server/security/auth";
import { logAudit } from "@server/security/audit";
import { slugifyKbTitle, rankKbArticles } from "@server/services/kb";
import { invalidateCache, DASHBOARD_CACHE_KEY } from "@server/db/redis";

const kbSchema = z.object({
  title: z.string().trim().min(3, "Título requerido"),
  category: z.string().trim().min(2).default("Otro"),
  tags: z.array(z.string().trim()).optional().default([]),
  problem: z.string().trim().min(5, "Describe el síntoma o problema"),
  solution: z.string().trim().min(5, "Escribe los pasos de solución"),
  sourceTicketId: z.coerce.number().int().positive().optional().nullable(),
  pinned: z.boolean().optional().default(false),
});

async function uniqueSlug(title: string): Promise<string> {
  const base = slugifyKbTitle(title) || "guia-ti";
  let candidate = base;
  let n = 2;
  while (await prisma.kbArticle.findUnique({ where: { slug: candidate } })) {
    candidate = `${base}-${n++}`;
  }
  return candidate;
}

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const suggest = searchParams.get("suggest")?.trim();
  const search = searchParams.get("search")?.trim();
  const category = searchParams.get("category");

  const all = await prisma.kbArticle.findMany({
    where: category && category !== "ALL" ? { category } : undefined,
    include: {
      author: { select: { id: true, name: true } },
      sourceTicket: { select: { id: true, ticketCode: true } },
      _count: { select: { attachments: true } },
    },
    orderBy: [{ pinned: "desc" }, { helpfulCount: "desc" }, { updatedAt: "desc" }],
  });

  if (suggest) {
    return NextResponse.json({
      articles: rankKbArticles(all, suggest).slice(0, 4),
    });
  }

  if (search) {
    return NextResponse.json({
      articles: rankKbArticles(all, search),
    });
  }

  return NextResponse.json({ articles: all });
}

export async function POST(req: NextRequest) {
  const { session, error } = await requireAuth(["ADMIN", "TECH"]);
  if (error) return error;

  try {
    const body = await req.json();
    const parsed = kbSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const slug = await uniqueSlug(d.title);

    const article = await prisma.kbArticle.create({
      data: {
        slug,
        title: d.title,
        category: d.category,
        tags: d.tags.filter(Boolean),
        problem: d.problem,
        solution: d.solution,
        sourceTicketId: d.sourceTicketId || null,
        pinned: d.pinned,
        authorId: session.userId,
      },
    });

    await logAudit({
      session,
      action: "CREATE",
      entity: "KbArticle",
      entityId: article.id,
      entityLabel: article.title,
      after: { category: article.category, sourceTicketId: article.sourceTicketId },
      req,
    });

    await invalidateCache(DASHBOARD_CACHE_KEY);
    return NextResponse.json({ article }, { status: 201 });
  } catch (err) {
    console.error("Create KB article error:", err);
    return NextResponse.json(
      { error: "No se pudo crear la guía." },
      { status: 500 }
    );
  }
}
