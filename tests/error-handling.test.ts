import test from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { SignJWT } from "jose";
import { z } from "zod";
import { verifyHs256JwtEdge } from "../src/middleware";
import {
  parseServerEnv,
  parseDatabaseUrl,
  DEFAULT_DEV_JWT_SECRET,
} from "../src/server/config/env";
import {
  AppError,
  mapErrorToResponse,
  requireIntParam,
  parseOptionalDate,
  safeDecryptSecret,
  parseJsonBody,
} from "../src/server/http/api-handler";
import { apiFetch, ApiClientError } from "../src/lib/api-client";

test("parseServerEnv valida DATABASE_URL y bloquea JWT_SECRET por defecto en producción", () => {
  const devEnv = parseServerEnv({
    NODE_ENV: "development",
    DATABASE_URL: "postgresql://idi_admin:sec@localhost:5433/idi_it",
  });
  assert.equal(devEnv.NODE_ENV, "development");

  assert.throws(
    () =>
      parseServerEnv({
        NODE_ENV: "production",
        DATABASE_URL: "postgresql://idi_admin:sec@localhost:5433/idi_it",
        JWT_SECRET: DEFAULT_DEV_JWT_SECRET,
      }),
    /JWT_SECRET inseguro en producción/
  );

  assert.throws(
    () =>
      parseServerEnv({
        NODE_ENV: "development",
        DATABASE_URL: "mysql://root@localhost:3306/other",
      }),
    /DATABASE_URL debe iniciar con postgresql/
  );
});

test("parseDatabaseUrl extrae credenciales, host, puerto y base de datos sin hardcoding", () => {
  const parsed = parseDatabaseUrl(
    "postgresql://custom_user:my_pass_2026@10.0.0.15:5433/idi_prod?schema=public"
  );
  assert.deepEqual(parsed, {
    user: "custom_user",
    password: "my_pass_2026",
    host: "10.0.0.15",
    port: "5433",
    database: "idi_prod",
  });
});

test("requireIntParam, parseOptionalDate y safeDecryptSecret rechazan entradas corruptas con AppError", () => {
  assert.equal(requireIntParam("42"), 42);
  assert.throws(
    () => requireIntParam("abc", "ID de equipo"),
    (err: unknown) =>
      err instanceof AppError &&
      err.status === 400 &&
      err.code === "VALIDATION_ERROR"
  );
  assert.throws(
    () => requireIntParam("-3"),
    (err: unknown) => err instanceof AppError && err.status === 400
  );

  assert.equal(parseOptionalDate(null), null);
  assert.equal(parseOptionalDate(""), null);
  assert.ok(parseOptionalDate("2026-11-27") instanceof Date);
  assert.throws(
    () => parseOptionalDate("fecha-invalida", "Fecha de inicio"),
    (err: unknown) =>
      err instanceof AppError &&
      err.status === 400 &&
      err.code === "VALIDATION_ERROR"
  );

  assert.throws(
    () => safeDecryptSecret("v2:corrupt:payload:data", "clave"),
    (err: unknown) =>
      err instanceof AppError &&
      err.status === 422 &&
      err.code === "CRYPTO_ERROR"
  );
});

