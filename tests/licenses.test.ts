import test from "node:test";
import assert from "node:assert/strict";
import { evaluateLicenseSeats, advanceRenewalDate } from "@server/services/licenses";

test("evaluateLicenseSeats calcula puestos disponibles y detecta exceso", () => {
  const normal = evaluateLicenseSeats(25, 22);
  assert.equal(normal.seatsAvailable, 3);
  assert.equal(normal.overused, false);

  const over = evaluateLicenseSeats(10, 12);
  assert.equal(over.seatsAvailable, 0);
  assert.equal(over.overused, true);
});

test("advanceRenewalDate suma 1 mes, 3 meses o 1 año según el ciclo", () => {
  const now = new Date("2026-11-27T12:00:00Z");
  const futureExpiry = new Date("2026-12-15T12:00:00Z");

  const nextMonth = advanceRenewalDate(futureExpiry, "MENSUAL", now);
  assert.equal(nextMonth.getUTCFullYear(), 2027);
  assert.equal(nextMonth.getUTCMonth(), 0); // Enero

  const nextQuarter = advanceRenewalDate(futureExpiry, "TRIMESTRAL", now);
  assert.equal(nextQuarter.getUTCFullYear(), 2027);
  assert.equal(nextQuarter.getUTCMonth(), 2); // Marzo

  const nextYear = advanceRenewalDate(futureExpiry, "ANUAL", now);
  assert.equal(nextYear.getUTCFullYear(), 2027);
  assert.equal(nextYear.getUTCMonth(), 11); // Diciembre
});
