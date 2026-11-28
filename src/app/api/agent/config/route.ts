import { NextResponse } from "next/server";
import { prisma } from "@server/db/prisma";
import { ensureAgentToken, rotateAgentToken } from "@server/services/agent";
import { detectLocalServerSubnets } from "@server/services/ipam";
import { logAudit } from "@server/security/audit";
import { withApiHandler } from "@/server/http/api-handler";

export const GET = withApiHandler(
  { name: "agent.config.get" },
  async ({ session }) => {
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
);

export const POST = withApiHandler(
  { name: "agent.config.rotate", roles: ["ADMIN"] },
  async ({ req, session }) => {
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
);
