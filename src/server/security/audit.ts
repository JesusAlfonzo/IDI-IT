import "server-only";
import type { NextRequest } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@server/db/prisma";
import type { SessionPayload } from "@server/security/auth";

const SENSITIVE_FIELDS = new Set([
  "password",
  "passwordHash",
  "licenseKey",
  "botToken",
  "appPassword",
  "secret",
  "token",
]);

const IGNORED_FIELDS = new Set(["updatedAt", "createdAt", "lastSeenAt", "lastLatencyMs"]);

export function getClientIp(req?: NextRequest): string | null {
  if (!req) return null;
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]?.trim() || null;
  return req.headers.get("x-real-ip") || "local";
}

function normalizeVal(key: string, val: unknown): unknown {
  if (val === undefined) return null;
  if (val === null) return null;
  if (SENSITIVE_FIELDS.has(key)) return val ? "••••" : null;
  if (val instanceof Date) return val.toISOString();
  if (typeof val === "object" && "toNumber" in (val as Record<string, unknown>)) {
    return Number((val as { toNumber: () => number }).toNumber());
  }
  return val;
}

export function computeAuditDiff(
  before?: Record<string, unknown> | null,
  after?: Record<string, unknown> | null
): Record<string, { antes: unknown; despues: unknown }> | null {
  if (!before && !after) return null;

  const keys = new Set([
    ...Object.keys(before || {}),
    ...Object.keys(after || {}),
  ]);

  const diff: Record<string, { antes: unknown; despues: unknown }> = {};
  for (const key of keys) {
    if (IGNORED_FIELDS.has(key)) continue;
    const prev = normalizeVal(key, before?.[key]);
    const next = normalizeVal(key, after?.[key]);
    if (JSON.stringify(prev) !== JSON.stringify(next)) {
      diff[key] = { antes: prev, despues: next };
    }
  }

  return Object.keys(diff).length > 0 ? diff : null;
}

export async function logAudit(opts: {
  session?: SessionPayload | null;
  userId?: number | null;
  userName?: string | null;
  action: string;
  entity: string;
  entityId?: string | number | null;
  entityLabel?: string | null;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  changes?: Record<string, unknown> | null;
  req?: NextRequest;
}): Promise<void> {
  try {
    const computedChanges =
      opts.changes !== undefined
        ? opts.changes
        : computeAuditDiff(opts.before, opts.after);

    await prisma.auditLog.create({
      data: {
        userId: opts.session?.userId ?? opts.userId ?? null,
        userName: opts.session?.name ?? opts.userName ?? "Sistema",
        action: opts.action,
        entity: opts.entity,
        entityId: opts.entityId != null ? String(opts.entityId) : null,
        entityLabel: opts.entityLabel || null,
        changes: (computedChanges ?? undefined) as Prisma.InputJsonValue | undefined,
        ip: getClientIp(opts.req),
      },
    });
  } catch (err) {
    // Nunca interrumpir la operación principal si falla la auditoría
    console.error("[Audit] Error guardando bitácora:", err);
  }
}
