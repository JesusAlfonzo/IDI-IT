import test from "node:test";
import assert from "node:assert/strict";
import {
  isMeaningfulSerial,
  normalizeMac,
  hashAgentToken,
  verifyAgentTokenHash,
  detectAgentAnomalies,
} from "@server/services/agent";

test("isMeaningfulSerial descarta seriales basura de fábrica y acepta reales", () => {
  assert.equal(isMeaningfulSerial("To Be Filled By O.E.M."), false);
  assert.equal(isMeaningfulSerial("Default string"), false);
  assert.equal(isMeaningfulSerial("0"), false);
  assert.equal(isMeaningfulSerial("DL-5440-98231A"), true);
});

test("normalizeMac estandariza formatos Windows con guiones o dos puntos", () => {
  assert.equal(normalizeMac("a4-5e-60-c1-22-10"), "A4:5E:60:C1:22:10");
  assert.equal(normalizeMac("invalid"), null);
});

test("verifyAgentTokenHash valida tokens de forma segura con SHA-256", () => {
  const token = "ag_1234567890abcdef";
  const h = hashAgentToken(token);
  assert.equal(verifyAgentTokenHash(token, h), true);
  assert.equal(verifyAgentTokenHash("ag_otro_token", h), false);
});

test("detectAgentAnomalies detecta pérdida de RAM, disco <10%, SMART malo, AV apagado y >15d uptime", () => {
  const prev = {
    cpu: "Intel Core i5-12400",
    ramGb: 16,
    totalDiskGb: 512,
  };
  const anomalies = detectAgentAnomalies(prev, {
    hostname: "PC-CONTA-01",
    cpu: "Intel Core i5-12400",
    ramGb: 8,
    avActive: false,
    avName: "Windows Defender",
    uptimeDays: 19,
    disks: [
      { drive: "C:", totalGb: 512, freeGb: 30, freePct: 5.8, smartStatus: "Pred Fail" },
    ],
  });

  const types = anomalies.map((a) => a.type);
  assert.ok(types.includes("AGENT_HW_CHANGE"));
  assert.ok(types.includes("AGENT_DISK_ALERT"));
  assert.ok(types.includes("AGENT_AV_OFF"));
  assert.ok(types.includes("AGENT_UPTIME"));
});
