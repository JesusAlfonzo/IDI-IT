import "server-only";
import type { BillingCycle } from "@prisma/client";

export interface SeatSummary {
  seatsTotal: number;
  seatsUsed: number;
  seatsAvailable: number;
  overused: boolean;
}

export function evaluateLicenseSeats(
  seatsTotal: number,
  activeSeatsCount: number
): SeatSummary {
  const used = Math.max(0, activeSeatsCount);
  return {
    seatsTotal,
    seatsUsed: used,
    seatsAvailable: Math.max(0, seatsTotal - used),
    overused: used > seatsTotal,
  };
}

export function advanceRenewalDate(
  currentExpiry: Date | null | undefined,
  cycle: BillingCycle,
  now: Date = new Date()
): Date {
  const base =
    currentExpiry && currentExpiry.getTime() > now.getTime()
      ? new Date(currentExpiry.getTime())
      : new Date(now.getTime());

  if (cycle === "MENSUAL") {
    base.setMonth(base.getMonth() + 1);
  } else if (cycle === "TRIMESTRAL") {
    base.setMonth(base.getMonth() + 3);
  } else {
    // ANUAL o UNICO avanza 1 año por defecto al pulsar "Renové"
    base.setFullYear(base.getFullYear() + 1);
  }
  return base;
}
