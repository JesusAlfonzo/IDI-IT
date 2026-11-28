import "server-only";
import type { TicketPriority, TicketStatus } from "@prisma/client";
import { prisma } from "@server/db/prisma";
import {
  getSettingJson,
  DEFAULT_BUSINESS_HOURS,
  type BusinessHoursConfig,
} from "@server/config/settings";

export interface SlaPolicyData {
  priority: TicketPriority;
  responseMinutes: number;
  resolutionMinutes: number;
  businessHoursOnly: boolean;
}

export const FALLBACK_SLA_POLICIES: Record<TicketPriority, SlaPolicyData> = {
  CRITICA: { priority: "CRITICA", responseMinutes: 30, resolutionMinutes: 240, businessHoursOnly: false },
  ALTA: { priority: "ALTA", responseMinutes: 120, resolutionMinutes: 480, businessHoursOnly: true },
  MEDIA: { priority: "MEDIA", responseMinutes: 240, resolutionMinutes: 1080, businessHoursOnly: true },
  BAJA: { priority: "BAJA", responseMinutes: 540, resolutionMinutes: 2700, businessHoursOnly: true },
};

function formatYMD(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function isBusinessDay(d: Date, schedule: BusinessHoursConfig): boolean {
  if (!schedule.days.includes(d.getDay())) return false;
  if (schedule.holidays?.includes(formatYMD(d))) return false;
  return true;
}

/**
 * Suma minutos a una fecha de inicio, respetando horario laboral si businessHoursOnly=true.
 */
export function computeDueDate(
  start: Date,
  minutes: number,
  businessHoursOnly: boolean,
  schedule: BusinessHoursConfig = DEFAULT_BUSINESS_HOURS
): Date {
  if (minutes <= 0) return new Date(start.getTime());
  if (!businessHoursOnly || schedule.days.length === 0 || schedule.endHour <= schedule.startHour) {
    return new Date(start.getTime() + minutes * 60_000);
  }

  let remaining = minutes;
  const cursor = new Date(start.getTime());
  let safetyDays = 0;

  while (remaining > 0 && safetyDays < 365) {
    if (!isBusinessDay(cursor, schedule)) {
      cursor.setDate(cursor.getDate() + 1);
      cursor.setHours(schedule.startHour, 0, 0, 0);
      safetyDays++;
      continue;
    }

    const dayStart = new Date(cursor);
    dayStart.setHours(schedule.startHour, 0, 0, 0);
    const dayEnd = new Date(cursor);
    dayEnd.setHours(schedule.endHour, 0, 0, 0);

    if (cursor < dayStart) {
      cursor.setTime(dayStart.getTime());
    }

    if (cursor >= dayEnd) {
      cursor.setDate(cursor.getDate() + 1);
      cursor.setHours(schedule.startHour, 0, 0, 0);
      safetyDays++;
      continue;
    }

    const availMin = Math.floor((dayEnd.getTime() - cursor.getTime()) / 60_000);
    if (remaining <= availMin) {
      cursor.setTime(cursor.getTime() + remaining * 60_000);
      remaining = 0;
    } else {
      remaining -= availMin;
      cursor.setDate(cursor.getDate() + 1);
      cursor.setHours(schedule.startHour, 0, 0, 0);
      safetyDays++;
    }
  }

  return cursor;
}

export type SlaState = "CUMPLIDO" | "OK" | "EN_RIESGO" | "VENCIDO" | "SIN_SLA";

export interface SlaEvaluation {
  state: SlaState;
  label: string;
  percentUsed: number;
  remainingMinutes: number;
  overdueMinutes: number;
}

export function evaluateTicketSla(
  ticket: {
    status: TicketStatus | string;
    createdAt: Date | string;
    resolvedAt?: Date | string | null;
    resolutionDueAt?: Date | string | null;
    slaResolutionBreached?: boolean;
  },
  now: Date = new Date()
): SlaEvaluation {
  if (!ticket.resolutionDueAt) {
    return { state: "SIN_SLA", label: "Sin SLA", percentUsed: 0, remainingMinutes: 0, overdueMinutes: 0 };
  }

  const created = new Date(ticket.createdAt);
  const due = new Date(ticket.resolutionDueAt);
  const totalMs = Math.max(due.getTime() - created.getTime(), 60_000);

  const isClosed = ticket.status === "RESUELTO" || ticket.status === "CERRADO";
  if (isClosed) {
    const resolved = ticket.resolvedAt ? new Date(ticket.resolvedAt) : now;
    const breached = ticket.slaResolutionBreached || resolved.getTime() > due.getTime();
    if (breached) {
      const overdue = Math.max(1, Math.round((resolved.getTime() - due.getTime()) / 60_000));
      return {
        state: "VENCIDO",
        label: `Resuelto fuera de plazo (+${formatDurationES(overdue)})`,
        percentUsed: 100,
        remainingMinutes: 0,
        overdueMinutes: overdue,
      };
    }
    return {
      state: "CUMPLIDO",
      label: "SLA Cumplido",
      percentUsed: Math.min(100, Math.round(((resolved.getTime() - created.getTime()) / totalMs) * 100)),
      remainingMinutes: 0,
      overdueMinutes: 0,
    };
  }

  const elapsedMs = now.getTime() - created.getTime();
  const remainingMs = due.getTime() - now.getTime();
  const percentUsed = Math.max(0, Math.round((elapsedMs / totalMs) * 100));

  if (remainingMs <= 0) {
    const overdue = Math.max(1, Math.round(Math.abs(remainingMs) / 60_000));
    return {
      state: "VENCIDO",
      label: `Vencido hace ${formatDurationES(overdue)}`,
      percentUsed: 100,
      remainingMinutes: 0,
      overdueMinutes: overdue,
    };
  }

  const remainingMin = Math.ceil(remainingMs / 60_000);
  if (percentUsed >= 75) {
    return {
      state: "EN_RIESGO",
      label: `Vence en ${formatDurationES(remainingMin)}`,
      percentUsed,
      remainingMinutes: remainingMin,
      overdueMinutes: 0,
    };
  }

  return {
    state: "OK",
    label: `Quedan ${formatDurationES(remainingMin)}`,
    percentUsed,
    remainingMinutes: remainingMin,
    overdueMinutes: 0,
  };
}

export function formatDurationES(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m} min`;
  const hours = Math.floor(m / 60);
  const remMin = m % 60;
  if (hours < 24) {
    return remMin > 0 ? `${hours} h ${remMin} m` : `${hours} h`;
  }
  const days = Math.floor(hours / 24);
  const remH = hours % 24;
  return remH > 0 ? `${days} d ${remH} h` : `${days} d`;
}

export async function getSlaPolicy(priority: TicketPriority): Promise<SlaPolicyData> {
  const row = await prisma.slaPolicy.findUnique({ where: { priority } });
  return row ?? FALLBACK_SLA_POLICIES[priority];
}

export async function computeTicketDeadlines(priority: TicketPriority, start: Date = new Date()) {
  const [policy, schedule] = await Promise.all([
    getSlaPolicy(priority),
    getSettingJson<BusinessHoursConfig>("business.hours", DEFAULT_BUSINESS_HOURS),
  ]);

  return {
    responseDueAt: computeDueDate(start, policy.responseMinutes, policy.businessHoursOnly, schedule),
    resolutionDueAt: computeDueDate(start, policy.resolutionMinutes, policy.businessHoursOnly, schedule),
  };
}
