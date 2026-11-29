import "server-only";
import bcrypt from "bcryptjs";
import type { Role, VaultVisibility } from "@prisma/client";
import { prisma } from "@server/db/prisma";
import { atomicRateLimitIncr, redis } from "@server/db/redis";
import type { SessionPayload } from "@server/security/auth";

export const VAULT_UNLOCK_TTL_SECONDS = 60 * 10; // 10 minutos

function unlockKey(session: SessionPayload): string {
  return `vault:unlock:${session.userId}:${session.jti}`;
}

export function canAccessVaultRole(role: Role): boolean {
  return role === "ADMIN" || role === "TECH";
}

export function canAccessVaultItem(role: Role, visibility: VaultVisibility): boolean {
  if (role === "ADMIN") return true;
  if (role === "TECH") return visibility === "COMPARTIDA";
  return false;
}

export async function getVaultUnlockTtl(session: SessionPayload): Promise<number> {
  try {
    const ttl = await redis.ttl(unlockKey(session));
    return ttl > 0 ? ttl : 0;
  } catch {
    return 0;
  }
}

export async function isVaultUnlocked(session: SessionPayload): Promise<boolean> {
  const ttl = await getVaultUnlockTtl(session);
  return ttl > 0;
}

export async function lockVault(session: SessionPayload): Promise<void> {
  try {
    await redis.del(unlockKey(session));
  } catch {
    // ignore
  }
}

export type VaultUnlockErrorCode =
  | "FORBIDDEN"
  | "RATE_LIMITED"
  | "UNAUTHORIZED"
  | "SERVICE_UNAVAILABLE";

export interface UnlockVaultResult {
  ok: boolean;
  status?: 401 | 403 | 429 | 503;
  code?: VaultUnlockErrorCode;
  error?: string;
  expiresAt?: string;
  ttlSeconds?: number;
}

export async function unlockVault(
  session: SessionPayload,
  password: string
): Promise<UnlockVaultResult> {
  if (!canAccessVaultRole(session.role)) {
    return {
      ok: false,
      status: 403,
      code: "FORBIDDEN",
      error: "Tu rol no tiene acceso a la bóveda.",
    };
  }

  const rateKey = `ratelimit:vault:${session.userId}`;
  try {
    const attempts = Number((await redis.get(rateKey)) || 0);
    if (attempts >= 5) {
      return {
        ok: false,
        status: 429,
        code: "RATE_LIMITED",
        error: "Demasiados intentos fallidos. Espera 15 minutos.",
      };
    }
  } catch {
    return {
      ok: false,
      status: 503,
      code: "SERVICE_UNAVAILABLE",
      error: "Servicio Redis no disponible para desbloquear la bóveda temporal.",
    };
  }

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { passwordHash: true, active: true },
  });
  if (!user || !user.active) {
    return {
      ok: false,
      status: 401,
      code: "UNAUTHORIZED",
      error: "Usuario inválido.",
    };
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    try {
      await atomicRateLimitIncr(rateKey, 900);
    } catch {
      return {
        ok: false,
        status: 503,
        code: "SERVICE_UNAVAILABLE",
        error: "Servicio Redis no disponible para desbloquear la bóveda temporal.",
      };
    }
    return {
      ok: false,
      status: 401,
      code: "UNAUTHORIZED",
      error: "Contraseña incorrecta.",
    };
  }

  try {
    await redis.del(rateKey);
    await redis.set(unlockKey(session), "1", "EX", VAULT_UNLOCK_TTL_SECONDS);
  } catch {
    return {
      ok: false,
      status: 503,
      code: "SERVICE_UNAVAILABLE",
      error: "Servicio Redis no disponible para desbloquear la bóveda temporal.",
    };
  }

  return {
    ok: true,
    ttlSeconds: VAULT_UNLOCK_TTL_SECONDS,
    expiresAt: new Date(Date.now() + VAULT_UNLOCK_TTL_SECONDS * 1000).toISOString(),
  };
}
