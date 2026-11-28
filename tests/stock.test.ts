import test from "node:test";
import assert from "node:assert/strict";
import { computeNewLevels, totalQuantity } from "@server/services/stock";

test("computeNewLevels bloquea salidas que dejarían existencias negativas", () => {
  assert.throws(
    () =>
      computeNewLevels({
        type: "SALIDA",
        currentOriginQty: 2,
        quantity: 3,
      }),
    /Stock insuficiente/
  );
});

test("computeNewLevels maneja ENTRADA, SALIDA, TRANSFERENCIA y AJUSTE con precisión", () => {
  const ent = computeNewLevels({ type: "ENTRADA", currentOriginQty: 5, quantity: 4 });
  assert.equal(ent.newOriginQty, 9);
  assert.equal(ent.deltaSigned, 4);

  const sal = computeNewLevels({ type: "SALIDA", currentOriginQty: 9, quantity: 3 });
  assert.equal(sal.newOriginQty, 6);
  assert.equal(sal.deltaSigned, -3);

  const trf = computeNewLevels({
    type: "TRANSFERENCIA",
    currentOriginQty: 6,
    currentDestQty: 1,
    quantity: 2,
  });
  assert.equal(trf.newOriginQty, 4);
  assert.equal(trf.newDestQty, 3);
  assert.equal(trf.deltaSigned, 0);

  const adj = computeNewLevels({
    type: "AJUSTE",
    currentOriginQty: 4,
    quantity: 7,
  });
  assert.equal(adj.newOriginQty, 7);
  assert.equal(adj.deltaSigned, 3);
});

test("totalQuantity suma todos los almacenes", () => {
  assert.equal(totalQuantity([{ quantity: 3 }, { quantity: 5 }]), 8);
});
