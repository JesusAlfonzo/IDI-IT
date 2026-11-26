import test from "node:test";
import assert from "node:assert/strict";
import {
  ASSET_CATEGORIES,
  CATEGORY_SPEC_FIELDS,
  getCategoryLabel,
  getStatusMeta,
  formatDateES,
} from "../src/lib/constants";

test("ASSET_CATEGORIES covers all core IT categories", () => {
  const values = ASSET_CATEGORIES.map((c) => c.value);
  assert.deepEqual(values, [
    "COMPUTADORA",
    "SERVIDOR",
    "RED",
    "PERIFERICO",
    "TELEFONIA_IP",
    "OTRO",
  ]);
});

test("Every asset category has tailored spec fields with beginner help text", () => {
  for (const cat of ASSET_CATEGORIES) {
    const fields = CATEGORY_SPEC_FIELDS[cat.value];
    assert.ok(Array.isArray(fields) && fields.length > 0, `Missing spec fields for ${cat.value}`);
    for (const f of fields) {
      assert.ok(f.key && f.label && f.help, `Incomplete spec field in ${cat.value}`);
    }
  }
});

test("Helper formatting functions return clean Spanish labels", () => {
  assert.equal(getCategoryLabel("TELEFONIA_IP"), "Telefonía IP");
  assert.equal(getStatusMeta("OPERATIVO").label, "Operativo");
  assert.equal(formatDateES(null), "—");
  assert.notEqual(formatDateES("2026-11-26"), "—");
});
