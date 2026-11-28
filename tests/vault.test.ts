import test from "node:test";
import assert from "node:assert/strict";
import { canAccessVaultItem } from "@server/security/vault";
import {
  generatePassword,
  evaluatePasswordStrength,
  formatWifiQrPayload,
} from "../src/lib/password-generator";

test("canAccessVaultItem aplica RBAC estricto entre ADMIN, TECH y VIEWER", () => {
  assert.equal(canAccessVaultItem("ADMIN", "SOLO_ADMIN"), true);
  assert.equal(canAccessVaultItem("ADMIN", "COMPARTIDA"), true);
  assert.equal(canAccessVaultItem("TECH", "COMPARTIDA"), true);
  assert.equal(canAccessVaultItem("TECH", "SOLO_ADMIN"), false);
  assert.equal(canAccessVaultItem("VIEWER", "COMPARTIDA"), false);
  assert.equal(canAccessVaultItem("VIEWER", "SOLO_ADMIN"), false);
});

test("generatePassword respeta longitud y no repite valores en 1000 muestras", () => {
  const seen = new Set<string>();
  for (let i = 0; i < 1000; i++) {
    const pw = generatePassword({ length: 18, symbols: true });
    assert.equal(pw.length, 18);
    seen.add(pw);
  }
  assert.equal(seen.size, 1000);
  assert.ok(evaluatePasswordStrength([...seen][0]).score >= 3);
});

test("formatWifiQrPayload escapa caracteres especiales correctamente", () => {
  const qr = formatWifiQrPayload("Oficina;TI", "Clave:123\\!", "WPA");
  assert.equal(qr, "WIFI:T:WPA;S:Oficina\\;TI;P:Clave\\:123\\\\!;;");
});
