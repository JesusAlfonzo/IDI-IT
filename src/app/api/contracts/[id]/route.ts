import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@server/db/prisma";
import { logAudit } from "@server/security/audit";
import { advanceRenewalDate } from "@server/services/licenses";
import { computeContractNoticeDeadline } from "@server/jobs/renewals";
import { invalidateCache, DASHBOARD_CACHE_KEY } from "@server/db/redis";
import {
  AppError,
  parseJsonBody,
  parseOptionalDate,
  parseRequiredDate,
  requireIntParam,
  withApiHandler,
} from "@/server/http/api-handler";

const updateSchema = z.object({
  action: z.enum(["renew"]).optional(),
  title: z.string().trim().min(2).optional(),
  contractNumber: z.string().trim().optional().nullable(),
  type: z
    .enum([
      "INTERNET",
      "TELEFONIA",
      "MANTENIMIENTO",
      "SOPORTE",
      "RENTA_EQUIPOS",
      "HOSTING_CLOUD",
      "SEGURIDAD",
      "OTRO",
    ])
    .optional(),
  supplierId: z.coerce.number().int().positive().optional().nullable(),
  startDate: z.string().optional(),
  endDate: z.string().optional().nullable(),
  noticeDays: z.coerce.number().int().min(0).optional(),
  autoRenew: z.boolean().optional(),
  cost: z.coerce.number().nonnegative().optional().nullable(),
  currency: z.enum(["USD", "Bs"]).optional(),
  billingCycle: z.enum(["MENSUAL", "TRIMESTRAL", "ANUAL", "UNICO"]).optional(),
  coverage: z.string().trim().optional().nullable(),
  documentUrl: z.string().trim().optional().nullable(),
  notes: z.string().trim().optional().nullable(),
});

export const GET = withApiHandler<{ params: Promise<{ id: string }> }>(
  { name: "contracts.id.get" },
  async ({ context }) => {
    const { id } = await context.params;
    const contractId = requireIntParam(id, "ID de contrato");

    const contract = await prisma.contract.findUnique({
      where: { id: contractId },
      include: {
        supplier: {
          select: { id: true, name: true, supportPhone: true, supportEmail: true },
        },
        attachments: { orderBy: { createdAt: "desc" } },
      },
    });

    if (!contract) {
      throw new AppError("Contrato no encontrado", 404, "NOT_FOUND");
    }

    return NextResponse.json({
      contract: {
        ...contract,
        noticeDeadline: contract.endDate
          ? computeContractNoticeDeadline(
              contract.endDate,
              contract.noticeDays
            ).toISOString()
          : null,
      },
    });
  }
);

export const PATCH = withApiHandler<{ params: Promise<{ id: string }> }>(
  { name: "contracts.id.patch", roles: ["ADMIN", "TECH"] },
  async ({ req, context, session }) => {
    const { id } = await context.params;
    const contractId = requireIntParam(id, "ID de contrato");

    const existing = await prisma.contract.findUnique({ where: { id: contractId } });
    if (!existing) {
      throw new AppError("Contrato no encontrado", 404, "NOT_FOUND");
    }

    const d = await parseJsonBody(req, updateSchema);
    const data: Record<string, unknown> = {};
    if (d.action === "renew") {
      data.endDate = advanceRenewalDate(existing.endDate, existing.billingCycle);
    } else {
      if (d.title !== undefined) data.title = d.title;
      if (d.contractNumber !== undefined) data.contractNumber = d.contractNumber || null;
      if (d.type !== undefined) data.type = d.type;
      if (d.supplierId !== undefined) data.supplierId = d.supplierId || null;
      if (d.startDate !== undefined)
        data.startDate = parseRequiredDate(d.startDate, "Fecha de inicio");
      if (d.endDate !== undefined)
        data.endDate = parseOptionalDate(d.endDate, "Fecha de vencimiento");
      if (d.noticeDays !== undefined) data.noticeDays = d.noticeDays;
      if (d.autoRenew !== undefined) data.autoRenew = d.autoRenew;
      if (d.cost !== undefined) data.cost = d.cost ?? null;
      if (d.currency !== undefined) data.currency = d.currency;
      if (d.billingCycle !== undefined) data.billingCycle = d.billingCycle;
      if (d.coverage !== undefined) data.coverage = d.coverage || null;
      if (d.documentUrl !== undefined) data.documentUrl = d.documentUrl || null;
      if (d.notes !== undefined) data.notes = d.notes || null;
    }

    const contract = await prisma.contract.update({
      where: { id: contractId },
      data,
    });

    await logAudit({
      session,
      action: d.action === "renew" ? "RENEW" : "UPDATE",
      entity: "Contract",
      entityId: contract.id,
      entityLabel: contract.title,
      before: { endDate: existing.endDate, cost: existing.cost },
      after: { endDate: contract.endDate, cost: contract.cost },
      req,
    });

    await invalidateCache(DASHBOARD_CACHE_KEY);
    return NextResponse.json({ contract });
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

export const DELETE = withApiHandler<{ params: Promise<{ id: string }> }>(
  { name: "contracts.id.delete", roles: ["ADMIN"] },
  async ({ req, context, session }) => {
    const { id } = await context.params;
    const contractId = requireIntParam(id, "ID de contrato");

    const existing = await prisma.contract.findUnique({
      where: { id: contractId },
      include: { attachments: { select: { storedPath: true } } },
    });
    if (!existing) {
      throw new AppError("Contrato no encontrado", 404, "NOT_FOUND");
    }

    await prisma.contract.delete({ where: { id: contractId } });

    await Promise.all(
      existing.attachments.map(async (att) => {
        const filePath = resolveUploadPath(att.storedPath);
        if (!filePath) return;
        try {
          await fs.unlink(filePath);
        } catch (err) {
          if ((err as NodeJS.ErrnoException)?.code !== "ENOENT") {
            console.warn("[Contracts] No se pudo eliminar adjunto:", filePath, err);
          }
        }
      })
    );

    await logAudit({
      session,
      action: "DELETE",
      entity: "Contract",
      entityId: contractId,
      entityLabel: existing.title,
      req,
    });
    await invalidateCache(DASHBOARD_CACHE_KEY);
    return NextResponse.json({ ok: true });
  }
);
