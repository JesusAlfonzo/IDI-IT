import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import { prisma } from "@server/db/prisma";
import { redis } from "@server/db/redis";
import {
  getSettingRaw,
  getSettingJson,
  DEFAULT_QUIET_HOURS,
  DEFAULT_NOTIFY_EVENTS,
  type QuietHoursConfig,
  type NotifyEventsConfig,
} from "@server/config/settings";

export type NotifyEvent = keyof NotifyEventsConfig;

export interface NotifyPayload {
  title: string;
  body: string;
  urlPath?: string; // ej: "/tickets/12"
  critical?: boolean;
  dedupeKey?: string;
  dedupeSeconds?: number;
  forceEmail?: boolean;
}

export function isInQuietHours(now: Date, quiet: QuietHoursConfig): boolean {
  if (!quiet.enabled) return false;
  const h = now.getHours();
  if (quiet.startHour < quiet.endHour) {
    return h >= quiet.startHour && h < quiet.endHour;
  }
  // Rango que cruza medianoche (ej: 22:00 a 07:00)
  return h >= quiet.startHour || h < quiet.endHour;
}

export function buildPublicUrl(urlPath?: string): string | null {
  if (!urlPath) return null;
  const base = (process.env.APP_PUBLIC_URL || "http://localhost:3000").replace(/\/+$/, "");
  return `${base}${urlPath.startsWith("/") ? urlPath : `/${urlPath}`}`;
}

export function formatTelegramMessage(payload: NotifyPayload): string {
  const link = buildPublicUrl(payload.urlPath);
  const parts = [`<b>${escapeHtml(payload.title)}</b>`, "", escapeHtml(payload.body)];
  if (link) {
    parts.push("", `<a href="${escapeHtml(link)}">Abrir en IDI-IT</a>`);
  }
  return parts.join("\n");
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export async function sendTelegramDirect(
  botToken: string,
  chatId: string,
  htmlMessage: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: htmlMessage,
        parse_mode: "HTML",
        disable_web_page_preview: true,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      description?: string;
    };
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.description || `HTTP ${res.status}` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Error de red" };
  }
}

export interface NotifyResult {
  delivered: boolean;
  skippedQuietHours?: boolean;
}

const memoryDedupe = new Map<string, number>();

function createSmtpTransporter(smtpUser: string, smtpPass: string) {
  return nodemailer.createTransport({
    service: "gmail",
    auth: { user: smtpUser, pass: smtpPass },
    connectionTimeout: 8_000,
    greetingTimeout: 8_000,
    socketTimeout: 12_000,
  });
}

export async function sendEmailDirect(
  smtpUser: string,
  smtpPass: string,
  to: string,
  subject: string,
  textBody: string,
  linkUrl?: string | null,
  existingTransporter?: Transporter
): Promise<{ ok: boolean; error?: string }> {
  try {
    const transporter =
      existingTransporter ?? createSmtpTransporter(smtpUser, smtpPass);

    const html = `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#0f172a;">
        <div style="background:#0f172a;color:#fff;padding:16px 20px;border-radius:8px 8px 0 0;">
          <strong>IDI-IT · Sistema de Gestión TI</strong>
        </div>
        <div style="border:1px solid #e2e8f0;border-top:none;padding:20px;border-radius:0 0 8px 8px;">
          <h2 style="margin-top:0;font-size:18px;">${escapeHtml(subject)}</h2>
          <p style="white-space:pre-line;line-height:1.5;color:#334155;">${escapeHtml(textBody)}</p>
          ${
            linkUrl
              ? `<p style="margin-top:20px;"><a href="${escapeHtml(linkUrl)}" style="background:#2563eb;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none;display:inline-block;">Abrir en IDI-IT</a></p>`
              : ""
          }
        </div>
      </div>
    `;

    await transporter.sendMail({
      from: `"IDI-IT Alertas" <${smtpUser}>`,
      to,
      subject: `[IDI-IT] ${subject}`,
      text: linkUrl ? `${textBody}\n\nAbrir: ${linkUrl}` : textBody,
      html,
    });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Error SMTP" };
  }
}

