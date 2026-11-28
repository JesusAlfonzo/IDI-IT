import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSettingRaw } from "@server/config/settings";
import {
  verifyAgentTokenHash,
  processAgentCheckin,
  ensureAgentToken,
} from "@server/services/agent";
import { getClientIp } from "@server/security/audit";
import { redis } from "@server/db/redis";

const checkinSchema = z.object({
  agentVersion: z.string().optional(),
  hostname: z.string().trim().min(1, "hostname requerido"),
  brand: z.string().trim().optional().nullable(),
  model: z.string().trim().optional().nullable(),
  serialNumber: z.string().trim().optional().nullable(),
  chassisType: z.string().trim().optional().nullable(),
  cpu: z.string().trim().optional().nullable(),
  ramGb: z.coerce.number().nonnegative().optional().nullable(),
  os: z.string().trim().optional().nullable(),
  osActivated: z.boolean().optional().nullable(),
  ipAddress: z.string().trim().optional().nullable(),
  macAddress: z.string().trim().optional().nullable(),
  loggedUser: z.string().trim().optional().nullable(),
  uptimeDays: z.coerce.number().nonnegative().optional().nullable(),
  avName: z.string().trim().optional().nullable(),
  avActive: z.boolean().optional().nullable(),
  bitlockerProtected: z.boolean().optional().nullable(),
  disks: z
    .array(
      z.object({
        drive: z.string(),
        totalGb: z.coerce.number(),
        freeGb: z.coerce.number(),
        freePct: z.coerce.number(),
        smartStatus: z.string().optional(),
      })
    )
    .optional(),
  software: z
    .array(
      z.object({
        name: z.string(),
        version: z.string().optional().nullable(),
      })
    )
    .optional(),
});

export async function POST(req: NextRequest) {
  const providedToken = req.headers.get("x-agent-token")?.trim();
  if (!providedToken) {
    return NextResponse.json({ error: "Falta cabecera X-Agent-Token" }, { status: 401 });
  }

  // Límite de tasa por IP para evitar abuso
  const ip = getClientIp(req) || "local";
  try {
    const rateKey = `ratelimit:agent:${ip}`;
    const count = await redis.incr(rateKey);
    if (count === 1) await redis.expire(rateKey, 60);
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
