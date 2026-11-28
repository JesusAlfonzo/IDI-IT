import test from "node:test";
import assert from "node:assert/strict";
import { isInQuietHours, formatTelegramMessage } from "@server/jobs/notify";

test("isInQuietHours respeta rangos nocturnos que cruzan medianoche", () => {
  const quiet = { enabled: true, startHour: 22, endHour: 7 };
  assert.equal(isInQuietHours(new Date(2026, 10, 27, 23, 30), quiet), true);
  assert.equal(isInQuietHours(new Date(2026, 10, 27, 3, 15), quiet), true);
  assert.equal(isInQuietHours(new Date(2026, 10, 27, 10, 0), quiet), false);
  assert.equal(isInQuietHours(new Date(2026, 10, 27, 23, 30), { ...quiet, enabled: false }), false);
});

test("formatTelegramMessage escapa HTML e incluye enlace directo", () => {
  const msg = formatTelegramMessage({
    title: "Ticket <TKT-0001>",
    body: "Error en impresora & red",
    urlPath: "/tickets/1",
  });
  assert.ok(msg.includes("&lt;TKT-0001&gt;"));
  assert.ok(msg.includes("&amp; red"));
  assert.ok(msg.includes("/tickets/1"));
});
