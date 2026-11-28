import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@server/db/prisma";
import { getSettingRaw } from "@server/config/settings";
import { sendTelegramDirect, sendEmailDirect } from "@server/jobs/notify";
import { runDailyBackup } from "@server/jobs/backup";
import {
  AppError,
  parseJsonBody,
  withApiHandler,
} from "@/server/http/api-handler";

const testChannelSchema = z.object({
  channel: z.enum(["TELEGRAM", "EMAIL", "BACKUP"]),
});

export const POST = withApiHandler(
  { name: "settings.test.post", roles: ["ADMIN"] },
  async ({ req, session }) => {
    const { channel } = await parseJsonBody(req, testChannelSchema);

    if (channel === "BACKUP") {
      const res = await runDailyBackup();
      return NextResponse.json(res, { status: res.ok ? 200 : 500 });
    }

    const user = await prisma.user.findUnique({ where: { id: session.userId } });
    if (!user) {
      throw new AppError("Usuario no encontrado", 404, "NOT_FOUND");
    }

    if (channel === "TELEGRAM") {
      const botToken = await getSettingRaw("telegram.botToken");
      if (!botToken) {
        return NextResponse.json(
          { ok: false, error: "Primero guarda el Token del bot de Telegram." },
          { status: 400 }
        );
      }
      if (!user.telegramChatId) {
        return NextResponse.json(
          {
            ok: false,
            error: "Primero vincula tu cuenta de Telegram con el botón de abajo.",
          },
          { status: 400 }
        );
      }
      const res = await sendTelegramDirect(
        botToken,
        user.telegramChatId,
        `<b>✅ Prueba de IDI-IT</b>\n\nHola ${user.name}, tu bot de Telegram está funcionando correctamente.`
      );
      await prisma.notificationLog.create({
        data: {
          channel: "TELEGRAM",
          event: "TEST",
          recipient: user.telegramChatId,
          message: "Mensaje de prueba desde Configuración",
          success: res.ok,
          error: res.error || null,
        },
      });
      return NextResponse.json(res, { status: res.ok ? 200 : 400 });
    }

    const [smtpUser, smtpPass] = await Promise.all([
      getSettingRaw("smtp.user"),
      getSettingRaw("smtp.appPassword"),
    ]);
    if (!smtpUser || !smtpPass) {
      return NextResponse.json(
        {
          ok: false,
          error: "Primero guarda tu correo Gmail y la Contraseña de aplicación.",
        },
        { status: 400 }
      );
    }
    const targetEmail =
      user.email.includes("@") && !user.email.endsWith(".local")
        ? user.email
        : smtpUser;
    const res = await sendEmailDirect(
      smtpUser,
      smtpPass,
      targetEmail,
      "Prueba de notificaciones IDI-IT",
      `Hola ${user.name}, el envío de correos desde IDI-IT con Gmail funciona correctamente.`
    );
    await prisma.notificationLog.create({
      data: {
        channel: "EMAIL",
        event: "TEST",
        recipient: targetEmail,
        message: "Correo de prueba desde Configuración",
        success: res.ok,
        error: res.error || null,
      },
    });
    return NextResponse.json(res, { status: res.ok ? 200 : 400 });
  }
);
