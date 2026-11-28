import test from "node:test";
import assert from "node:assert/strict";
import { computeAuditDiff } from "@server/security/audit";

test("computeAuditDiff detecta solo campos modificados y oculta secretos", () => {
  const diff = computeAuditDiff(
    {
      name: "Laptop Contabilidad",
      status: "OPERATIVO",
      passwordHash: "hash_viejo",
      licenseKey: "KEY-1111",
    },
    {
      name: "Laptop Contabilidad",
      status: "EN_MANTENIMIENTO",
      passwordHash: "hash_nuevo",
      licenseKey: "KEY-2222",
    }
  );

  assert.ok(diff);
  assert.equal(diff.name, undefined);
  assert.deepEqual(diff.status, { antes: "OPERATIVO", despues: "EN_MANTENIMIENTO" });
  // Tanto antes como despues se enmascaran a "••••", por lo que nunca exponen el secreto
  assert.equal(diff.passwordHash, undefined);
  assert.equal(diff.licenseKey, undefined);
});

test("computeAuditDiff enmascara secretos cuando pasan de vacio a valor", () => {
  const diff = computeAuditDiff({ licenseKey: null }, { licenseKey: "SUPER-SECRET-KEY" });
  assert.ok(diff);
  assert.deepEqual(diff.licenseKey, { antes: null, despues: "••••" });
});
