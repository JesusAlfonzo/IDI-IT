import { NextResponse } from "next/server";
import { prisma } from "@server/db/prisma";
import { buildSubnetGrid, parseCidr } from "@server/services/ipam";
import { logAudit } from "@server/security/audit";
import {
  AppError,
  parseJsonBody,
  requireIntParam,
  withApiHandler,
} from "@/server/http/api-handler";

export const GET = withApiHandler<{ params: Promise<{ id: string }> }>(
  { name: "ipam.subnets.id.get" },
  async ({ req, context }) => {
    const { id } = await context.params;
    const subnetId = requireIntParam(id, "ID de subred");

    const url = new URL(req.url);
    const rawBlock = Number(url.searchParams.get("block") || "0");
    const blockIndex =
      Number.isFinite(rawBlock) && rawBlock >= 0 ? Math.floor(rawBlock) : 0;

    const grid = await buildSubnetGrid(subnetId, undefined, blockIndex);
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

    const current = await prisma.subnet.findUnique({ where: { id: subnetId } });
    if (!current) {
      throw new AppError("Subred no encontrada", 404, "NOT_FOUND");
    }

    let nextCidr = current.cidr;
    if (typeof body.cidr === "string" && body.cidr.trim()) {
      const parsed = parseCidr(body.cidr);
      if (!parsed) {
        throw new AppError(
          "Usa un formato CIDR válido entre /16 y /30",
          400,
          "VALIDATION_ERROR"
        );
      }
      nextCidr = parsed.normalizedCidr;
    }

    const nextSite =
      typeof body.site === "string" && body.site.trim()
        ? body.site.trim()
        : current.site;

    if (nextCidr !== current.cidr || nextSite !== current.site) {
      const conflict = await prisma.subnet.findUnique({
        where: { cidr_site: { cidr: nextCidr, site: nextSite } },
      });
      if (conflict && conflict.id !== subnetId) {
        throw new AppError(
          `La subred ${nextCidr} ya está registrada en la sede "${nextSite}".`,
          409,
          "CONFLICT"
        );
      }
    }

    const subnet = await prisma.subnet.update({
      where: { id: subnetId },
      data: {
        ...(typeof body.name === "string" && body.name.trim()
          ? { name: body.name.trim() }
          : {}),
        cidr: nextCidr,
        site: nextSite,
        ...(body.vlanId !== undefined
          ? { vlanId: body.vlanId ? Number(body.vlanId) : null }
          : {}),
        ...(body.gateway !== undefined
          ? { gateway: (body.gateway as string) || null }
          : {}),
        ...(body.dhcpStart !== undefined
          ? { dhcpStart: (body.dhcpStart as string) || null }
          : {}),
        ...(body.dhcpEnd !== undefined
          ? { dhcpEnd: (body.dhcpEnd as string) || null }
          : {}),
        ...(body.dnsServers !== undefined
          ? { dnsServers: (body.dnsServers as string) || null }
          : {}),
        ...(body.location !== undefined
          ? { location: (body.location as string) || null }
          : {}),
        ...(body.notes !== undefined
          ? { notes: (body.notes as string) || null }
          : {}),
      },
    });

    await logAudit({
      session,
      action: "UPDATE",
      entity: "Subnet",
      entityId: subnet.id,
      entityLabel: `${subnet.name} (${subnet.cidr} · ${subnet.site})`,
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
      entityLabel: `${existing.name} (${existing.cidr} · ${existing.site})`,
      req,
    });
    return NextResponse.json({ ok: true });
  }
);
