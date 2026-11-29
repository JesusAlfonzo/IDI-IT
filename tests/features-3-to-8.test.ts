import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  PREVENTIVE_TEMPLATES,
  computeNextMaintenanceDate,
  evaluateAssetLifecycle,
} from "@server/services/lifecycle";
import { validateBulkImportRows } from "@server/services/bulk-import";
import { parseCidr } from "@server/services/ipam";
import {
  lookupMacVendor,
  classifyDeviceFingerprint,
} from "@server/services/oui-fingerprint";
import {
  doesSoftwareMatchLicense,
  isCustodyUserMismatch,
} from "@server/services/license-reconcile";
import { buildLinuxAgentShellScript } from "@server/services/agent-template";
import { isValidBackupFileName, resolveSafeBackupPath } from "@server/jobs/backup";

test("Feature 3 y 8: Preventivos recurrentes y semáforo Reparar vs Reemplazar / depreciación", () => {
  assert.ok(PREVENTIVE_TEMPLATES.LAPTOP_PC.recurrenceDays === 180);
  assert.ok(PREVENTIVE_TEMPLATES.SERVIDOR.checklist.length >= 4);

  const base = new Date("2026-01-15T00:00:00.000Z");
  const next90 = computeNextMaintenanceDate(base, 90);
  assert.equal(next90.toISOString().slice(0, 10), "2026-04-15");

  const now = new Date("2026-11-29T00:00:00.000Z");

  // Laptop nueva con gasto mínimo -> OK
  const healthy = evaluateAssetLifecycle({
    category: "COMPUTADORA",
    purchaseDate: new Date("2025-11-29T00:00:00.000Z"),
    purchaseCostUsd: 1000,
    cumulativeRepairUsd: 50,
    now,
  });
  assert.equal(healthy.recommendation, "OK");
  assert.ok(healthy.bookValueUsd > 700 && healthy.bookValueUsd < 800);

  // Equipo cuyo gasto acumulado en reparaciones >= 50% del valor de compra -> REEMPLAZAR
  const highRepair = evaluateAssetLifecycle({
    category: "COMPUTADORA",
    purchaseDate: new Date("2024-11-29T00:00:00.000Z"),
    purchaseCostUsd: 800,
    cumulativeRepairUsd: 440,
    now,
  });
  assert.equal(highRepair.recommendation, "REEMPLAZAR");
  assert.ok(highRepair.spendRatioPct >= 50);

  // Servidor con 6.5 años (> vida útil 5 + 1) -> REEMPLAZAR y valor en libros 0
  const eolServer = evaluateAssetLifecycle({
    category: "SERVIDOR",
    purchaseDate: new Date("2020-01-01T00:00:00.000Z"),
    purchaseCostUsd: 3500,
    cumulativeRepairUsd: 0,
    now,
  });
  assert.equal(eolServer.eolReached, true);
  assert.equal(eolServer.bookValueUsd, 0);
  assert.equal(eolServer.recommendation, "REEMPLAZAR");
});

test("Feature 4: Importador masivo valida encabezados en español/inglés y reporta errores por fila", () => {
  const assetsRes = validateBulkImportRows("assets", [
    {
      Nombre: "Laptop Finanzas 01",
      Categoría: "Laptop",
      Marca: "Lenovo",
      Modelo: "ThinkPad T14",
      Costo: "1150",
      Moneda: "USD",
      Departamento: "Finanzas",
    },
    {
      Nombre: "",
      Marca: "Sin nombre debe fallar",
    },
  ]);

  assert.equal(assetsRes.validRows.length, 1);
  assert.equal(assetsRes.validRows[0].category, "COMPUTADORA");
  assert.equal(assetsRes.validRows[0].purchaseCost, 1150);
  assert.equal(assetsRes.errors.length, 1);
  assert.equal(assetsRes.errors[0].row, 3); // Fila Excel (encabezado = 1)

  const empRes = validateBulkImportRows("employees", [
    {
      "Nombre Completo": "María Gómez",
      Cargo: "Analista Contable",
      Correo: "mgomez@empresa.local",
      Departamento: "Contabilidad",
    },
  ]);
  assert.equal(empRes.errors.length, 0);
  assert.equal(empRes.validRows.length, 1);
  assert.equal(empRes.validRows[0].fullName, "María Gómez");
});

