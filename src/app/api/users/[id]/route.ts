import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@server/db/prisma";
import { invalidateUserSessions, requireAuth } from "@server/security/auth";
import { logAudit } from "@server/security/audit";

const updateUserSchema = z.object({
  name: z.string().min(2).optional(),
  role: z.enum(["ADMIN", "TECH", "VIEWER"]).optional(),
  active: z.boolean().optional(),
  password: z.string().min(6).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireAuth(["ADMIN"]);
  if (error) return error;

  const { id } = await context.params;
  const userId = Number(id);
  if (Number.isNaN(userId)) {
    return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  }

  try {
    const body = await req.json();
    const parsed = updateUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos" },
        { status: 400 }
      );
    }

    if (userId === session.userId && parsed.data.active === false) {
      return NextResponse.json(
        { error: "No puedes desactivar tu propia cuenta." },
        { status: 400 }
      );
    }

    const data: Record<string, unknown> = {};
    if (parsed.data.name) data.name = parsed.data.name.trim();
    if (parsed.data.role) data.role = parsed.data.role;
    if (typeof parsed.data.active === "boolean") data.active = parsed.data.active;
    if (parsed.data.password) {
      data.passwordHash = await bcrypt.hash(parsed.data.password, 10);
    }

    const before = await prisma.user.findUnique({
      where: { id: userId },
      select: { name: true, role: true, active: true, email: true },
    });
    if (!before) {
      return NextResponse.json({ error: "Usuario no encontrado." }, { status: 404 });
    }

    const user = await prisma.user.update({
      where: { id: userId },
      data,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        active: true,
        createdAt: true,
      },
    });

    const passwordChanged = Boolean(parsed.data.password);
    const roleChanged = Boolean(parsed.data.role && parsed.data.role !== before.role);
    const deactivated = parsed.data.active === false || !user.active;
    if (passwordChanged || roleChanged || deactivated) {
      await invalidateUserSessions(userId);
    }

    await logAudit({
      session,
      action: "UPDATE",
      entity: "User",
      entityId: user.id,
      entityLabel: `${user.name} (${user.email})`,
      before: { ...before },
      after: {
        name: user.name,
        role: user.role,
        active: user.active,
        ...(parsed.data.password ? { password: "••••" } : {}),
      },
      req,
    });

    return NextResponse.json({ user });
  } catch (err) {
    console.error("Update user error:", err);
    return NextResponse.json(
      { error: "No se pudo actualizar el usuario." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireAuth(["ADMIN"]);
  if (error) return error;

  const { id } = await context.params;
  const userId = Number(id);
  if (Number.isNaN(userId)) {
    return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  }

  if (userId === session.userId) {
    return NextResponse.json(
      { error: "No puedes desactivar tu propia cuenta." },
      { status: 400 }
    );
  }

  try {
    const existing = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, email: true, role: true, active: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Usuario no encontrado." }, { status: 404 });
    }

    await prisma.user.update({
      where: { id: userId },
      data: { active: false },
    });

    await invalidateUserSessions(userId);

    await logAudit({
      session,
      action: "DELETE",
      entity: "User",
      entityId: existing.id,
      entityLabel: `${existing.name} (${existing.email})`,
      before: { active: existing.active },
      after: { active: false },
      req,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Delete user error:", err);
    return NextResponse.json(
      { error: "No se pudo desactivar el usuario." },
      { status: 500 }
    );
  }
}
