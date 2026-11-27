import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { ensureAgentToken, rotateAgentToken } from "@/lib/agent";
import { detectLocalServerSubnets } from "@/lib/ipam";
import { logAudit } from "@/lib/audit";

export async function GET() {
  const { session, error } = await requireAuth();
  if (error) return error;

  const [{ preview }, reportedAssets] = await Promise.all([
    ensureAgentToken(),
    prisma.asset.findMany({
      where: { agentLastSeenAt: { not: null } },
      select: {
        id: true,
        assetCode: true,
        name: true,
        hostname: true,
        category: true,
        specs: true,
        agentVersion: true,
        agentLastSeenAt: true,
        agentSnapshot: true,
      },
      orderBy: { agentLastSeenAt: "desc" },
    }),
  ]);

  const localNets = detectLocalServerSubnets();
  const suggestedUrls = [
    ...localNets.map((n) => `http://${n.serverIp}:3000`),
    process.env.APP_PUBLIC_URL || "http://localhost:3000",
  ].filter((v, idx, arr) => Boolean(v) && arr.indexOf(v) === idx);

  return NextResponse.json({
    tokenPreview: session.role === "VIEWER" ? "••••" : preview,
    suggestedUrls,
    agents: reportedAssets,
  });
}

export async function POST(req: NextRequest) {
  const { session, error } = await requireAuth(["ADMIN"]);
  if (error) return error;

  const { preview } = await rotateAgentToken();
  await logAudit({
    session,
    action: "ROTATE_TOKEN",
    entity: "Agent",
    entityLabel: `Nuevo token de agente (...${preview})`,
    req,
  });

  return NextResponse.json({ ok: true, tokenPreview: preview });
}
