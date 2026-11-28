import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  parseOptionalPagination,
  buildPaginationMeta,
} from "../src/shared/schemas/pagination";
import {
  createAssetSchema,
  updateAssetSchema,
} from "../src/shared/schemas/assets";
import {
  createVaultItemSchema,
  vaultFolderSchema,
} from "../src/shared/schemas/vault";
import { createTicketSchema } from "../src/shared/schemas/tickets";
import {
  createStockItemSchema,
  stockMovementSchema,
} from "../src/shared/schemas/stock";

test("parseOptionalPagination es opt-in para no romper selectores ni exportaciones Excel", () => {
  const unpaged = parseOptionalPagination(new URLSearchParams("category=RED"));
  assert.equal(unpaged.enabled, false);
  assert.equal(unpaged.page, 1);
  assert.equal(unpaged.pageSize, 25);

  const paged = parseOptionalPagination(
    new URLSearchParams("page=3&pageSize=50&status=OPERATIVO")
  );
  assert.equal(paged.enabled, true);
  assert.equal(paged.page, 3);
  assert.equal(paged.pageSize, 50);
  assert.equal(paged.skip, 100);

  const clamped = parseOptionalPagination(
    new URLSearchParams("page=-4&pageSize=9999")
  );
  assert.equal(clamped.page, 1);
  assert.equal(clamped.pageSize, 100);

  assert.deepEqual(buildPaginationMeta(60, 2, 25), {
    page: 2,
    pageSize: 25,
    total: 60,
    totalPages: 3,
  });
  assert.equal(buildPaginationMeta(0, 1, 25).totalPages, 1);
});

test("Esquemas Zod compartidos en src/shared/schemas validan activos, bóveda, tickets y stock", () => {
  const validAsset = createAssetSchema.safeParse({
    name: "Switch Core Piso 2",
    category: "RED",
    subcategory: "Switch Administrable",
    purchaseDate: "2026-05-10",
  });
  assert.equal(validAsset.success, true);
  if (validAsset.success) {
    assert.equal(validAsset.data.status, "OPERATIVO");
    assert.equal(validAsset.data.currency, "USD");
  }

  const badAssetDate = createAssetSchema.safeParse({
    name: "Laptop Finanzas",
    category: "COMPUTADORA",
    subcategory: "Laptop",
    purchaseDate: "fecha-no-valida",
  });
  assert.equal(badAssetDate.success, false);

  const badPort = updateAssetSchema.safeParse({ monitorPort: 99999 });
  assert.equal(badPort.success, false);

  assert.equal(
    createVaultItemSchema.safeParse({
      title: "Firewall Principal",
      secret: "S3cr3t!2026",
    }).success,
    true
  );
  assert.equal(vaultFolderSchema.safeParse({ name: "A" }).success, false);

  const validTicket = createTicketSchema.safeParse({
    reporterName: "Ana Gómez",
    title: "Sin acceso a impresora",
    description: "No imprime desde contabilidad",
  });
  assert.equal(validTicket.success, true);
  if (validTicket.success) {
    assert.equal(validTicket.data.priority, "MEDIA");
  }

  assert.equal(
    createStockItemSchema.safeParse({
      name: "Tóner HP 85A",
      category: "TONER_TINTA",
    }).success,
    true
  );
  assert.equal(
    stockMovementSchema.safeParse({
      itemId: 1,
      type: "SALIDA",
      quantity: 2,
      locationId: 1,
    }).success,
    true
  );
});

test("Migración base versionada 0001_init de Prisma y script db-deploy existen y cubren el esquema", () => {
  const root = process.cwd();
  const lockPath = path.join(root, "prisma/migrations/migration_lock.toml");
  const sqlPath = path.join(root, "prisma/migrations/0001_init/migration.sql");
  const deployScript = path.join(root, "scripts/db-deploy.mjs");

  assert.ok(fs.existsSync(lockPath), "Falta migration_lock.toml");
  assert.ok(fs.existsSync(sqlPath), "Falta 0001_init/migration.sql");
  assert.ok(fs.existsSync(deployScript), "Falta scripts/db-deploy.mjs");

  const lockContent = fs.readFileSync(lockPath, "utf8");
  assert.match(lockContent, /provider\s*=\s*"postgresql"/);

  const sql = fs.readFileSync(sqlPath, "utf8");
  for (const table of [
    "users",
    "assets",
    "tickets",
    "vault_items",
    "subnets",
    "stock_items",
    "contracts",
    "licenses",
  ]) {
    assert.ok(
      sql.includes(`CREATE TABLE "${table}"`),
      `Tabla ${table} ausente en 0001_init/migration.sql`
    );
  }
});

test("Las 7 megapáginas fueron descompuestas en src/features/* quedando por debajo de 260 líneas", () => {
  const root = process.cwd();
  const refactoredPages = [
    "src/app/(dashboard)/equipos/page.tsx",
    "src/app/(dashboard)/equipos/[id]/page.tsx",
    "src/app/(dashboard)/configuracion/page.tsx",
    "src/app/(dashboard)/boveda/page.tsx",
    "src/app/(dashboard)/red/page.tsx",
    "src/app/(dashboard)/monitoreo/page.tsx",
    "src/app/(dashboard)/stock/page.tsx",
  ];

  for (const rel of refactoredPages) {
    const lines = fs.readFileSync(path.join(root, rel), "utf8").split("\n").length;
    assert.ok(
      lines <= 260,
      `La página ${rel} tiene ${lines} líneas (máximo esperado: 260)`
    );
  }

  for (const domain of ["assets", "settings", "vault", "network", "stock"]) {
    const compDir = path.join(root, "src/features", domain, "components");
    assert.ok(
      fs.existsSync(compDir) && fs.readdirSync(compDir).length > 0,
      `Faltan componentes extraídos en src/features/${domain}/components`
    );
  }
});
