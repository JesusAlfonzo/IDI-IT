import "server-only";
import crypto from "crypto";

const ALGO = "aes-256-gcm";
const IV_LEN = 12;

export function deriveKeyFromHexOrFallback(explicitHex?: string): Buffer {
  const raw = (explicitHex ?? process.env.APP_ENCRYPTION_KEY)?.trim();
  if (raw && /^[0-9a-fA-F]{64}$/.test(raw)) {
    return Buffer.from(raw, "hex");
  }
  const fallback =
    process.env.JWT_SECRET || "idi-it-dev-fallback-encryption-key-change-me";
  return crypto.createHash("sha256").update(fallback).digest();
}

export function encryptSecretWithKey(
  plaintext: string,
  keyHex?: string,
  version: "v1" | "v2" = "v2"
): string {
  const key = deriveKeyFromHexOrFallback(keyHex);
  const iv = crypto.randomBytes(IV_LEN);
  const cipher = crypto.createCipheriv(ALGO, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${version}:${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

export function decryptSecretWithKey(payload: string, keyHex?: string): string {
  if (!payload.startsWith("v1:") && !payload.startsWith("v2:")) {
    throw new Error("Formato de secreto cifrado inválido");
  }
  const parts = payload.split(":");
  if (parts.length !== 4) {
    throw new Error("Estructura de secreto cifrado inválida");
  }
  const [, ivHex, tagHex, dataHex] = parts;
  const key = deriveKeyFromHexOrFallback(keyHex);
  const iv = Buffer.from(ivHex, "hex");
  const tag = Buffer.from(tagHex, "hex");
  const encrypted = Buffer.from(dataHex, "hex");

  const decipher = crypto.createDecipheriv(ALGO, key, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  return decrypted.toString("utf8");
}

export function encryptSecret(plaintext: string): string {
  return encryptSecretWithKey(plaintext, undefined, "v2");
}

export function decryptSecret(payload: string): string {
  return decryptSecretWithKey(payload, undefined);
}

export function isEncryptedPayload(value: string): boolean {
  return (
    (value.startsWith("v1:") || value.startsWith("v2:")) &&
    value.split(":").length === 4
  );
}
