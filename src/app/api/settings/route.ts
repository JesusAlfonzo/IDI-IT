import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@server/db/prisma";
import { requireAuth } from "@server/security/auth";
import { logAudit } from "@server/security/audit";
import {
  getSettingRaw,
  getSettingJson,
  setSetting,
  DEFAULT_BUSINESS_HOURS,
  DEFAULT_QUIET_HOURS,
  DEFAULT_MONITOR_CONFIG,
  DEFAULT_NOTIFY_EVENTS,
  DEFAULT_FINANCE_CONFIG,
} from "@server/config/settings";
import { FALLBACK_SLA_POLICIES } from "@server/services/sla";
import type { TicketPriority } from "@prisma/client";

export async function GET() {
  const { error } = await requireAuth(["ADMIN"]);
  if (error) return error;

  const [
    botToken,
    botUsername,
    smtpUser,
    smtpPass,
    businessHours,
    quietHours,
    monitorConfig,
    notifyEvents,
    financeConfig,
    slaPolicies,
    recentLogs,
  ] = await Promise.all([
    getSettingRaw("telegram.botToken"),
    getSettingRaw("telegram.botUsername"),
    getSettingRaw("smtp.user"),
    getSettingRaw("smtp.appPassword"),
    getSettingJson("business.hours", DEFAULT_BUSINESS_HOURS),
    getSettingJson("quiet.hours", DEFAULT_QUIET_HOURS),
    getSettingJson("monitor.config", DEFAULT_MONITOR_CONFIG),
    getSettingJson("notify.events", DEFAULT_NOTIFY_EVENTS),
    getSettingJson("finance.config", DEFAULT_FINANCE_CONFIG),
    prisma.slaPolicy.findMany(),
    prisma.notificationLog.findMany({ orderBy: { createdAt: "desc" }, take: 30 }),
  ]);

  const policyMap = new Map(slaPolicies.map((p) => [p.priority, p]));
  const orderedPriorities: TicketPriority[] = ["CRITICA", "ALTA", "MEDIA", "BAJA"];
  const policies = orderedPriorities.map(
    (p) => policyMap.get(p) ?? FALLBACK_SLA_POLICIES[p]
  );

  return NextResponse.json({
    telegram: {
      configured: Boolean(botToken),
      botUsername: botUsername || "",
    },
    smtp: {
      user: smtpUser || "",
      configured: Boolean(smtpUser && smtpPass),
    },
    businessHours,
    quietHours,
    monitorConfig,
    notifyEvents,
    financeConfig,
    slaPolicies: policies,
    recentLogs,
  });
}

export async function PUT(req: NextRequest) {
  const { session, error } = await requireAuth(["ADMIN"]);
  if (error) return error;

  try {
    const body = await req.json();
    const changedKeys: string[] = [];

    if (body.telegram?.botToken && typeof body.telegram.botToken === "string") {
      const token = body.telegram.botToken.trim();
      await setSetting("telegram.botToken", token, { secret: true });
      changedKeys.push("telegram.botToken");
      // Intentar obtener el username del bot automáticamente
      try {
        const res = await fetch(`https://api.telegram.org/bot${token}/getMe`, {
          signal: AbortSignal.timeout(8000),
        });
        const data = (await res.json()) as { ok?: boolean; result?: { username?: string } };
        if (data.ok && data.result?.username) {
          await setSetting("telegram.botUsername", data.result.username);
        }
      } catch {
        // ignorar si no hay internet en este momento
      }
    }

    if (typeof body.telegram?.botUsername === "string" && body.telegram.botUsername.trim()) {
      await setSetting("telegram.botUsername", body.telegram.botUsername.trim().replace(/^@/, ""));
    }

    if (typeof body.smtp?.user === "string") {
      await setSetting("smtp.user", body.smtp.user.trim());
      changedKeys.push("smtp.user");
    }
    if (body.smtp?.appPassword && typeof body.smtp.appPassword === "string") {
      await setSetting("smtp.appPassword", body.smtp.appPassword.replace(/\s+/g, ""), {
        secret: true,
      });
      changedKeys.push("smtp.appPassword");
    }

    if (body.businessHours) {
      await setSetting("business.hours", body.businessHours);
      changedKeys.push("business.hours");
    }
    if (body.quietHours) {
      await setSetting("quiet.hours", body.quietHours);
      changedKeys.push("quiet.hours");
    }
    if (body.monitorConfig) {
      await setSetting("monitor.config", body.monitorConfig);
      changedKeys.push("monitor.config");
    }
    if (body.notifyEvents) {
      await setSetting("notify.events", body.notifyEvents);
      changedKeys.push("notify.events");
    }
    if (body.financeConfig) {
      await setSetting("finance.config", {
        localCurrency: String(body.financeConfig.localCurrency || "Bs").trim() || "Bs",
        exchangeRate: Math.max(0, Number(body.financeConfig.exchangeRate) || 0),
      });
      changedKeys.push("finance.config");
    }

    if (Array.isArray(body.slaPolicies)) {
      for (const p of body.slaPolicies) {
        if (!["CRITICA", "ALTA", "MEDIA", "BAJA"].includes(p.priority)) continue;
        await prisma.slaPolicy.upsert({
          where: { priority: p.priority },
          update: {
            responseMinutes: Math.max(5, Number(p.responseMinutes) || 60),
            resolutionMinutes: Math.max(15, Number(p.resolutionMinutes) || 240),
            businessHoursOnly: Boolean(p.businessHoursOnly),
          },
          create: {
            priority: p.priority,
            responseMinutes: Math.max(5, Number(p.responseMinutes) || 60),
            resolutionMinutes: Math.max(15, Number(p.resolutionMinutes) || 240),
            businessHoursOnly: Boolean(p.businessHoursOnly),
          },
        });
      }
      changedKeys.push("slaPolicies");
    }

    await logAudit({
      session,
      action: "UPDATE",
      entity: "Setting",
      entityLabel: changedKeys.join(", ") || "Configuración",
      changes: { seccionesActualizadas: changedKeys },
      req,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Update settings error:", err);
    return NextResponse.json(
      { error: "No se pudo guardar la configuración." },
      { status: 500 }
    );
  }
}
