import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import {
  decryptSecretWithKey,
  encryptSecretWithKey,
  isEncryptedPayload,
} from "@server/security/crypto";

const envPath = path.join(process.cwd(), ".env");
if (fs.existsSync(envPath) && typeof process.loadEnvFile === "function") {
  process.loadEnvFile(envPath);
}

const prisma = new PrismaClient();

function parseEnvValue(envContent: string, key: string): string | undefined {
  const m = envContent.match(new RegExp(`^${key}="?([^"\\r\\n]*)"?`, "m"));
  return m?.[1];
}

function setEnvValue(envContent: string, key: string, val: string): string {
  const line = `${key}="${val}"`;
  const re = new RegExp(`^${key}=.*$`, "m");
  if (re.test(envContent)) {
    return envContent.replace(re, line);
  }
  return `${envContent.trim()}\n${line}\n`;
}

async function main() {
  const envContent = fs.existsSync(envPath) ? fs.readFileSync(envPath, "utf8") : "";
  const oldKey = parseEnvValue(envContent, "APP_ENCRYPTION_KEY");
  const oldJwt = parseEnvValue(envContent, "JWT_SECRET");

  const newKey = crypto.randomBytes(32).toString("hex");
  const newJwt = crypto.randomBytes(32).toString("hex");

  console.log("[Seguridad] Generando nuevas claves criptográficas aleatorias...");

  await prisma.$transaction(async (tx) => {
    const encryptedSettings = await tx.setting.findMany({
      where: { encrypted: true },
    });
    for (const s of encryptedSettings) {
      if (!isEncryptedPayload(s.value)) continue;
      const plain = decryptSecretWithKey(s.value, oldKey);
      const reenc = encryptSecretWithKey(plain, newKey, "v2");
      await tx.setting.update({
        where: { key: s.key },
        data: { value: reenc },
      });
    }

    const items = await tx.vaultItem.findMany({
      select: { id: true, secretEnc: true, notesEnc: true },
    });
    for (const item of items) {
      const secretPlain = decryptSecretWithKey(item.secretEnc, oldKey);
      const secretNew = encryptSecretWithKey(secretPlain, newKey, "v2");
      let notesNew = item.notesEnc;
      if (item.notesEnc && isEncryptedPayload(item.notesEnc)) {
        const notesPlain = decryptSecretWithKey(item.notesEnc, oldKey);
        notesNew = encryptSecretWithKey(notesPlain, newKey, "v2");
      }
      await tx.vaultItem.update({
        where: { id: item.id },
        data: { secretEnc: secretNew, notesEnc: notesNew },
      });
    }

    const licenses = await tx.license.findMany({
      where: { licenseKeyEnc: { not: null } },
      select: { id: true, licenseKeyEnc: true },
    });
    for (const lic of licenses) {
      if (!lic.licenseKeyEnc || !isEncryptedPayload(lic.licenseKeyEnc)) continue;
      const plain = decryptSecretWithKey(lic.licenseKeyEnc, oldKey);
      const reenc = encryptSecretWithKey(plain, newKey, "v2");
      await tx.license.update({
        where: { id: lic.id },
        data: { licenseKeyEnc: reenc },
      });
    }
  });

  const backupDir = path.join(process.cwd(), "backups");
  if (!fs.existsSync(backupDir)) fs.mkdirSync(backupDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const prevFile = path.join(backupDir, `clave-anterior-${stamp}.txt`);
  fs.writeFileSync(
    prevFile,
    `# RESPALDO TEMPORAL ANTES DE ROTACION (${new Date().toISOString()})\n` +
      `# Borra este archivo una vez verifiques que el sistema funciona correctamente.\n` +
      `OLD_APP_ENCRYPTION_KEY="${oldKey || ""}"\n` +
      `OLD_JWT_SECRET="${oldJwt || ""}"\n`,
    { encoding: "utf8", mode: 0o600 }
  );

  let updatedEnv = setEnvValue(envContent, "APP_ENCRYPTION_KEY", newKey);
  updatedEnv = setEnvValue(updatedEnv, "JWT_SECRET", newJwt);
  fs.writeFileSync(envPath, `${updatedEnv.trim()}\n`, {
    encoding: "utf8",
    mode: 0o600,
  });

  console.log("[Seguridad] Claves rotadas con éxito en .env.");
  console.log(`[Seguridad] Clave anterior respaldada temporalmente en: ${prevFile}`);
  console.log(
    "[IMPORTANTE] Guarda una copia de APP_ENCRYPTION_KEY de tu archivo .env fuera de este servidor."
  );
}

main()
  .catch((err) => {
    console.error("[Seguridad] Error rotando clave:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
