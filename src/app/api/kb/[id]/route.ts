import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@server/db/prisma";
import { redis } from "@server/db/redis";
import { logAudit } from "@server/security/audit";
import {
  AppError,
  parseJsonBody,
  requireIntParam,
  withApiHandler,
} from "@/server/http/api-handler";

const updateSchema = z.object({
  action: z.enum(["helpful"]).optional(),
  title: z.string().trim().min(3).optional(),
  category: z.string().trim().min(2).optional(),
  tags: z.array(z.string().trim()).optional(),
  problem: z.string().trim().min(5).optional(),
  solution: z.string().trim().min(5).optional(),
  pinned: z.boolean().optional(),
});

export const GET = withApiHandler<{ params: Promise<{ id: string }> }>(
  { name: "kb.id.get" },
  async ({ context }) => {
    const { id } = await context.params;
    const articleId = requireIntParam(id, "ID de artículo");

    const article = await prisma.kbArticle
      .update({
        where: { id: articleId },
        data: { viewsCount: { increment: 1 } },
        include: {
          author: { select: { id: true, name: true } },
          sourceTicket: { select: { id: true, ticketCode: true, title: true } },
          attachments: { orderBy: { createdAt: "desc" } },
        },
      })
      .catch(() => null);

    if (!article) {
      throw new AppError("Guía no encontrada", 404, "NOT_FOUND");
    }

    return NextResponse.json({ article });
  }
);

const UPLOADS_DIR = path.resolve(process.cwd(), "uploads");

function resolveUploadPath(storedPath: string): string | null {
  if (!storedPath) return null;
  const trimmed = storedPath.replace(/^[/\\]+/, "");
  const withoutPrefix =
    trimmed.startsWith("uploads/") || trimmed.startsWith("uploads\\")
      ? trimmed.slice("uploads/".length)
      : trimmed;
  const resolved = path.isAbsolute(storedPath)
    ? path.resolve(storedPath)
    : path.resolve(UPLOADS_DIR, withoutPrefix);
  if (resolved === UPLOADS_DIR || !resolved.startsWith(UPLOADS_DIR + path.sep)) {
    return null;
  }
  return resolved;
}

export const PATCH = withApiHandler<{ params: Promise<{ id: string }> }>(
  { name: "kb.id.patch" },
  async ({ req, context, session }) => {
    const { id } = await context.params;
    const articleId = requireIntParam(id, "ID de artículo");
    const parsed = await parseJsonBody(req, updateSchema);

    if (parsed.action === "helpful") {
      const existing = await prisma.kbArticle.findUnique({
        where: { id: articleId },
      });
      if (!existing) {
        throw new AppError("Guía no encontrada", 404, "NOT_FOUND");
      }

      const actorKey =
        session?.userId ??
        req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
        "anon";
      const dedupeKey = `kb:helpful:${articleId}:${actorKey}`;

      let alreadyVoted = false;
      try {
        if (redis) {
          const acquired = await redis.set(dedupeKey, "1", "EX", 86400, "NX");
          if (!acquired) {
            alreadyVoted = true;
          }
        }
      } catch {
        // Si Redis no está disponible temporalmente, continuar sin bloquear la petición
      }

      if (alreadyVoted) {
        return NextResponse.json({ article: existing, deduplicated: true });
      }

      const article = await prisma.kbArticle.update({
        where: { id: articleId },
        data: { helpfulCount: { increment: 1 } },
      });
      return NextResponse.json({ article });
    }

    if (session.role !== "ADMIN" && session.role !== "TECH") {
      throw new AppError(
        "No tienes permisos para realizar esta acción.",
        403,
        "FORBIDDEN"
      );
    }

    const existing = await prisma.kbArticle.findUnique({
      where: { id: articleId },
      select: { id: true },
    });
    if (!existing) {
      throw new AppError("Guía no encontrada", 404, "NOT_FOUND");
    }

    const { action: _ignore, ...fields } = parsed;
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
);

export const DELETE = withApiHandler<{ params: Promise<{ id: string }> }>(
  { name: "kb.id.delete", roles: ["ADMIN"] },
  async ({ req, context, session }) => {
    const { id } = await context.params;
    const articleId = requireIntParam(id, "ID de artículo");

    const existing = await prisma.kbArticle.findUnique({
      where: { id: articleId },
      include: { attachments: { select: { storedPath: true } } },
    });
    if (!existing) {
      throw new AppError("Guía no encontrada", 404, "NOT_FOUND");
    }

    await prisma.kbArticle.delete({ where: { id: articleId } });

    await Promise.all(
      existing.attachments.map(async (att) => {
        const filePath = resolveUploadPath(att.storedPath);
        if (!filePath) return;
        try {
          await fs.unlink(filePath);
        } catch (err) {
          if ((err as NodeJS.ErrnoException)?.code !== "ENOENT") {
            console.warn("[KB] No se pudo eliminar adjunto:", filePath, err);
          }
        }
      })
    );

    await logAudit({
      session,
      action: "DELETE",
      entity: "KbArticle",
      entityId: articleId,
      entityLabel: existing.title,
      req,
    });

    return NextResponse.json({ ok: true });
  }
);
