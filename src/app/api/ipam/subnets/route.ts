import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@server/db/prisma";
import { logAudit } from "@server/security/audit";
import {
  parseCidr24,
  buildSubnetGrid,
  detectLocalServerSubnets,
} from "@server/services/ipam";
import {
  AppError,
  parseJsonBody,
  withApiHandler,
} from "@/server/http/api-handler";

const subnetSchema = z.object({
  action: z.enum(["autodetect"]).optional(),
  name: z.string().trim().min(2).optional(),
  cidr: z.string().trim().optional(),
  vlanId: z.coerce.number().int().positive().optional().nullable(),
  gateway: z.string().trim().optional().nullable(),
  dnsServers: z.string().trim().optional().nullable(),
  dhcpStart: z.string().trim().optional().nullable(),
  dhcpEnd: z.string().trim().optional().nullable(),
  location: z.string().trim().optional().nullable(),
  notes: z.string().trim().optional().nullable(),
});

export const GET = withApiHandler({ name: "ipam.subnets.get" }, async () => {
  const rows = await prisma.subnet.findMany({ orderBy: { cidr: "asc" } });
  const enriched = await Promise.all(
    rows.map(async (s) => {
      const g = await buildSubnetGrid(s.id);
      return {
        ...s,
        summary: g?.summary || {
          usedCount: 0,
          freeCount: 254,
          conflictCount: 0,
          rogueCount: 0,
        },
      };
    })
  );

  return NextResponse.json({ subnets: enriched });
});

export const POST = withApiHandler(
  { name: "ipam.subnets.post", roles: ["ADMIN", "TECH"] },
  async ({ req, session }) => {
    const d = await parseJsonBody(req, subnetSchema);

    if (d.action === "autodetect") {
      const detected = detectLocalServerSubnets();
      const created: unknown[] = [];
      for (const det of detected) {
        const s = await prisma.subnet.upsert({
          where: { cidr: det.cidr },
          update: {},
          create: {
            name: det.name,
            cidr: det.cidr,
            gateway: det.gateway,
            location: "Detectada desde tarjeta de red del servidor",
          },
        });
        created.push(s);
      }
      return NextResponse.json({ detected: created });
    }

    if (!d.name || !d.cidr) {
      throw new AppError(
        "Nombre y rango CIDR (ej. 192.168.1.0/24) requeridos.",
        400,
        "VALIDATION_ERROR"
      );
    }

    const cidrInfo = parseCidr24(d.cidr);
    if (!cidrInfo) {
      throw new AppError(
        "Usa formato /24 válido, por ejemplo: 192.168.1.0/24",
        400,
        "VALIDATION_ERROR"
      );
    }

    const cleanCidr = `${cidrInfo.prefix}.0/24`;
    const exists = await prisma.subnet.findUnique({ where: { cidr: cleanCidr } });
    if (exists) {
      throw new AppError("Esa subred ya está registrada.", 409, "CONFLICT");
    }

    const subnet = await prisma.subnet.create({
      data: {
        name: d.name,
        cidr: cleanCidr,
        vlanId: d.vlanId || null,
        gateway: d.gateway || `${cidrInfo.prefix}.1`,
        dnsServers: d.dnsServers || null,
        dhcpStart: d.dhcpStart || null,
        dhcpEnd: d.dhcpEnd || null,
        location: d.location || null,
        notes: d.notes || null,
      },
    });

    await logAudit({
      session,
      action: "CREATE",
      entity: "Subnet",
      entityId: subnet.id,
      entityLabel: `${subnet.name} (${subnet.cidr})`,
      req,
    });

    return NextResponse.json({ subnet }, { status: 201 });
  }
);