test("mapErrorToResponse traduce AppError, ZodError, JSON inválido, errores Prisma y fallos 500 sin filtrar trazas", async () => {
  // 1. AppError con metadatos extra (ej. bóveda bloqueada 423)
  const lockedRes = mapErrorToResponse(
    new AppError("Bóveda bloqueada", 423, "VAULT_LOCKED", {
      extra: { locked: true },
    })
  );
  assert.equal(lockedRes.status, 423);
  assert.deepEqual(await lockedRes.json(), {
    error: "Bóveda bloqueada",
    code: "VAULT_LOCKED",
    locked: true,
  });

  // 2. ZodError -> 400 con lista de issues
  const schema = z.object({ name: z.string().min(3, "Nombre muy corto") });
  const zodParsed = schema.safeParse({ name: "a" });
  assert.equal(zodParsed.success, false);
  const zodRes = mapErrorToResponse(zodParsed.error);
  assert.equal(zodRes.status, 400);
  const zodJson = await zodRes.json();
  assert.equal(zodJson.code, "VALIDATION_ERROR");
  assert.equal(zodJson.error, "Nombre muy corto");
  assert.equal(zodJson.issues[0].path, "name");

  // 3. Prisma P2002 (conflicto único) y P2025 (no encontrado)
  const p2002 = Object.assign(new Error("Unique constraint failed"), {
    name: "PrismaClientKnownRequestError",
    code: "P2002",
    clientVersion: "6.19.3",
  });
  const conflictRes = mapErrorToResponse(p2002);
  assert.equal(conflictRes.status, 409);
  assert.equal((await conflictRes.json()).code, "CONFLICT");

  const p2025 = Object.assign(new Error("Record to delete does not exist"), {
    name: "PrismaClientKnownRequestError",
    code: "P2025",
    clientVersion: "6.19.3",
  });
  const notFoundRes = mapErrorToResponse(p2025);
  assert.equal(notFoundRes.status, 404);
  assert.equal((await notFoundRes.json()).code, "NOT_FOUND");

  // 4. Error interno inesperado -> 500 genérico seguro
  const internalRes = mapErrorToResponse(
    new Error("SELECT * FROM secret_internal_table failed")
  );
  assert.equal(internalRes.status, 500);
  const internalJson = await internalRes.json();
  assert.equal(internalJson.code, "INTERNAL_ERROR");
  assert.ok(!internalJson.error.includes("secret_internal_table"));
});

test("parseJsonBody captura JSON malformado lanzando AppError 400 INVALID_JSON", async () => {
  const badReq = new NextRequest("http://localhost:3000/api/test", {
    method: "POST",
    body: "{ malformed json",
    headers: { "content-type": "application/json" },
  });

  await assert.rejects(
    () => parseJsonBody(badReq),
    (err: unknown) =>
      err instanceof AppError &&
      err.status === 400 &&
      err.code === "INVALID_JSON"
  );
});

test("apiFetch maneja respuestas 200, errores JSON estructurados, HTML 502 y caídas de red", async () => {
  const originalFetch = globalThis.fetch;

  try {
    // 1. Éxito 200 JSON
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ ok: true, count: 5 }), { status: 200 });
    const okData = await apiFetch<{ ok: boolean; count: number }>("/api/demo");
    assert.deepEqual(okData, { ok: true, count: 5 });

    // 2. Error 423 con { error, code, locked }
    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          error: "Bóveda bloqueada",
          code: "VAULT_LOCKED",
          locked: true,
        }),
        { status: 423 }
      );
    await assert.rejects(
      () => apiFetch("/api/vault/items/1/reveal"),
      (err: unknown) =>
        err instanceof ApiClientError &&
        err.status === 423 &&
        err.code === "VAULT_LOCKED" &&
        err.locked === true &&
        err.message === "Bóveda bloqueada"
    );

    // 3. Respuesta HTML 502 Bad Gateway (no JSON)
    globalThis.fetch = async () =>
      new Response("<html><body>502 Bad Gateway</body></html>", { status: 502 });
    await assert.rejects(
      () => apiFetch("/api/broken"),
      (err: unknown) =>
        err instanceof ApiClientError &&
        err.status === 502 &&
        err.message.includes("502")
    );

    // 4. Fallo de red (ECONNREFUSED)
    globalThis.fetch = async () => {
      throw new TypeError("fetch failed");
    };
    await assert.rejects(
      () => apiFetch("/api/offline"),
      (err: unknown) =>
        err instanceof ApiClientError &&
        err.status === 0 &&
        err.message.includes("conectar con el servidor")
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("verifyHs256JwtEdge valida tokens emitidos por SignJWT y rechaza tokens alterados o expirados", async () => {
  const secret = new TextEncoder().encode("test-edge-secret-key-2026");

  const validToken = await new SignJWT({ userId: 1, role: "ADMIN" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("2h")
    .sign(secret);

  assert.equal(await verifyHs256JwtEdge(validToken, secret), true);
  assert.equal(
    await verifyHs256JwtEdge(`${validToken}tampered`, secret),
    false
  );

  const expiredToken = await new SignJWT({ userId: 1 })
    .setProtectedHeader({ alg: "HS256" })
    .setExpirationTime(Math.floor(Date.now() / 1000) - 60)
    .sign(secret);

  assert.equal(await verifyHs256JwtEdge(expiredToken, secret), false);
});
