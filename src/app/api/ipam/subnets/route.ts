import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@server/db/prisma";
import { logAudit } from "@server/security/audit";
import {
  parseCidr,
  buildSubnetGrid,
  detectLocalServerSubnets,
  loadActiveIpamAssets,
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
  site: z.string().trim().min(1).max(80).optional(),
  vlanId: z.coerce.number().int().positive().optional().nullable(),
  gateway: z.string().trim().optional().nullable(),
  dnsServers: z.string().trim().optional().nullable(),
  dhcpStart: z.string().trim().optional().nullable(),
  dhcpEnd: z.string().trim().optional().nullable(),
  location: z.string().trim().optional().nullable(),
  notes: z.string().trim().optional().nullable(),
});

export const GET = withApiHandler(
  { name: "ipam.subnets.get" },
  async ({ req }) => {
    const url = new URL(req.url);
    const subnetIdParam = url.searchParams.get("subnetId");
    const rawBlock = Number(url.searchParams.get("block") || "0");
    const blockIndex =
      Number.isFinite(rawBlock) && rawBlock >= 0 ? Math.floor(rawBlock) : 0;

    if (subnetIdParam) {
      const subnetId = Number(subnetIdParam);
      if (!Number.isInteger(subnetId) || subnetId <= 0) {
        throw new AppError("ID de subred inválido", 400, "VALIDATION_ERROR");
      }
      const grid = await buildSubnetGrid(subnetId, undefined, blockIndex);
      if (!grid) {
        throw new AppError("Subred no encontrada", 404, "NOT_FOUND");
      }
      return NextResponse.json(grid);
    }

    const [rows, activeAssets] = await Promise.all([
      prisma.subnet.findMany({ orderBy: [{ site: "asc" }, { cidr: "asc" }] }),
      loadActiveIpamAssets(),
    ]);

    const subnetMeta = rows.map((r) => ({
      id: r.id,
      cidr: r.cidr,
      site: r.site,
      location: r.location,
    }));

    const enriched = await Promise.all(
      rows.map(async (s) => {
        const g = await buildSubnetGrid(s.id, activeAssets, 0, subnetMeta);
        const parsed = parseCidr(s.cidr);
        const fallbackUsable = parsed?.totalUsableHosts ?? 254;
        return {
          ...s,
          summary: g?.summary || {
            usedCount: 0,
            freeCount: fallbackUsable,
            conflictCount: 0,
            rogueCount: 0,
            totalUsableHosts: fallbackUsable,
          },
          paginationBlocks: g?.paginationBlocks || {
            blockIndex: 0,
            blockCount: parsed?.blockCount ?? 1,
            blockLabel: s.cidr,
            totalUsableHosts: fallbackUsable,
          },
        };
      })
    );

    return NextResponse.json({ subnets: enriched });
  }
);

export const POST = withApiHandler(
  { name: "ipam.subnets.post", roles: ["ADMIN", "TECH"] },
  async ({ req, session }) => {
    const d = await parseJsonBody(req, subnetSchema);
    const site = d.site?.trim() || "Principal";

    if (d.action === "autodetect") {
      const detected = detectLocalServerSubnets();
      const created: unknown[] = [];
      for (const det of detected) {
        const s = await prisma.subnet.upsert({
          where: { cidr_site: { cidr: det.cidr, site } },
          update: {},
          create: {
            name: det.name,
            cidr: det.cidr,
            site,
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
        "Nombre y rango CIDR (ej. 192.168.1.0/24 o 10.10.0.0/23) requeridos.",
        400,
        "VALIDATION_ERROR"
      );
    }

    const info = parseCidr(d.cidr);
    if (!info) {
      throw new AppError(
        "Usa un formato CIDR válido entre /16 y /30 (ej. 192.168.1.0/24, 10.10.0.0/23, 192.168.10.0/26).",
        400,
        "VALIDATION_ERROR"
      );
    }

    const exists = await prisma.subnet.findUnique({
      where: { cidr_site: { cidr: info.normalizedCidr, site } },
    });
    if (exists) {
      throw new AppError(
        `La subred ${info.normalizedCidr} ya está registrada en la sede "${site}".`,
        409,
        "CONFLICT"
      );
    }

    const subnet = await prisma.subnet.create({
      data: {
        name: d.name,
        cidr: info.normalizedCidr,
        site,
        vlanId: d.vlanId || null,
        gateway: d.gateway || info.firstUsableIp,
        dnsServers: d.dnsServers || null,
        dhcpStart: d.dhcpStart || null,
        dhcpEnd: d.dhcpEnd || null,
        location: d.location || site,
        notes: d.notes || null,
      },
    });

    await logAudit({
      session,
      action: "CREATE",
      entity: "Subnet",
      entityId: subnet.id,
      entityLabel: `${subnet.name} (${subnet.cidr} · ${subnet.site})`,
      req,
    });

    return NextResponse.json({ subnet }, { status: 201 });
  }
);
