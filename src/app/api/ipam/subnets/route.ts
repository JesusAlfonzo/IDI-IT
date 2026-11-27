import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import {
  parseCidr24,
  buildSubnetGrid,
  detectLocalServerSubnets,
} from "@/lib/ipam";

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

export async function GET() {
  const { error } = await requireAuth();
  if (error) return error;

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
}

export async function POST(req: NextRequest) {
  const { session, error } = await requireAuth(["ADMIN", "TECH"]);
  if (error) return error;

  const body = await req.json();
  const parsed = subnetSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }

  if (parsed.data.action === "autodetect") {
    const detected = detectLocalServerSubnets();
    const created: unknown[] = [];
    for (const d of detected) {
      const s = await prisma.subnet.upsert({
        where: { cidr: d.cidr },
        update: {},
        create: {
          name: d.name,
          cidr: d.cidr,
          gateway: d.gateway,
          location: "Detectada desde tarjeta de red del servidor",
        },
      });
      created.push(s);
    }
    return NextResponse.json({ detected: created });
  }

  const d = parsed.data;
  if (!d.name || !d.cidr) {
    return NextResponse.json(
      { error: "Nombre y rango CIDR (ej. 192.168.1.0/24) requeridos." },
      { status: 400 }
    );
  }

  const cidrInfo = parseCidr24(d.cidr);
  if (!cidrInfo) {
    return NextResponse.json(
      { error: "Usa formato /24 válido, por ejemplo: 192.168.1.0/24" },
      { status: 400 }
    );
  }

  const cleanCidr = `${cidrInfo.prefix}.0/24`;
  const exists = await prisma.subnet.findUnique({ where: { cidr: cleanCidr } });
  if (exists) {
    return NextResponse.json(
      { error: "Esa subred ya está registrada." },
      { status: 409 }
    );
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
