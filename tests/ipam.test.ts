import test from "node:test";
import assert from "node:assert/strict";
import { parseCidr24, classifySubnetCells } from "@server/services/ipam";

test("parseCidr24 valida prefijos /24 correctamente", () => {
  assert.deepEqual(parseCidr24("192.168.1.0/24"), {
    prefix: "192.168.1",
    baseIp: "192.168.1.0",
  });
  assert.equal(parseCidr24("192.168.1.0/16"), null);
  assert.equal(parseCidr24("999.1.1.0/24"), null);
});

test("classifySubnetCells genera 254 celdas y detecta CONFLICT, ROGUE, GATEWAY y DHCP", () => {
  const res = classifySubnetCells({
    prefix: "192.168.1",
    gateway: "192.168.1.1",
    dhcpStart: "192.168.1.100",
    dhcpEnd: "192.168.1.110",
    assets: [
      { id: 1, assetCode: "IT-PC-001", name: "PC 1", category: "COMPUTADORA", hostState: "UP", ip: "192.168.1.10" },
      { id: 2, assetCode: "IT-PC-002", name: "PC 2", category: "COMPUTADORA", hostState: "UP", ip: "192.168.1.10" },
      { id: 3, assetCode: "IT-SRV-001", name: "SRV", category: "SERVIDOR", hostState: "UP", ip: "192.168.1.20" },
    ],
    reservations: [{ id: 1, ipAddress: "192.168.1.50", label: "Impresora Fiscal", macAddress: null }],
    discovered: [
      {
        ipAddress: "192.168.1.77",
        macAddress: "AA:BB:CC:DD:EE:FF",
        hostname: "desconocido",
        latencyMs: 3,
        alive: true,
        lastSeenAt: new Date(),
      },
    ],
  });

  assert.equal(res.cells.length, 254);
  assert.equal(res.summary.conflictCount, 1);
  assert.equal(res.summary.rogueCount, 1);

  const byOctet = new Map(res.cells.map((c) => [c.octet, c.state]));
  assert.equal(byOctet.get(1), "GATEWAY");
  assert.equal(byOctet.get(10), "CONFLICT");
  assert.equal(byOctet.get(20), "ASSIGNED");
  assert.equal(byOctet.get(50), "RESERVED");
  assert.equal(byOctet.get(77), "ROGUE");
  assert.equal(byOctet.get(105), "DHCP_POOL");
  assert.equal(byOctet.get(200), "FREE");
});
