import test from "node:test";
import assert from "node:assert/strict";
import net from "net";
import { nextHostTransition, tcpCheck } from "@server/jobs/monitor";

test("nextHostTransition marca DOWN solo tras alcanzar el umbral de 3 fallos y recupera en 1 exito", () => {
  const f1 = nextHostTransition("UP", 0, false, 3);
  assert.equal(f1.newState, "UP");
  assert.equal(f1.transition, "NONE");

  const f2 = nextHostTransition(f1.newState, f1.newFails, false, 3);
  assert.equal(f2.newState, "UP");
  assert.equal(f2.transition, "NONE");

  const f3 = nextHostTransition(f2.newState, f2.newFails, false, 3);
  assert.equal(f3.newState, "DOWN");
  assert.equal(f3.transition, "WENT_DOWN");

  const rec = nextHostTransition(f3.newState, f3.newFails, true, 3);
  assert.equal(rec.newState, "UP");
  assert.equal(rec.newFails, 0);
  assert.equal(rec.transition, "RECOVERED");
});

test("tcpCheck detecta un puerto local abierto correctamente", async () => {
  const server = net.createServer();
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address() as net.AddressInfo;

  try {
    const res = await tcpCheck("127.0.0.1", addr.port, 1000);
    assert.equal(res.up, true);
    assert.ok(res.latencyMs !== null && res.latencyMs >= 1);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
