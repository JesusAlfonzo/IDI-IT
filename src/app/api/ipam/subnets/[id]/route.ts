import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { buildSubnetGrid } from "@/lib/ipam";
import { logAudit } from "@/lib/audit";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { error } = await requireAuth();
  if (error) return error;

  const { id } = await context.params;
  const subnetId = Number(id);
  if (Number.isNaN(subnetId)) {
    return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  }

  const grid = await buildSubnetGrid(subnetId);
  if (!grid) {
    return NextResponse.json({ error: "Subred no encontrada" }, { status: 404 });
  }

  return NextResponse.json(grid);
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireAuth(["ADMIN", "TECH"]);
  if (error) return error;

  const { id } = await context.params;
  const subnetId = Number(id);
  const body = await req.json();

  const subnet = await prisma.subnet.update({
    where: { id: subnetId },
    data: {
      ...(body.name ? { name: body.name } : {}),
      ...(body.vlanId !== undefined ? { vlanId: body.vlanId ? Number(body.vlanId) : null } : {}),
      ...(body.gateway !== undefined ? { gateway: body.gateway || null } : {}),
      ...(body.dhcpStart !== undefined ? { dhcpStart: body.dhcpStart || null } : {}),
      ...(body.dhcpEnd !== undefined ? { dhcpEnd: body.dhcpEnd || null } : {}),
      ...(body.dnsServers !== undefined ? { dnsServers: body.dnsServers || null } : {}),
      ...(body.notes !== undefined ? { notes: body.notes || null } : {}),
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

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireAuth(["ADMIN"]);
  if (error) return error;

  const { id } = await context.params;
  const subnetId = Number(id);
  const existing = await prisma.subnet.findUnique({ where: { id: subnetId } });
  await prisma.subnet.delete({ where: { id: subnetId } });
  if (existing) {
    await logAudit({
      session,
      action: "DELETE",
      entity: "Subnet",
      entityId: subnetId,
      entityLabel: `${existing.name} (${existing.cidr})`,
      req,
    });
  }
  return NextResponse.json({ ok: true });
}
