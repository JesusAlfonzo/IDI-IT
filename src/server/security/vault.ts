import "server-only";
import bcrypt from "bcryptjs";
import type { Role, VaultVisibility } from "@prisma/client";
import { prisma } from "@server/db/prisma";
import { redis } from "@server/db/redis";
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

export async function unlockVault(
  session: SessionPayload,
  password: string
): Promise<{
  ok: boolean;
  error?: string;
  expiresAt?: string;
  ttlSeconds?: number;
}> {
  if (!canAccessVaultRole(session.role)) {
    return { ok: false, error: "Tu rol no tiene acceso a la bóveda." };
  }

  const rateKey = `ratelimit:vault:${session.userId}`;
  try {
    const attempts = Number((await redis.get(rateKey)) || 0);
    if (attempts >= 5) {
      return {
        ok: false,
        error: "Demasiados intentos fallidos. Espera 15 minutos.",
      };
    }
  } catch {
    // ignore
  }

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { passwordHash: true, active: true },
  });
  if (!user || !user.active) {
    return { ok: false, error: "Usuario inválido." };
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    try {
      const c = await redis.incr(rateKey);
      if (c === 1) await redis.expire(rateKey, 900);
    } catch {
      // ignore
    }
    return { ok: false, error: "Contraseña incorrecta." };
  }

  try {
    await redis.del(rateKey);
    await redis.set(unlockKey(session), "1", "EX", VAULT_UNLOCK_TTL_SECONDS);
  } catch {
    return { ok: false, error: "Redis no está disponible para desbloquear la bóveda." };
  }

  return {
    ok: true,
    ttlSeconds: VAULT_UNLOCK_TTL_SECONDS,
    expiresAt: new Date(Date.now() + VAULT_UNLOCK_TTL_SECONDS * 1000).toISOString(),
  };
}