export async function notify(
  event: NotifyEvent,
  payload: NotifyPayload
): Promise<NotifyResult> {
  try {
    const [eventsCfg, quietCfg, botToken, smtpUser, smtpPass] = await Promise.all([
      getSettingJson<NotifyEventsConfig>("notify.events", DEFAULT_NOTIFY_EVENTS),
      getSettingJson<QuietHoursConfig>("quiet.hours", DEFAULT_QUIET_HOURS),
      getSettingRaw("telegram.botToken"),
      getSettingRaw("smtp.user"),
      getSettingRaw("smtp.appPassword"),
    ]);

    if (!eventsCfg[event]) return { delivered: false };

    const isCritical =
      Boolean(payload.critical) ||
      event === "TICKET_CRITICAL" ||
      event === "SLA_BREACH" ||
      event === "BACKUP_FAIL";

    if (!isCritical && isInQuietHours(new Date(), quietCfg)) {
      return { delivered: false, skippedQuietHours: true };
    }

    // Verificar anti-spam en memoria y Redis antes de enviar
    if (payload.dedupeKey) {
      const memExp = memoryDedupe.get(payload.dedupeKey);
      if (memExp && memExp > Date.now()) {
        return { delivered: false };
      }
      if (memExp) {
        memoryDedupe.delete(payload.dedupeKey);
      }
      try {
        const existing = await redis.get(`notify:dedupe:${payload.dedupeKey}`);
        if (existing) return { delivered: false };
      } catch {
        // Continuar con respaldo en memoria si Redis no responde
      }
    }

    const recipients = await prisma.user.findMany({
      where: { active: true, role: { in: ["ADMIN", "TECH"] } },
      select: {
        id: true,
        email: true,
        telegramChatId: true,
        notifyTelegram: true,
        notifyEmail: true,
      },
    });

    const tgMessage = formatTelegramMessage(payload);
    const linkUrl = buildPublicUrl(payload.urlPath);
    const shouldEmail = isCritical || Boolean(payload.forceEmail) || event === "DAILY_DIGEST";

    const smtpTransporter =
      shouldEmail && smtpUser && smtpPass
        ? createSmtpTransporter(smtpUser, smtpPass)
        : null;

    let deliveredCount = 0;

    try {
      for (const user of recipients) {
        if (botToken && user.notifyTelegram && user.telegramChatId) {
          const res = await sendTelegramDirect(botToken, user.telegramChatId, tgMessage);
          if (res.ok) deliveredCount++;
          await prisma.notificationLog.create({
            data: {
              channel: "TELEGRAM",
              event,
              recipient: user.telegramChatId,
              message: `${payload.title} — ${payload.body}`.slice(0, 500),
              success: res.ok,
              error: res.error || null,
            },
          });
        }

        if (smtpTransporter && smtpUser && smtpPass && user.notifyEmail && user.email) {
          const res = await sendEmailDirect(
            smtpUser,
            smtpPass,
            user.email,
            payload.title,
            payload.body,
            linkUrl,
            smtpTransporter
          );
          if (res.ok) deliveredCount++;
          await prisma.notificationLog.create({
            data: {
              channel: "EMAIL",
              event,
              recipient: user.email,
              message: `${payload.title} — ${payload.body}`.slice(0, 500),
              success: res.ok,
              error: res.error || null,
            },
          });
        }
      }
    } finally {
      smtpTransporter?.close();
    }

    // Registrar dedupe solo tras al menos una entrega exitosa
    if (deliveredCount > 0 && payload.dedupeKey) {
      const ttlSec = payload.dedupeSeconds ?? 300;
      const nowMs = Date.now();
      memoryDedupe.set(payload.dedupeKey, nowMs + ttlSec * 1000);
      if (memoryDedupe.size > 1000) {
        for (const [k, exp] of memoryDedupe) {
          if (exp <= nowMs) memoryDedupe.delete(k);
        }
      }
      try {
        await redis.set(`notify:dedupe:${payload.dedupeKey}`, "1", "EX", ttlSec);
      } catch {
        // Respaldo en memoria activo cuando Redis falla
      }
    }

    return { delivered: deliveredCount > 0 };
  } catch (err) {
    console.error("[Notify] Error enviando notificación:", err);
    return { delivered: false };
  }
}
