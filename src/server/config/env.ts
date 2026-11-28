import "server-only";
import { z } from "zod";

export const DEFAULT_DEV_JWT_SECRET =
  "idi-it-super-secret-jwt-key-change-in-production-2026";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z
    .string()
    .trim()
    .min(1, "DATABASE_URL es obligatoria")
    .refine(
      (v) => v.startsWith("postgresql://") || v.startsWith("postgres://"),
      "DATABASE_URL debe iniciar con postgresql:// o postgres://"
    ),
  REDIS_URL: z.string().trim().default("redis://localhost:6379"),
  JWT_SECRET: z.string().trim().default(DEFAULT_DEV_JWT_SECRET),
  APP_ENCRYPTION_KEY: z.string().trim().optional().default(""),
  APP_PUBLIC_URL: z.string().trim().default("http://localhost:3000"),
  DISABLE_SCHEDULER: z.string().trim().optional().default("0"),
  ALLOW_DEFAULT_JWT: z.string().trim().optional().default("0"),
  POSTGRES_CONTAINER: z.string().trim().optional().default("idi_it_postgres"),
  USE_NATIVE_PG_DUMP: z.string().trim().optional().default("0"),
});

export type ServerEnv = z.infer<typeof envSchema>;

let cachedEnv: ServerEnv | null = null;

export function parseServerEnv(raw: NodeJS.ProcessEnv = process.env): ServerEnv {
  const withFallbacks = {
    ...raw,
    DATABASE_URL:
      raw.DATABASE_URL ||
      (raw.NODE_ENV !== "production"
        ? "postgresql://idi_admin:idi_secret_2026@localhost:5433/idi_it?schema=public"
        : ""),
  };

  const parsed = envSchema.safeParse(withFallbacks);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw new Error(`[Config] Variables de entorno inválidas -> ${details}`);
  }

  const env = parsed.data;
  if (
    env.NODE_ENV === "production" &&
    env.JWT_SECRET === DEFAULT_DEV_JWT_SECRET &&
    env.ALLOW_DEFAULT_JWT !== "1"
  ) {
    throw new Error(
      "[Config] JWT_SECRET inseguro en producción. Ejecuta 'npm run env:init' o define una clave aleatoria en .env."
    );
  }

  return env;
}

export function getServerEnv(): ServerEnv {
  if (!cachedEnv) {
    cachedEnv = parseServerEnv(process.env);
  }
  return cachedEnv;
}

export function resetServerEnvCache(): void {
  cachedEnv = null;
}

export interface ParsedDbConnection {
  user: string;
  password: string;
  host: string;
  port: string;
  database: string;
}

export function parseDatabaseUrl(databaseUrl: string): ParsedDbConnection {
  const url = new URL(databaseUrl);
  const database = decodeURIComponent(url.pathname.replace(/^\/+/, "")) || "idi_it";
  return {
    user: decodeURIComponent(url.username || "idi_admin"),
    password: decodeURIComponent(url.password || ""),
    host: url.hostname || "localhost",
    port: url.port || "5432",
    database,
  };
}
