import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSettingRaw } from "@server/config/settings";
import {
  verifyAgentTokenHash,
  processAgentCheckin,
  ensureAgentToken,
} from "@server/services/agent";
import { getClientIp } from "@server/security/audit";
import { atomicRateLimitIncr } from "@server/db/redis";

const checkinSchema = z.object({
  agentVersion: z.string().trim().max(64).optional(),
  hostname: z.string().trim().min(1, "hostname requerido").max(255),
  brand: z.string().trim().max(255).optional().nullable(),
  model: z.string().trim().max(255).optional().nullable(),
  serialNumber: z.string().trim().max(255).optional().nullable(),
  chassisType: z.string().trim().max(100).optional().nullable(),
  cpu: z.string().trim().max(255).optional().nullable(),
  ramGb: z.coerce.number().nonnegative().max(65536).optional().nullable(),
  os: z.string().trim().max(255).optional().nullable(),
  osActivated: z.boolean().optional().nullable(),
  ipAddress: z.string().trim().max(100).optional().nullable(),
  macAddress: z.string().trim().max(100).optional().nullable(),
  loggedUser: z.string().trim().max(255).optional().nullable(),
  uptimeDays: z.coerce.number().nonnegative().max(36500).optional().nullable(),
  avName: z.string().trim().max(255).optional().nullable(),
  avActive: z.boolean().optional().nullable(),
  bitlockerProtected: z.boolean().optional().nullable(),
  disks: z
    .array(
      z.object({
        drive: z.string().trim().max(64),
        totalGb: z.coerce.number().nonnegative().max(10_000_000),
        freeGb: z.coerce.number().nonnegative().max(10_000_000),
        freePct: z.coerce.number().min(0).max(100),
        smartStatus: z.string().trim().max(255).optional(),
      })
    )
    .max(64)
    .optional(),
  software: z
    .array(
      z.object({
        name: z.string().trim().max(255),
        version: z.string().trim().max(255).optional().nullable(),
      })
    )
    .max(500)
    .optional(),
});

export async function POST(req: NextRequest) {
  const providedToken = req.headers.get("x-agent-token")?.trim();
  if (!providedToken || providedToken.length > 512) {
    return NextResponse.json({ error: "Falta cabecera X-Agent-Token" }, { status: 401 });
  }

  // Límite de tasa por IP para evitar abuso
  const ip = getClientIp(req) || "local";
  try {
    const rateKey = `ratelimit:agent:${ip}`;
    const { count } = await atomicRateLimitIncr(rateKey, 60);
    if (count > 60) {
      return NextResponse.json({ error: "Demasiadas peticiones" }, { status: 429 });
    }
  } catch {
    // ignore if Redis offline
  }

  let expectedHash = await getSettingRaw("agent.tokenHash");
  if (!expectedHash) {
    await ensureAgentToken();
    expectedHash = await getSettingRaw("agent.tokenHash");
  }

  if (!expectedHash || !verifyAgentTokenHash(providedToken, expectedHash)) {
    return NextResponse.json({ error: "Token de agente inválido" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const parsed = checkinSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Payload inválido" },
        { status: 400 }
      );
    }

    const res = await processAgentCheckin(parsed.data);
    return NextResponse.json({
      ok: true,
      assetId: res.asset.id,
      assetCode: res.asset.assetCode,
      createdNew: res.createdNew,
      anomaliesCount: res.anomalies.length,
    });
  } catch (err) {
    console.error("Agent checkin error:", err);
    return NextResponse.json(
      { error: "Error procesando reporte del agente" },
      { status: 500 }
    );
  }
}
