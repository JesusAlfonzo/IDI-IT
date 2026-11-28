import test from "node:test";
import assert from "node:assert/strict";
import {
  computeContractNoticeDeadline,
  shouldTriggerThresholdAlert,
  generateIcsCalendar,
} from "@server/jobs/renewals";

test("computeContractNoticeDeadline resta exactamente los días de preaviso", () => {
  const end = new Date("2026-12-31T00:00:00Z");
  const notice = computeContractNoticeDeadline(end, 30);
  assert.equal(notice.toISOString().slice(0, 10), "2026-12-01");
});

test("shouldTriggerThresholdAlert solo dispara en 60, 30, 7 y 0 días", () => {
  assert.equal(shouldTriggerThresholdAlert(60), 60);
  assert.equal(shouldTriggerThresholdAlert(30), 30);
  assert.equal(shouldTriggerThresholdAlert(7), 7);
  assert.equal(shouldTriggerThresholdAlert(0), 0);
  assert.equal(shouldTriggerThresholdAlert(45), null);
});

test("generateIcsCalendar produce formato VCALENDAR válido para Google Calendar", () => {
  const ics = generateIcsCalendar([
    {
      uid: "lic-1",
      kind: "LICENSE",
      title: "Licencia: ESET Endpoint",
      date: "2026-12-20T00:00:00.000Z",
      daysLeft: 23,
      cost: 450,
      currency: "USD",
      urlPath: "/licencias/1",
    },
  ]);
  assert.ok(ics.startsWith("BEGIN:VCALENDAR"));
  assert.ok(ics.includes("SUMMARY:Licencia: ESET Endpoint"));
  assert.ok(ics.includes("DTSTART;VALUE=DATE:20261220"));
  assert.ok(ics.endsWith("END:VCALENDAR"));
});
