import test from "node:test";
import assert from "node:assert/strict";
import { createWithSequentialCode } from "../src/server/db/sequences";

test("createWithSequentialCode serializa altas paralelas evitando colisiones de ticket_code", async () => {
  const usedCodes = new Set<string>(["TKT-0001"]);

  // Simula 8 equipos críticos cayendo exactamente en el mismo milisegundo
  const tasks = Array.from({ length: 8 }, (_, idx) =>
    createWithSequentialCode({
      lockName: "test:ticket:TKT",
      generateCode: async (offset) => {
        await new Promise((r) => setTimeout(r, 2));
        let seq = usedCodes.size + 1 + offset;
        while (usedCodes.has(`TKT-${String(seq).padStart(4, "0")}`)) {
          seq++;
        }
        return `TKT-${String(seq).padStart(4, "0")}`;
      },
      createRecord: async (code) => {
        await new Promise((r) => setTimeout(r, 2));
        if (usedCodes.has(code)) {
          throw Object.assign(new Error("Unique constraint failed"), {
            name: "PrismaClientKnownRequestError",
            code: "P2002",
          });
        }
        usedCodes.add(code);
        return { assetIndex: idx, ticketCode: code };
      },
    })
  );

  const created = await Promise.all(tasks);
  assert.equal(created.length, 8);
  const codes = created.map((c) => c.ticketCode).sort();
  assert.deepEqual(codes, [
    "TKT-0002",
    "TKT-0003",
    "TKT-0004",
    "TKT-0005",
    "TKT-0006",
    "TKT-0007",
    "TKT-0008",
    "TKT-0009",
  ]);
});

test("createWithSequentialCode reintenta automáticamente ante colisión P2002 de otro proceso", async () => {
  const dbCodes = new Set<string>(["TKT-0001", "TKT-0002"]); // TKT-0002 insertado por otro proceso justo antes
  let attempts = 0;

  const result = await createWithSequentialCode({
    lockName: "test:multiprocess:TKT",
    generateCode: async (offset) => {
      // El generador ingenuo devuelve TKT-0002 en el intento 0 porque leyó una vista previa desfasada
      const seq = 2 + offset;
      return `TKT-${String(seq).padStart(4, "0")}`;
    },
    createRecord: async (code) => {
      attempts++;
      if (dbCodes.has(code)) {
        throw Object.assign(new Error("Unique constraint failed on ticket_code"), {
          name: "PrismaClientKnownRequestError",
          code: "P2002",
        });
      }
      dbCodes.add(code);
      return code;
    },
  });

  assert.equal(result, "TKT-0003");
  assert.equal(attempts, 2);
});
