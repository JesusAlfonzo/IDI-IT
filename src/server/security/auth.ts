import "server-only";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { redis } from "@server/db/redis";
import { prisma } from "@server/db/prisma";
import type { Role } from "@prisma/client";

export const SESSION_COOKIE_NAME = "idi_it_session";
const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 horas

const DEFAULT_DEV_JWT_SECRET =
  "idi-it-super-secret-jwt-key-change-in-production-2026";

function getJwtSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET?.trim() || DEFAULT_DEV_JWT_SECRET;
  if (
    process.env.NODE_ENV === "production" &&
    secret === DEFAULT_DEV_JWT_SECRET &&
    process.env.ALLOW_DEFAULT_JWT !== "1"
  ) {
    throw new Error(
      "JWT_SECRET inseguro en producción. Define una clave aleatoria en .env antes de iniciar."
    );
  }
  return new TextEncoder().encode(secret);
}

export interface SessionPayload {
  userId: number;
  email: string;
  name: string;
  role: Role;
  jti: string;
}

interface DbUserLite {
  id: number;
  email: string;
  name: string;
  role: Role;
  active: boolean;
}

const USER_CACHE_TTL_MS = 5_000;
const userSessionCache = new Map<number, { user: DbUserLite; expiresAt: number }>();

export async function createSession(user: {
  id: number;
  email: string;
  name: string;
  role: Role;
}): Promise<string> {
  const jti = randomUUID();
  const iatMs = Date.now();
  const token = await new SignJWT({
    userId: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    jti,
    iatMs,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(getJwtSecret());

  try {
    await redis.set(`session:${jti}`, String(user.id), "EX", SESSION_TTL_SECONDS);
  } catch {
    // fallback if Redis temporarily offline
  }

  return token;
}

export async function revokeSession(token: string): Promise<void> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    const jti = payload.jti as string | undefined;
    if (jti) {
      await redis.del(`session:${jti}`);
      await redis.set(`revoked:${jti}`, "1", "EX", SESSION_TTL_SECONDS);
    }
  } catch {
    // token already invalid
  }
}

export async function invalidateUserSessions(userId: number): Promise<void> {
  userSessionCache.delete(userId);

  const nowMs = Date.now();
  const nowSec = Math.floor(nowMs / 1000);

  try {
    await Promise.all([
      redis.set(`user:revoked_before:${userId}`, String(nowSec), "EX", SESSION_TTL_SECONDS),
      redis.set(`user:revoked_before_ms:${userId}`, String(nowMs), "EX", SESSION_TTL_SECONDS),
    ]);
  } catch {
    // ignore if Redis temporarily offline
  }

  try {
    const unlockKeys = await redis.keys(`vault:unlock:${userId}:*`);
    if (unlockKeys.length > 0) {
      await redis.del(...unlockKeys);
    }
  } catch {
    // ignore if Redis temporarily offline
  }
}

export async function getSessionFromToken(token?: string): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    const jti = payload.jti as string;
    const userId = Number(payload.userId);
    if (!jti || !userId) return null;

    try {
      const [revoked, revokedBeforeMsRaw, revokedBeforeSecRaw] = await Promise.all([
        redis.get(`revoked:${jti}`),
        redis.get(`user:revoked_before_ms:${userId}`),
        redis.get(`user:revoked_before:${userId}`),
      ]);
      if (revoked) return null;

      if (revokedBeforeMsRaw && typeof payload.iatMs === "number") {
        if (payload.iatMs <= Number(revokedBeforeMsRaw)) return null;
      } else if (revokedBeforeSecRaw) {
        if ((payload.iat ?? 0) <= Number(revokedBeforeSecRaw)) return null;
      }
    } catch {
      // ignore if redis unreachable
    }

    const now = Date.now();
    const cached = userSessionCache.get(userId);
    let dbUser: DbUserLite | null = null;

    if (cached && cached.expiresAt > now) {
      dbUser = cached.user;
    } else {
      if (cached) userSessionCache.delete(userId);
      dbUser = await prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, email: true, name: true, role: true, active: true },
      });
      if (dbUser && dbUser.active) {
        if (userSessionCache.size > 500) {
          for (const [k, v] of userSessionCache.entries()) {
            if (v.expiresAt <= now) userSessionCache.delete(k);
          }
        }
        userSessionCache.set(userId, {
          user: dbUser,
          expiresAt: now + USER_CACHE_TTL_MS,
        });
      }
    }

    if (!dbUser || !dbUser.active) return null;

    return {
      userId: dbUser.id,
      email: dbUser.email,
      name: dbUser.name,
      role: dbUser.role,
      jti,
    };
  } catch {
    return null;
  }
}

export async function getCurrentSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return getSessionFromToken(token);
}

export async function requireAuth(allowedRoles?: Role[]): Promise<
  | { session: SessionPayload; error: null }
  | { session: null; error: NextResponse }
> {
  const session = await getCurrentSession();
  if (!session) {
    return {
      session: null,
      error: NextResponse.json(
        { error: "No autenticado. Inicia sesión para continuar." },
        { status: 401 }
      ),
    };
  }

  if (allowedRoles && !allowedRoles.includes(session.role)) {
    return {
      session: null,
      error: NextResponse.json(
        { error: "No tienes permisos para realizar esta acción." },
        { status: 403 }
      ),
    };
  }

  return { session, error: null };
}
