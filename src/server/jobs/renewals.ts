import "server-only";
import { prisma } from "@server/db/prisma";
import { notify } from "@server/jobs/notify";

export type RenewalKind =
  | "LICENSE"
  | "CONTRACT"
  | "CONTRACT_NOTICE"
  | "WARRANTY"
  | "PASSWORD"
  | "MANTENIMIENTO";

export interface RenewalEvent {
  uid: string;
  kind: RenewalKind;
  title: string;
  date: string; // ISO
  daysLeft: number;
  cost: number | null;
  currency: string | null;
  autoRenew?: boolean;
  urlPath: string;
  subtitle?: string;
}

export function computeContractNoticeDeadline(endDate: Date, noticeDays: number): Date {
  return new Date(endDate.getTime() - Math.max(0, noticeDays) * 24 * 60 * 60 * 1000);
}

export function daysBetweenFloor(from: Date, to: Date): number {
  const startDay = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const endDay = new Date(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.round((endDay.getTime() - startDay.getTime()) / (24 * 60 * 60 * 1000));
}

export function shouldTriggerThresholdAlert(
  daysLeft: number,
  thresholds: number[] = [60, 30, 7, 0]
): number | null {
  for (const t of thresholds) {
    if (daysLeft === t) return t;
  }
  return null;
}

export async function collectRenewals(
  from: Date,
  to: Date,
  now: Date = new Date()
): Promise<RenewalEvent[]> {
  const maintHorizon = new Date(
    Math.min(to.getTime(), now.getTime() + 30 * 24 * 60 * 60 * 1000)
  );
  const maintOverdueFloor = new Date(
    Math.min(from.getTime(), now.getTime() - 30 * 24 * 60 * 60 * 1000)
  );
  const shouldQueryMaintenances = from <= maintHorizon;

  const [
    licenses,
    contracts,
    warranties,
    vaultRotations,
    scheduledMaintenances,
    completedMaintenances,
    openMaintenanceAssets,
  ] = await Promise.all([
    prisma.license.findMany({
      where: { expiryDate: { gte: from, lte: to } },
      include: { supplier: { select: { name: true } } },
    }),
    prisma.contract.findMany({
      where: { endDate: { not: null } },
      include: { supplier: { select: { name: true } } },
    }),
    prisma.asset.findMany({
      where: {
        status: { not: "DADO_DE_BAJA" },
        warrantyExpiry: { gte: from, lte: to },
      },
      select: { id: true, assetCode: true, name: true, warrantyExpiry: true },
    }),
    prisma.vaultItem.findMany({
      where: { rotateEveryDays: { not: null } },
      select: {
        id: true,
        title: true,
        rotateEveryDays: true,
        passwordChangedAt: true,
      },
    }),
    shouldQueryMaintenances
      ? prisma.maintenance.findMany({
          where: {
            status: "PROGRAMADO",
            OR: [{ type: "PREVENTIVO" }, { recurrenceDays: { gt: 0 } }],
            scheduledDate: { gte: maintOverdueFloor, lte: maintHorizon },
            asset: { status: { not: "DADO_DE_BAJA" } },
          },
          include: {
            asset: { select: { id: true, assetCode: true, name: true } },
          },
        })
      : Promise.resolve([]),
    shouldQueryMaintenances
      ? prisma.maintenance.findMany({
          where: {
            status: "COMPLETADO",
            OR: [{ type: "PREVENTIVO" }, { recurrenceDays: { gt: 0 } }],
            nextDueDate: { not: null },
            asset: { status: { not: "DADO_DE_BAJA" } },
          },
          orderBy: [{ completedDate: "desc" }, { id: "desc" }],
          include: {
            asset: { select: { id: true, assetCode: true, name: true } },
          },
        })
      : Promise.resolve([]),
    shouldQueryMaintenances
      ? prisma.maintenance.findMany({
          where: { status: { in: ["PROGRAMADO", "EN_PROCESO"] } },
          select: { assetId: true },
          distinct: ["assetId"],
        })
      : Promise.resolve([]),
  ]);

  const events: RenewalEvent[] = [];

  for (const l of licenses) {
    if (!l.expiryDate) continue;
    events.push({
      uid: `lic-${l.id}`,
      kind: "LICENSE",
      title: `Licencia: ${l.name}`,
      subtitle: l.supplier?.name || `${l.seatsTotal} puesto(s)`,
      date: l.expiryDate.toISOString(),
      daysLeft: daysBetweenFloor(now, l.expiryDate),
      cost: l.cost ? Number(l.cost) : null,
      currency: l.currency,
      autoRenew: l.autoRenew,
      urlPath: `/licencias/${l.id}`,
    });
  }

  for (const c of contracts) {
    if (!c.endDate) continue;
    if (c.endDate >= from && c.endDate <= to) {
      events.push({
        uid: `con-${c.id}`,
        kind: "CONTRACT",
        title: `Contrato: ${c.title}`,
        subtitle: c.supplier?.name || c.type,
        date: c.endDate.toISOString(),
        daysLeft: daysBetweenFloor(now, c.endDate),
        cost: c.cost ? Number(c.cost) : null,
        currency: c.currency,
        autoRenew: c.autoRenew,
        urlPath: `/contratos/${c.id}`,
      });
    }
    if (c.noticeDays > 0) {
      const noticeDate = computeContractNoticeDeadline(c.endDate, c.noticeDays);
      if (noticeDate >= from && noticeDate <= to) {
        events.push({
          uid: `con-notice-${c.id}`,
          kind: "CONTRACT_NOTICE",
          title: `Preaviso contrato: ${c.title}`,
          subtitle: `${c.noticeDays} días antes del vencimiento`,
          date: noticeDate.toISOString(),
          daysLeft: daysBetweenFloor(now, noticeDate),
          cost: c.cost ? Number(c.cost) : null,
          currency: c.currency,
          autoRenew: c.autoRenew,
          urlPath: `/contratos/${c.id}`,
        });
      }
    }
  }

  for (const w of warranties) {
    if (!w.warrantyExpiry) continue;
    events.push({
      uid: `war-${w.id}`,
      kind: "WARRANTY",
      title: `Garantía: ${w.assetCode} ${w.name}`,
      date: w.warrantyExpiry.toISOString(),
      daysLeft: daysBetweenFloor(now, w.warrantyExpiry),
      cost: null,
      currency: null,
      urlPath: `/equipos/${w.id}`,
    });
  }

  for (const v of vaultRotations) {
    if (!v.rotateEveryDays) continue;
    const due = new Date(
      v.passwordChangedAt.getTime() + v.rotateEveryDays * 24 * 60 * 60 * 1000
    );
    if (due >= from && due <= to) {
      events.push({
        uid: `pwd-${v.id}`,
        kind: "PASSWORD",
        title: `Rotar clave: ${v.title}`,
        subtitle: `Cada ${v.rotateEveryDays} días`,
        date: due.toISOString(),
        daysLeft: daysBetweenFloor(now, due),
        cost: null,
        currency: null,
        urlPath: `/boveda`,
      });
    }
  }

  for (const m of scheduledMaintenances) {
    events.push({
      uid: `maint-${m.id}`,
      kind: "MANTENIMIENTO",
      title: `Mantenimiento preventivo: ${m.asset.assetCode} ${m.asset.name}`,
      subtitle: m.recurrenceDays
        ? `Cada ${m.recurrenceDays} días — ${m.description}`
        : m.description,
      date: m.scheduledDate.toISOString(),
      daysLeft: daysBetweenFloor(now, m.scheduledDate),
      cost: m.cost ? Number(m.cost) : null,
      currency: m.currency,
      autoRenew: Boolean(m.recurrenceDays && m.recurrenceDays > 0),
      urlPath: `/mantenimientos?assetId=${m.assetId}`,
    });
  }

  const openAssetIds = new Set(openMaintenanceAssets.map((row) => row.assetId));
  const seenCompletedAsset = new Set<number>();
  for (const m of completedMaintenances) {
    if (seenCompletedAsset.has(m.assetId)) continue;
    seenCompletedAsset.add(m.assetId);
    if (openAssetIds.has(m.assetId) || !m.nextDueDate) continue;
    if (m.nextDueDate >= maintOverdueFloor && m.nextDueDate <= maintHorizon) {
      events.push({
        uid: `maint-due-${m.id}`,
        kind: "MANTENIMIENTO",
        title: `Próximo preventivo: ${m.asset.assetCode} ${m.asset.name}`,
        subtitle: m.description,
        date: m.nextDueDate.toISOString(),
        daysLeft: daysBetweenFloor(now, m.nextDueDate),
        cost: null,
        currency: null,
        autoRenew: Boolean(m.recurrenceDays && m.recurrenceDays > 0),
        urlPath: `/mantenimientos?assetId=${m.assetId}`,
      });
    }
  }

  return events.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
}

export function generateIcsCalendar(events: RenewalEvent[]): string {
  const fmtDate = (iso: string) => {
    const d = new Date(iso);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, "0");
    const day = String(d.getUTCDate()).padStart(2, "0");
    return `${y}${m}${day}`;
  };

  const esc = (s: string) =>
    s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//IDI-IT//Calendario de Renovaciones TI//ES",
    "CALSCALE:GREGORIAN",
    "X-WR-CALNAME:Renovaciones TI (IDI-IT)",
  ];

  const stamp = new Date().toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";

  for (const ev of events) {
    const dt = fmtDate(ev.date);
    const descParts = [];
    if (ev.subtitle) descParts.push(ev.subtitle);
    if (ev.cost != null && ev.currency) descParts.push(`Costo: ${ev.cost} ${ev.currency}`);
    lines.push(
      "BEGIN:VEVENT",
      `UID:${ev.uid}@idi-it.local`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${dt}`,
      `SUMMARY:${esc(ev.title)}`,
      `DESCRIPTION:${esc(descParts.join(" - "))}`,
      "END:VEVENT"
    );
  }

  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

export async function runDailyRenewalsAndVaultChecks(): Promise<void> {
  const now = new Date();
  const from = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000);
  const in65d = new Date(now.getTime() + 65 * 24 * 60 * 60 * 1000);

  const events = await collectRenewals(from, in65d, now);

  for (const ev of events) {
    if (ev.kind === "CONTRACT_NOTICE") {
      if (ev.daysLeft === 7 || ev.daysLeft === 0) {
        await notify("CONTRACT_NOTICE", {
          title: `📑 ${ev.title}`,
          body:
            ev.daysLeft === 0
              ? "Hoy vence el plazo de preaviso si deseas no renovar este contrato."
              : `Faltan ${ev.daysLeft} días para la fecha límite de preaviso.`,
          urlPath: ev.urlPath,
          dedupeKey: `notice:${ev.uid}:${ev.daysLeft}`,
          dedupeSeconds: 20 * 3600,
        });
      }
      continue;
    }

    if (ev.kind === "PASSWORD") {
      if (ev.daysLeft <= 0) {
        await notify("PASSWORD_ROTATION", {
          title: `🔐 Toca cambiar contraseña: ${ev.title.replace("Rotar clave: ", "")}`,
          body: `Se cumplió el ciclo de rotación programado (${ev.subtitle || ""}).`,
          urlPath: "/boveda",
          dedupeKey: `pwd-rot:${ev.uid}:${now.toISOString().slice(0, 10)}`,
          dedupeSeconds: 20 * 3600,
        });
      }
      continue;
    }

    const threshold = shouldTriggerThresholdAlert(ev.daysLeft);
    if (threshold !== null) {
      await notify("RENEWAL_DUE", {
        title: `📅 ${ev.title} ${threshold === 0 ? "vence HOY" : `vence en ${threshold} días`}`,
        body: `${ev.subtitle ? `${ev.subtitle}\n` : ""}${
          ev.cost ? `Costo: ${ev.cost} ${ev.currency}` : ""
        }`.trim(),
        urlPath: ev.urlPath,
        critical: threshold <= 7,
        dedupeKey: `renewal:${ev.uid}:${threshold}`,
        dedupeSeconds: 20 * 3600,
      });
    }
  }

  // Verificar licencias con exceso de puestos
  const licenses = await prisma.license.findMany({
    include: {
      _count: { select: { seats: { where: { releasedAt: null } } } },
    },
  });
  for (const l of licenses) {
    const used = l._count.seats;
    if (used > l.seatsTotal) {
      await notify("LICENSE_OVERUSE", {
        title: `⚠️ Exceso de puestos en licencia: ${l.name}`,
        body: `Tienes ${used} puestos asignados de ${l.seatsTotal} contratados.`,
        urlPath: `/licencias/${l.id}`,
        dedupeKey: `lic-overuse:${l.id}:${now.toISOString().slice(0, 10)}`,
        dedupeSeconds: 20 * 3600,
      });
    }
  }
}
