import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { prisma } from "@server/db/prisma";
import { requireAuth } from "@server/security/auth";
import { redis } from "@server/db/redis";
import { getSettingRaw } from "@server/config/settings";

export async function GET() {
  const { session, error } = await requireAuth();
  if (error) return error;

  const [user, botUsername, botToken] = await Promise.all([
    prisma.user.findUnique({
      where: { id: session.userId },
      select: {
        telegramChatId: true,
        notifyTelegram: true,
        notifyEmail: true,
      },
    }),
    getSettingRaw("telegram.botUsername"),
    getSettingRaw("telegram.botToken"),
  ]);

  return NextResponse.json({
    linked: Boolean(user?.telegramChatId),
    telegramChatId: user?.telegramChatId || null,
    notifyTelegram: user?.notifyTelegram ?? true,
    notifyEmail: user?.notifyEmail ?? true,
    botConfigured: Boolean(botToken),
    botUsername: botUsername || "",
  });
}

// POST: genera código de vinculación o verifica los mensajes recibidos del bot (getUpdates)
export async function POST(req: NextRequest) {
  const { session, error } = await requireAuth();
  if (error) return error;

  const body = (await req.json().catch(() => ({}))) as {
    action?: "generate" | "verify" | "unlink" | "preferences";
    notifyTelegram?: boolean;
    notifyEmail?: boolean;
  };

  if (body.action === "unlink") {
    await prisma.user.update({
      where: { id: session.userId },
      data: { telegramChatId: null },
    });
    return NextResponse.json({ ok: true, linked: false });
  }

  if (body.action === "preferences") {
    await prisma.user.update({
      where: { id: session.userId },
      data: {
        ...(typeof body.notifyTelegram === "boolean"
          ? { notifyTelegram: body.notifyTelegram }
          : {}),
        ...(typeof body.notifyEmail === "boolean"
          ? { notifyEmail: body.notifyEmail }
          : {}),
      },
    });
    return NextResponse.json({ ok: true });
  }

  const botToken = await getSettingRaw("telegram.botToken");
  if (!botToken) {
    return NextResponse.json(
      { error: "El administrador aún no configuró el token del bot de Telegram." },
      { status: 400 }
    );
  }

  if (body.action === "verify") {
    const expectedCode = await redis.get(`tg:link:user:${session.userId}`);
    if (!expectedCode) {
      return NextResponse.json(
        { linked: false, error: "El código expiró. Genera uno nuevo." },
        { status: 400 }
      );
    }

    try {
      const res = await fetch(
        `https://api.telegram.org/bot${botToken}/getUpdates?offset=-50&limit=50`,
        {
          signal: AbortSignal.timeout(10_000),
        }
      );
      const data = (await res.json()) as {
        ok?: boolean;
        result?: Array<{
          message?: { text?: string; chat?: { id?: number | string } };
        }>;
      };
      if (!data.ok || !Array.isArray(data.result)) {
        return NextResponse.json(
          { linked: false, error: "No se pudo consultar Telegram." },
          { status: 400 }
        );
      }

      const match = [...data.result]
        .reverse()
        .find((u) => u.message?.text?.includes(expectedCode));

      if (!match?.message?.chat?.id) {
        return NextResponse.json({
          linked: false,
          message: "Todavía no recibimos tu mensaje en el bot. Envíalo y vuelve a pulsar Verificar.",
        });
      }

      const chatId = String(match.message.chat.id);
      await prisma.user.update({
        where: { id: session.userId },
        data: { telegramChatId: chatId },
      });
      await redis.del(`tg:link:user:${session.userId}`);

      return NextResponse.json({ linked: true, telegramChatId: chatId });
    } catch {
      return NextResponse.json(
        { linked: false, error: "Error conectando con la API de Telegram." },
        { status: 500 }
      );
    }
  }

  // Default: generate code
  const code = `IDI-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
  await redis.set(`tg:link:user:${session.userId}`, code, "EX", 600);
  const botUsername = (await getSettingRaw("telegram.botUsername")) || "";

  return NextResponse.json({
    code,
    botUsername,
    deepLink: botUsername ? `https://t.me/${botUsername}?start=${code}` : null,
  });
}
