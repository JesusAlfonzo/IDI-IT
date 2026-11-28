import test from "node:test";
import assert from "node:assert/strict";
import { computeDueDate, evaluateTicketSla } from "@server/services/sla";
import { DEFAULT_BUSINESS_HOURS } from "@server/config/settings";

test("Ticket MEDIA creado viernes 16:00 salta fin de semana en horario laboral L-V 8-17", () => {
  // Viernes 2026-11-27 16:00 hora local
  const friday16 = new Date(2026, 10, 27, 16, 0, 0);
  // 240 min (4 horas laborales): 1h el viernes (16-17) + 3h el lunes (8-11) => Lunes 30 nov 11:00
  const due = computeDueDate(friday16, 240, true, DEFAULT_BUSINESS_HOURS);
  assert.equal(due.getDay(), 1); // Lunes
  assert.equal(due.getDate(), 30);
  assert.equal(due.getHours(), 11);
  assert.equal(due.getMinutes(), 0);
});

test("Ticket CRITICA cuenta 24/7 sin saltar horario nocturno", () => {
  const friday23 = new Date(2026, 10, 27, 23, 0, 0);
  const due = computeDueDate(friday23, 240, false, DEFAULT_BUSINESS_HOURS);
  assert.equal(due.getDate(), 28);
  assert.equal(due.getHours(), 3);
});

test("evaluateTicketSla detecta OK, EN_RIESGO, VENCIDO y CUMPLIDO", () => {
  const created = new Date("2026-11-27T08:00:00Z");
  const due = new Date("2026-11-27T12:00:00Z"); // 4 horas

  const ok = evaluateTicketSla(
    { status: "ABIERTO", createdAt: created, resolutionDueAt: due },
    new Date("2026-11-27T09:00:00Z")
  );
  assert.equal(ok.state, "OK");

  const risk = evaluateTicketSla(
    { status: "EN_PROGRESO", createdAt: created, resolutionDueAt: due },
    new Date("2026-11-27T11:15:00Z")
  );
  assert.equal(risk.state, "EN_RIESGO");

  const overdue = evaluateTicketSla(
    { status: "ABIERTO", createdAt: created, resolutionDueAt: due },
    new Date("2026-11-27T13:00:00Z")
  );
  assert.equal(overdue.state, "VENCIDO");

  const met = evaluateTicketSla(
    {
      status: "RESUELTO",
      createdAt: created,
      resolutionDueAt: due,
      resolvedAt: new Date("2026-11-27T10:30:00Z"),
    },
    new Date("2026-11-27T14:00:00Z")
  );
  assert.equal(met.state, "CUMPLIDO");
});
