import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@server/db/prisma";
import { createSession, SESSION_COOKIE_NAME } from "@server/security/auth";
import { logAudit } from "@server/security/audit";
import {
  checkLoginRateLimit,
  recordFailedLogin,
  clearFailedLogin,
} from "@server/db/redis";

const loginSchema = z.object({
  email: z.string().email("Correo inválido"),
  password: z.string().min(1, "Contraseña requerida"),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Ingresa un correo y contraseña válidos." },
        { status: 400 }
      );
    }

    const email = parsed.data.email.trim().toLowerCase();
    const ip = req.headers.get("x-forwarded-for") || "local";
    const rateKey = `${ip}:${email}`;

    const rate = await checkLoginRateLimit(rateKey);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: `Demasiados intentos fallidos. Intenta nuevamente en ${Math.ceil(
            rate.retryAfterSeconds / 60
          )} minutos.`,
        },
        { status: 429 }
      );
    }

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !user.active) {
      await recordFailedLogin(rateKey);
      await logAudit({
        userName: email,
        action: "LOGIN_FAILED",
        entity: "User",
        entityLabel: email,
        changes: { motivo: !user ? "Usuario no encontrado" : "Usuario inactivo" },
        req,
      });
      return NextResponse.json(
        { error: "Credenciales incorrectas o usuario inactivo." },
        { status: 401 }
      );
    }

    const valid = await bcrypt.compare(parsed.data.password, user.passwordHash);
    if (!valid) {
      await recordFailedLogin(rateKey);
      await logAudit({
        userId: user.id,
        userName: user.name,
        action: "LOGIN_FAILED",
        entity: "User",
        entityId: user.id,
        entityLabel: user.email,
        changes: { motivo: "Contraseña incorrecta" },
        req,
      });
      return NextResponse.json(
        { error: "Credenciales incorrectas." },
        { status: 401 }
      );
    }

    await clearFailedLogin(rateKey);
    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });
    await logAudit({
      userId: user.id,
      userName: user.name,
      action: "LOGIN",
      entity: "User",
      entityId: user.id,
      entityLabel: user.email,
      req,
    });
    const token = await createSession({
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    });

    const res = NextResponse.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });

    const isSecureCookie = Boolean(
      process.env.APP_PUBLIC_URL?.startsWith("https://") ||
        req.nextUrl.protocol === "https:"
    );

    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: isSecureCookie,
      path: "/",
      maxAge: 60 * 60 * 12,
    });

    return res;
  } catch (err) {
    console.error("Login error:", err);
    const msg = err instanceof Error ? err.message : "";
    if (
      msg.includes("Can't reach database server") ||
      msg.includes("ECONNREFUSED") ||
      (err as { name?: string })?.name === "PrismaClientInitializationError"
    ) {
      return NextResponse.json(
        {
          error:
            "No hay conexión con PostgreSQL. Inicia los contenedores con 'npm run db:up' o 'npm run start:linux'.",
        },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { error: "Error interno al iniciar sesión." },
      { status: 500 }
    );
  }
}
