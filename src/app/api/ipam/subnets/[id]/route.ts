import { NextResponse } from "next/server";
import { prisma } from "@server/db/prisma";
import { buildSubnetGrid } from "@server/services/ipam";
import { logAudit } from "@server/security/audit";
import {
  AppError,
  parseJsonBody,
  requireIntParam,
  withApiHandler,
} from "@/server/http/api-handler";

export const GET = withApiHandler<{ params: Promise<{ id: string }> }>(
  { name: "ipam.subnets.id.get" },
  async ({ context }) => {
    const { id } = await context.params;
    const subnetId = requireIntParam(id, "ID de subred");

    const grid = await buildSubnetGrid(subnetId);
    if (!grid) {
      throw new AppError("Subred no encontrada", 404, "NOT_FOUND");
    }

    return NextResponse.json(grid);
  }
);

export const PATCH = withApiHandler<{ params: Promise<{ id: string }> }>(
  { name: "ipam.subnets.id.patch", roles: ["ADMIN", "TECH"] },
  async ({ req, context, session }) => {
    const { id } = await context.params;
    const subnetId = requireIntParam(id, "ID de subred");
    const body = await parseJsonBody(req);

    const subnet = await prisma.subnet.update({
      where: { id: subnetId },
      data: {
        ...(typeof body.name === "string" && body.name.trim()
          ? { name: body.name.trim() }
          : {}),
        ...(body.vlanId !== undefined
          ? { vlanId: body.vlanId ? Number(body.vlanId) : null }
          : {}),
        ...(body.gateway !== undefined ? { gateway: (body.gateway as string) || null } : {}),
        ...(body.dhcpStart !== undefined
          ? { dhcpStart: (body.dhcpStart as string) || null }
          : {}),
        ...(body.dhcpEnd !== undefined
          ? { dhcpEnd: (body.dhcpEnd as string) || null }
          : {}),
        ...(body.dnsServers !== undefined
          ? { dnsServers: (body.dnsServers as string) || null }
          : {}),
        ...(body.notes !== undefined ? { notes: (body.notes as string) || null } : {}),
      },
    });

    await logAudit({
      session,
      action: "UPDATE",
      entity: "Subnet",
      entityId: subnet.id,
      entityLabel: `${subnet.name} (${subnet.cidr})`,
      req,
    });

    return NextResponse.json({ subnet });
  }
);

export const DELETE = withApiHandler<{ params: Promise<{ id: string }> }>(
  { name: "ipam.subnets.id.delete", roles: ["ADMIN"] },
  async ({ req, context, session }) => {
    const { id } = await context.params;
    const subnetId = requireIntParam(id, "ID de subred");

    const existing = await prisma.subnet.findUnique({ where: { id: subnetId } });
    if (!existing) {
      throw new AppError("Subred no encontrada", 404, "NOT_FOUND");
    }

    await prisma.subnet.delete({ where: { id: subnetId } });
    await logAudit({
      session,
      action: "DELETE",
      entity: "Subnet",
      entityId: subnetId,
      entityLabel: `${existing.name} (${existing.cidr})`,
      req,
    });
    return NextResponse.json({ ok: true });
  }
);
