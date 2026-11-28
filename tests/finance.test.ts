import test from "node:test";
import assert from "node:assert/strict";
import {
  annualizeAmount,
  emptyCurrencyTotals,
  addCost,
} from "@server/services/finance";

test("annualizeAmount anualiza ciclos y filtra pagos únicos por año", () => {
  assert.equal(annualizeAmount(100, "MENSUAL"), 1200);
  assert.equal(annualizeAmount(250, "TRIMESTRAL"), 1000);
  assert.equal(annualizeAmount(900, "ANUAL"), 900);
  assert.equal(annualizeAmount(500, "UNICO", new Date("2026-05-10"), 2026), 500);
  assert.equal(annualizeAmount(500, "UNICO", new Date("2025-05-10"), 2026), 0);
});

test("addCost acumula USD y Bs por separado y calcula equivalente combinado con tasa", () => {
  const withRate = emptyCurrencyTotals(true);
  const cfg = { localCurrency: "Bs", exchangeRate: 50 };
  addCost(withRate, 100, "USD", cfg);
  addCost(withRate, 2500, "Bs", cfg);
  assert.equal(withRate.USD, 100);
  assert.equal(withRate.local, 2500);
  assert.equal(withRate.combinedUsd, 150);

  const noRate = emptyCurrencyTotals(false);
  addCost(noRate, 100, "USD", { localCurrency: "Bs", exchangeRate: 0 });
  addCost(noRate, 2500, "Bs", { localCurrency: "Bs", exchangeRate: 0 });
  assert.equal(noRate.combinedUsd, null);
});
