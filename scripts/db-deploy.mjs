#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";

const envFile = path.join(process.cwd(), ".env");
if (fs.existsSync(envFile) && typeof process.loadEnvFile === "function") {
  process.loadEnvFile(envFile);
}

const BASELINE_MIGRATION = "0001_init";
const prismaCliPath = path.join(process.cwd(), "node_modules", "prisma", "build", "index.js");

function runPrisma(args) {
  if (fs.existsSync(prismaCliPath)) {
    execFileSync(process.execPath, [prismaCliPath, ...args], { stdio: "inherit" });
    return;
  }
  execFileSync("npx", ["prisma", ...args], {
    stdio: "inherit",
    shell: process.platform === "win32",
  });
}

async function inspectDatabaseState() {
  const prisma = new PrismaClient();
  try {
    const rows = await prisma.$queryRawUnsafe(`
      SELECT
        to_regclass('public.users')::text AS users_table,
        to_regclass('public._prisma_migrations')::text AS migrations_table
    `);
    const state = Array.isArray(rows) && rows[0] ? rows[0] : {};
    const hasUsers = Boolean(state.users_table);
    const hasMigrationsTable = Boolean(state.migrations_table);

    let hasBaselineRecorded = false;
    if (hasMigrationsTable) {
      const migs = await prisma.$queryRawUnsafe(
        `SELECT migration_name FROM "public"."_prisma_migrations" WHERE migration_name = $1 LIMIT 1`,
        BASELINE_MIGRATION
      );
      hasBaselineRecorded = Array.isArray(migs) && migs.length > 0;
    }

    return { hasUsers, hasMigrationsTable, hasBaselineRecorded };
  } finally {
    await prisma.$disconnect();
  }
}

async function main() {
  const { hasUsers, hasBaselineRecorded } = await inspectDatabaseState();

  if (hasUsers && !hasBaselineRecorded) {
    console.log(
      `[db:deploy] Base de datos previa detectada (creada con db push). Registrando baseline '${BASELINE_MIGRATION}' sin alterar datos...`
    );
    runPrisma(["migrate", "resolve", "--applied", BASELINE_MIGRATION]);
  }

  console.log("[db:deploy] Aplicando migraciones versionadas de Prisma...");
  runPrisma(["migrate", "deploy"]);
  console.log("[db:deploy] Esquema PostgreSQL sincronizado correctamente.");
}

main().catch((err) => {
  console.error(
    "[db:deploy] Error sincronizando migraciones:",
    err instanceof Error ? err.message : err
  );
  process.exit(1);
});