test("Feature 5: IPAM Multi-CIDR (/16 a /30) y Fingerprinting OUI + Puertos", () => {
  const c23 = parseCidr("10.20.1.45/23");
  assert.ok(c23);
  assert.equal(c23.normalizedCidr, "10.20.0.0/23");
  assert.equal(c23.totalUsableHosts, 510);
  assert.equal(c23.blockCount, 2);

  const c26 = parseCidr("192.168.50.70/26");
  assert.ok(c26);
  assert.equal(c26.normalizedCidr, "192.168.50.64/26");
  assert.equal(c26.totalUsableHosts, 62);
  assert.equal(c26.blockCount, 1);

  assert.equal(parseCidr("10.0.0.0/8"), null); // Fuera de rango /16../30

  assert.match(lookupMacVendor("00:50:56:AA:BB:CC") || "", /VMware/i);
  assert.match(lookupMacVendor("52:54:00:12:34:56") || "", /QEMU|KVM|Proxmox/i);

  const printerFp = classifyDeviceFingerprint({
    openPorts: [80, 9100],
    vendor: "HP Inc.",
    hostname: "prn-recepcion",
  });
  assert.equal(printerFp.deviceType, "IMPRESORA");
  assert.equal(printerFp.suggestedCategory, "PERIFERICO");

  const camFp = classifyDeviceFingerprint({
    openPorts: [80, 554],
    vendor: "Hikvision",
    hostname: null,
  });
  assert.equal(camFp.deviceType, "CAMARA_NVR");
});

test("Feature 6: Conciliación Software <-> Licencias, auditoría de custodia e instalador Linux systemd", () => {
  assert.equal(
    doesSoftwareMatchLicense("Microsoft 365 Apps para empresas - es-es", {
      name: "Suscripción Corporativa M365",
      matchPattern: "Microsoft 365|Office Profesional",
    }),
    true
  );
  assert.equal(
    doesSoftwareMatchLicense("7-Zip 24.08 (x64)", {
      name: "Adobe Acrobat Pro",
      matchPattern: null,
    }),
    false
  );

  // Mismo custodio -> false (no hay discrepancia)
  assert.equal(
    isCustodyUserMismatch("CORP\\jperez", {
      fullName: "Juan Pérez",
      email: "jperez@idi-it.local",
    }),
    false
  );
  // Cuenta de otro usuario distinto -> true (discrepancia de custodia)
  assert.equal(
    isCustodyUserMismatch("CORP\\mrodriguez", {
      fullName: "Juan Pérez",
      email: "jperez@idi-it.local",
    }),
    true
  );

  const linuxScript = buildLinuxAgentShellScript(
    "http://192.168.0.129:3000",
    "tok_linux_seguro_123"
  );
  assert.ok(linuxScript.includes("idi-it-agent.timer"));
  assert.ok(linuxScript.includes("chmod 0700") || linuxScript.includes("chmod 700"));
  assert.ok(linuxScript.includes("http://192.168.0.129:3000/api/agent/checkin"));
});

test("Feature 7: Validación estricta de nombres de respaldo y migración 0003 presente", () => {
  assert.equal(isValidBackupFileName("idi_it_2026-11-29_030001.sql.gz"), true);
  assert.equal(isValidBackupFileName("idi_it_2026-11-29.sql"), true);

  for (const invalid of [
    "../.env",
    "idi_it_2026-11-29.sql.gz.sha256",
    "rotacion-claves-2026.txt",
    "verification-log.json",
    "sub/idi_it_2026-11-29.sql.gz",
  ]) {
    assert.equal(isValidBackupFileName(invalid), false);
    assert.throws(() => resolveSafeBackupPath(invalid));
  }

  const mig0003 = path.join(
    process.cwd(),
    "prisma/migrations/0003_features_3_to_8/migration.sql"
  );
  assert.ok(fs.existsSync(mig0003), "Falta la migración 0003_features_3_to_8");
});
