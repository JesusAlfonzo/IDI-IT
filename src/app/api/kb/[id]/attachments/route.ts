import { NextResponse } from "next/server";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { prisma } from "@server/db/prisma";
import { logAudit } from "@server/security/audit";
import {
  AppError,
  requireIntParam,
  withApiHandler,
} from "@/server/http/api-handler";

const MAX_BYTES = 15 * 1024 * 1024;
const KB_UPLOAD_DIR = path.join(process.cwd(), "uploads", "conocimiento");

function detectRealMime(buf: Buffer): { mime: string; ext: string } | null {
  if (buf.length >= 4 && buf.subarray(0, 4).toString("ascii") === "%PDF") {
    return { mime: "application/pdf", ext: "pdf" };
  }
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mime: "image/jpeg", ext: "jpg" };
  }
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    return { mime: "image/png", ext: "png" };
  }
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { mime: "image/webp", ext: "webp" };
  }
  return null;
}

export const GET = withApiHandler<{ params: Promise<{ id: string }> }>(
  { name: "kb.attachments.get" },
  async ({ req, context }) => {
    const { id } = await context.params;
    const kbArticleId = requireIntParam(id, "ID de artículo");
    const { searchParams } = new URL(req.url);
    const attachmentId = requireIntParam(
      searchParams.get("attachmentId"),
      "ID de adjunto"
    );

    const att = await prisma.attachment.findFirst({
      where: { id: attachmentId, kbArticleId },
    });
    if (!att) throw new AppError("Archivo no encontrado", 404, "NOT_FOUND");

    const fullPath = path.join(process.cwd(), att.storedPath);
    if (!fs.existsSync(fullPath)) {
      throw new AppError("Archivo físico no disponible", 404, "NOT_FOUND");
    }

    return new NextResponse(fs.readFileSync(fullPath), {
      headers: {
        "Content-Type": att.mimeType,
        "Content-Disposition": `inline; filename="${encodeURIComponent(att.fileName)}"`,
      },
    });
  }
);

export const POST = withApiHandler<{ params: Promise<{ id: string }> }>(
  { name: "kb.attachments.post", roles: ["ADMIN", "TECH"] },
  async ({ req, context, session }) => {
    const { id } = await context.params;
    const kbArticleId = requireIntParam(id, "ID de artículo");
    const article = await prisma.kbArticle.findUnique({ where: { id: kbArticleId } });
    if (!article) throw new AppError("Guía no encontrada", 404, "NOT_FOUND");

    const form = await req.formData();
    const file = form.get("file");
    if (!file || typeof file === "string") {
      throw new AppError("Archivo requerido", 400, "VALIDATION_ERROR");
    }
    if (file.size > MAX_BYTES) {
      throw new AppError("El archivo supera el máximo de 15 MB", 400, "VALIDATION_ERROR");
    }

    const buf = Buffer.from(await file.arrayBuffer());
    const detected = detectRealMime(buf);
    if (!detected) {
      throw new AppError(
        "Sube únicamente PDF, JPG, PNG o WebP.",
        400,
        "VALIDATION_ERROR"
      );
    }

    if (!fs.existsSync(KB_UPLOAD_DIR)) fs.mkdirSync(KB_UPLOAD_DIR, { recursive: true });
    const randomName = `${crypto.randomUUID()}.${detected.ext}`;
    const relPath = path.join("uploads", "conocimiento", randomName);
    fs.writeFileSync(path.join(process.cwd(), relPath), buf);

    const attachment = await prisma.attachment.create({
      data: {
        kbArticleId,
        fileName: file.name || randomName,
        storedPath: relPath,
        mimeType: detected.mime,
        sizeBytes: buf.length,
        uploadedBy: session.userId,
      },
    });

    await logAudit({
      session,
      action: "UPLOAD",
      entity: "KbArticle",
      entityId: kbArticleId,
      entityLabel: `${article.title} — ${attachment.fileName}`,
      req,
    });

    return NextResponse.json({ attachment }, { status: 201 });
  }
);

export const DELETE = withApiHandler<{ params: Promise<{ id: string }> }>(
  { name: "kb.attachments.delete", roles: ["ADMIN", "TECH"] },
  async ({ req, context, session }) => {
    const { id } = await context.params;
    const kbArticleId = requireIntParam(id, "ID de artículo");
    const { searchParams } = new URL(req.url);
    const attachmentId = requireIntParam(
      searchParams.get("attachmentId"),
      "ID de adjunto"
    );

    const att = await prisma.attachment.findFirst({
      where: { id: attachmentId, kbArticleId },
    });
    if (!att) throw new AppError("Adjunto no encontrado", 404, "NOT_FOUND");

    const fullPath = path.join(process.cwd(), att.storedPath);
    if (fs.existsSync(fullPath)) {
      try {
        fs.unlinkSync(fullPath);
      } catch {
        // ignore fs cleanup race
      }
    }

    await prisma.attachment.delete({ where: { id: att.id } });
    await logAudit({
      session,
      action: "DELETE",
      entity: "Attachment",
      entityId: att.id,
      entityLabel: att.fileName,
      req,
    });

    return NextResponse.json({ ok: true });
  }
);
