import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { SignJWT } from "jose";
import {
  sanitizeAgentServerUrl,
  buildAgentPowerShellScript,
} from "@server/services/agent-template";
import { isSafeMonitorHost, pingHost } from "@server/jobs/monitor";
import { middleware } from "../src/middleware";

const root = process.cwd();

test("sanitizeAgentServerUrl bloquea inyección PowerShell y protocolos inseguros", () => {
  assert.equal(
    sanitizeAgentServerUrl("http://192.168.0.129:3000/"),
    "http://192.168.0.129:3000"
  );
  assert.equal(
    sanitizeAgentServerUrl("https://ti.empresa.local:8443/subruta/?foo=1#bar"),
    "https://ti.empresa.local:8443/subruta"
  );

  for (const malicious of [
    'http://192.168.1.10:3000";calc.exe;#',
    "http://192.168.1.10:3000$(whoami)",
    "http://192.168.1.10:3000'test",
    "http://192.168.1.10:3000`calc",
    "file:///etc/passwd",
    "javascript:alert(1)",
    "http://admin:secret@192.168.1.10:3000",
  ]) {
    assert.throws(
      () => sanitizeAgentServerUrl(malicious),
      `Debió rechazar URL maliciosa: ${malicious}`
    );
  }

  const ps = buildAgentPowerShellScript("http://192.168.1.50:3000", "tok_abc123");
  assert.ok(
    ps.includes("$ServerUrl = 'http://192.168.1.50:3000/api/agent/checkin'"),
    "El script PowerShell debe usar comillas simples para evitar expansión"
  );
});

test("isSafeMonitorHost y pingHost bloquean loopback, metadatos cloud e inyección de flags", async () => {
  assert.equal(isSafeMonitorHost("192.168.1.1"), true);
  assert.equal(isSafeMonitorHost("172.20.10.5"), true);
  assert.equal(isSafeMonitorHost("switch-core.empresa.local"), true);
  assert.equal(isSafeMonitorHost("https://intranet.empresa.local/health"), true);

  for (const unsafe of [
    "-V",
    "--help",
    "127.0.0.1",
    "127.0.1.1",
    "localhost",
    "api.localhost",
    "0.0.0.0",
    "::1",
    "169.254.169.254",
    "http://169.254.169.254/latest/meta-data/",
    "http://127.0.0.1:6380",
    "192.168.1.1 -c 5",
  ]) {
    assert.equal(
      isSafeMonitorHost(unsafe),
      false,
      `Debió bloquear destino inseguro: ${unsafe}`
    );
  }

  const flagRes = await pingHost("-V", 500);
  assert.deepEqual(flagRes, { up: false, latencyMs: null });
});

test("middleware rompe el bucle infinito en /login?expired=1 borrando la cookie de sesión", async () => {
  const secret = new TextEncoder().encode(
    process.env.JWT_SECRET?.trim() ||
      "idi-it-super-secret-jwt-key-change-in-production-2026"
  );
  const validJwt = await new SignJWT({
    userId: 99,
    email: "inactivo@idi-it.local",
    name: "Inactivo",
    role: "TECH",
    jti: "jti-test-loop",
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("12h")
    .sign(secret);

  // Sin ?expired=1 redirige a /
  const normalLoginReq = new NextRequest("http://localhost:3000/login", {
    headers: { cookie: `idi_it_session=${validJwt}` },
  });
  const normalRes = await middleware(normalLoginReq);
  assert.equal(normalRes.status, 307);
  assert.equal(normalRes.headers.get("location"), "http://localhost:3000/");

  // Con ?expired=1 NO redirige a / y limpia la cookie obsoleta
  const expiredLoginReq = new NextRequest("http://localhost:3000/login?expired=1", {
    headers: { cookie: `idi_it_session=${validJwt}` },
  });
  const expiredRes = await middleware(expiredLoginReq);
  assert.equal(expiredRes.status, 200);
  const setCookie = expiredRes.headers.get("set-cookie") || "";
  assert.ok(
    setCookie.includes("idi_it_session=") &&
      (setCookie.includes("Max-Age=0") || setCookie.includes("Expires=Thu, 01 Jan 1970")),
    "Debe expirar la cookie idi_it_session en /login?expired=1"
  );
});

test("Infraestructura Docker, reconexión Redis, bóveda y agregaciones SQL cumplen invariantes de escala", () => {
  const compose = fs.readFileSync(path.join(root, "docker-compose.yml"), "utf8");
  assert.ok(
    compose.includes("127.0.0.1:5433:5432") && compose.includes("127.0.0.1:6380:6379"),
    "PostgreSQL y Redis deben exponerse únicamente en loopback 127.0.0.1"
  );

  const redisFile = fs.readFileSync(path.join(root, "src/server/db/redis.ts"), "utf8");
  const retryBlock = redisFile.match(/retryStrategy\s*\([^)]*\)\s*\{([\s\S]*?)\}/);
  assert.ok(retryBlock, "Falta retryStrategy en redis.ts");
  assert.ok(
    !retryBlock[1].includes("null"),
    "retryStrategy en redis.ts no debe retornar null para no desconectar ioredis permanentemente"
  );

  const vaultItemRoute = fs.readFileSync(
    path.join(root, "src/app/api/vault/items/[id]/route.ts"),
    "utf8"
  );
  const unlockMatches = vaultItemRoute.match(/isVaultUnlocked\(/g) || [];
  assert.ok(
    unlockMatches.length >= 2,
    "PATCH y DELETE en /api/vault/items/[id] deben verificar isVaultUnlocked"
  );

  for (const rel of [
    "src/app/api/monitor/route.ts",
    "src/app/api/metrics/route.ts",
    "src/app/api/reports/route.ts",
  ]) {
    const src = fs.readFileSync(path.join(root, rel), "utf8");
    assert.ok(
      !src.includes("monitorCheck.findMany"),
      `${rel} debe usar monitorCheck.groupBy en SQL en vez de cargar filas crudas con findMany`
    );
    assert.ok(
      src.includes("monitorCheck.groupBy"),
      `${rel} debe agregar métricas con monitorCheck.groupBy`
    );
  }

  const mig0002 = path.join(
    root,
    "prisma/migrations/0002_performance_indexes/migration.sql"
  );
  assert.ok(fs.existsSync(mig0002), "Falta la migración 0002_performance_indexes");
});
