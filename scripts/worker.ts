import fs from "node:fs";
import path from "node:path";

// Cargar .env si el runtime no lo precargó
const envFile = path.join(process.cwd(), ".env");
if (fs.existsSync(envFile)) {
  if (typeof process.loadEnvFile === "function") {
    process.loadEnvFile(envFile);
  } else {
    for (const line of fs.readFileSync(envFile, "utf8").split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
      if (process.env[key] === undefined) {
        process.env[key] = val;
      }
    }
  }
}

async function main() {
  const { getServerEnv } = await import("../src/server/config/env");
  const { prisma } = await import("../src/server/db/prisma");
  const { redis } = await import("../src/server/db/redis");
  const { startScheduler } = await import("@server/jobs/scheduler");

  const env = getServerEnv();
  console.log(`[Worker] Entorno validado (${env.NODE_ENV}). Conectando servicios...`);

  await prisma.$queryRaw`SELECT 1`;
  startScheduler();
  console.log("[Worker] Proceso dedicado de monitoreo, SLA y respaldos en ejecución.");

  const shutdown = async (signal: string) => {
    console.log(`\n[Worker] Señal ${signal} recibida. Cerrando conexiones...`);
    await Promise.allSettled([prisma.$disconnect(), redis.quit()]);
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

main().catch((err) => {
  console.error("[Worker] Error fatal al iniciar:", err);
  process.exit(1);
});
