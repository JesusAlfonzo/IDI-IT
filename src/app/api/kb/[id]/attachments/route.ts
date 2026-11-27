import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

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

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { error } = await requireAuth();
  if (error) return error;

  const { id } = await context.params;
  const kbArticleId = Number(id);
  const { searchParams } = new URL(req.url);
  const attachmentId = Number(searchParams.get("attachmentId"));

  const att = await prisma.attachment.findFirst({
    where: { id: attachmentId, kbArticleId },
  });
  if (!att) return NextResponse.json({ error: "No encontrado" }, { status: 404 });

  const fullPath = path.join(process.cwd(), att.storedPath);
  if (!fs.existsSync(fullPath)) {
    return NextResponse.json({ error: "Archivo no disponible" }, { status: 404 });
  }

  return new NextResponse(fs.readFileSync(fullPath), {
    headers: {
      "Content-Type": att.mimeType,
      "Content-Disposition": `inline; filename="${encodeURIComponent(att.fileName)}"`,
    },
  });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireAuth(["ADMIN", "TECH"]);
  if (error) return error;

  const { id } = await context.params;
  const kbArticleId = Number(id);
  const article = await prisma.kbArticle.findUnique({ where: { id: kbArticleId } });
  if (!article) return NextResponse.json({ error: "Guía no encontrada" }, { status: 404 });

  const form = await req.formData();
  const file = form.get("file");
  if (!file || typeof file === "string") {
    return NextResponse.json({ error: "Archivo requerido" }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "Máximo 15 MB" }, { status: 400 });
  }

  const buf = Buffer.from(await file.arrayBuffer());
  const detected = detectRealMime(buf);
  if (!detected) {
    return NextResponse.json(
      { error: "Sube únicamente PDF, JPG, PNG o WebP." },
      { status: 400 }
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

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireAuth(["ADMIN", "TECH"]);
  if (error) return error;

  const { id } = await context.params;
  const kbArticleId = Number(id);
  const { searchParams } = new URL(req.url);
  const attachmentId = Number(searchParams.get("attachmentId"));

  const att = await prisma.attachment.findFirst({
    where: { id: attachmentId, kbArticleId },
  });
  if (!att) return NextResponse.json({ error: "No encontrado" }, { status: 404 });

  const fullPath = path.join(process.cwd(), att.storedPath);
  if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);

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
