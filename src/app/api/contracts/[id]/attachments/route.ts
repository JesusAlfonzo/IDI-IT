import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { prisma } from "@server/db/prisma";
import { requireAuth } from "@server/security/auth";
import { logAudit } from "@server/security/audit";

const MAX_BYTES = 15 * 1024 * 1024; // 15 MB
const CONTRACT_UPLOAD_DIR = path.join(process.cwd(), "uploads", "contratos");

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
  const contractId = Number(id);
  const { searchParams } = new URL(req.url);
  const attachmentId = Number(searchParams.get("attachmentId"));

  if (Number.isNaN(contractId) || Number.isNaN(attachmentId)) {
    return NextResponse.json({ error: "Parámetros inválidos" }, { status: 400 });
  }

  const att = await prisma.attachment.findFirst({
    where: { id: attachmentId, contractId },
  });
  if (!att) {
    return NextResponse.json({ error: "Archivo no encontrado" }, { status: 404 });
  }

  const fullPath = path.join(process.cwd(), att.storedPath);
  if (!fs.existsSync(fullPath)) {
    return NextResponse.json({ error: "Archivo físico no disponible" }, { status: 404 });
  }

  const fileBuf = fs.readFileSync(fullPath);
  return new NextResponse(fileBuf, {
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
  const contractId = Number(id);
  if (Number.isNaN(contractId)) {
    return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  }

  const contract = await prisma.contract.findUnique({ where: { id: contractId } });
  if (!contract) {
    return NextResponse.json({ error: "Contrato no encontrado" }, { status: 404 });
  }

  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!file || typeof file === "string") {
      return NextResponse.json({ error: "Archivo no recibido." }, { status: 400 });
    }

    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: "El archivo supera el máximo permitido de 15 MB." },
        { status: 400 }
      );
    }

    const buf = Buffer.from(await file.arrayBuffer());
    const detected = detectRealMime(buf);
    if (!detected) {
      return NextResponse.json(
        { error: "Formato no permitido. Sube únicamente PDF, JPG, PNG o WebP." },
        { status: 400 }
      );
    }

    if (!fs.existsSync(CONTRACT_UPLOAD_DIR)) {
      fs.mkdirSync(CONTRACT_UPLOAD_DIR, { recursive: true });
    }

    const randomName = `${crypto.randomUUID()}.${detected.ext}`;
    const relPath = path.join("uploads", "contratos", randomName);
    fs.writeFileSync(path.join(process.cwd(), relPath), buf);

    const attachment = await prisma.attachment.create({
      data: {
        contractId,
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
      entity: "Contract",
      entityId: contractId,
      entityLabel: `${contract.title} — ${attachment.fileName}`,
      req,
    });

    return NextResponse.json({ attachment }, { status: 201 });
  } catch (err) {
    console.error("Upload attachment error:", err);
    return NextResponse.json(
      { error: "Error guardando el archivo adjunto." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireAuth(["ADMIN", "TECH"]);
  if (error) return error;

  const { id } = await context.params;
  const contractId = Number(id);
  const { searchParams } = new URL(req.url);
  const attachmentId = Number(searchParams.get("attachmentId"));

  const att = await prisma.attachment.findFirst({
    where: { id: attachmentId, contractId },
  });
  if (!att) {
    return NextResponse.json({ error: "Adjunto no encontrado" }, { status: 404 });
  }

  const fullPath = path.join(process.cwd(), att.storedPath);
  if (fs.existsSync(fullPath)) {
    try {
      fs.unlinkSync(fullPath);
    } catch {
      // ignore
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
