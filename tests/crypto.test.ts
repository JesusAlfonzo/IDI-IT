import test from "node:test";
import assert from "node:assert/strict";
import crypto from "crypto";
import {
  encryptSecret,
  decryptSecret,
  encryptSecretWithKey,
  decryptSecretWithKey,
  isEncryptedPayload,
} from "@server/security/crypto";

test("encryptSecret y decryptSecret hacen ida y vuelta segura con AES-256-GCM", () => {
  const secret = "7123456789:AAH_super_secret_telegram_token";
  const enc = encryptSecret(secret);
  assert.ok(isEncryptedPayload(enc));
  assert.notEqual(enc, secret);
  assert.equal(decryptSecret(enc), secret);
});

test("decryptSecret falla si alguien altera el texto cifrado", () => {
  const enc = encryptSecret("clave-sensible-123");
  const parts = enc.split(":");
  parts[3] = parts[3].replace(/^./, parts[3][0] === "a" ? "b" : "a");
  assert.throws(() => decryptSecret(parts.join(":")));
});

test("rotación de clave descifra v1 con clave vieja y recifra v2 con clave nueva", () => {
  const oldKey = crypto.randomBytes(32).toString("hex");
  const newKey = crypto.randomBytes(32).toString("hex");
  const original = "RouterMikrotik#2026!";

  const oldPayload = encryptSecretWithKey(original, oldKey, "v1");
  assert.ok(oldPayload.startsWith("v1:"));

  const recovered = decryptSecretWithKey(oldPayload, oldKey);
  assert.equal(recovered, original);

  const rotatedPayload = encryptSecretWithKey(recovered, newKey, "v2");
  assert.ok(rotatedPayload.startsWith("v2:"));
  assert.throws(() => decryptSecretWithKey(rotatedPayload, oldKey));
  assert.equal(decryptSecretWithKey(rotatedPayload, newKey), original);
});
