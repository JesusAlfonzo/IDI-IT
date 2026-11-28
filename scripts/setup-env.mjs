#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const rootDir = process.cwd();
const envPath = path.join(rootDir, ".env");
const examplePath = path.join(rootDir, ".env.example");
const DEFAULT_JWT = "idi-it-super-secret-jwt-key-change-in-production-2026";

let content = "";
let createdFromExample = false;

if (fs.existsSync(envPath)) {
  content = fs.readFileSync(envPath, "utf8");
} else if (fs.existsSync(examplePath)) {
  content = fs.readFileSync(examplePath, "utf8");
  createdFromExample = true;
} else {
  content = [
    'DATABASE_URL="postgresql://idi_admin:idi_secret_2026@localhost:5433/idi_it?schema=public"',
    'REDIS_URL="redis://localhost:6380"',
    `JWT_SECRET="${DEFAULT_JWT}"`,
    'APP_ENCRYPTION_KEY=""',
    'APP_PUBLIC_URL="http://localhost:3000"',
    'DISABLE_SCHEDULER="0"',
    'NEXT_PUBLIC_COMPANY_NAME="Departamento de Tecnología (IDI-IT)"',
  ].join("\n");
  createdFromExample = true;
}

let changed = createdFromExample;

// 1. Asegurar APP_ENCRYPTION_KEY (64 caracteres hex = 32 bytes AES-256)
const encMatch = content.match(/^APP_ENCRYPTION_KEY=["']?([^"'\r\n]*)["']?/m);
if (!encMatch || !/^[0-9a-fA-F]{64}$/.test(encMatch[1].trim())) {
  const newKey = crypto.randomBytes(32).toString("hex");
  if (encMatch) {
    content = content.replace(
      /^APP_ENCRYPTION_KEY=.*$/m,
      `APP_ENCRYPTION_KEY="${newKey}"`
    );
  } else {
    content = `${content.trimEnd()}\nAPP_ENCRYPTION_KEY="${newKey}"\n`;
  }
  changed = true;
}

// 2. Rotar JWT_SECRET si sigue con el valor por defecto o está vacío
const jwtMatch = content.match(/^JWT_SECRET=["']?([^"'\r\n]*)["']?/m);
if (!jwtMatch || !jwtMatch[1].trim() || jwtMatch[1].trim() === DEFAULT_JWT) {
  const newJwt = crypto.randomBytes(32).toString("hex");
  if (jwtMatch) {
    content = content.replace(/^JWT_SECRET=.*$/m, `JWT_SECRET="${newJwt}"`);
  } else {
    content = `${content.trimEnd()}\nJWT_SECRET="${newJwt}"\n`;
  }
  changed = true;
}

if (changed) {
  fs.writeFileSync(envPath, `${content.trim()}\n`, { encoding: "utf8", mode: 0o600 });
  console.log(
    createdFromExample
      ? "[env:init] Archivo .env creado y claves criptográficas generadas."
      : "[env:init] Claves de seguridad actualizadas en .env."
  );
} else {
  console.log("[env:init] Archivo .env verificado correctamente.");
}
