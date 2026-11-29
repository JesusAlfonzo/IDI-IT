import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@server/db/prisma";
import { invalidateCache, DASHBOARD_CACHE_KEY } from "@server/db/redis";
import {
  doesSoftwareMatchLicense,
  reconcileFleetAndSecurity,
} from "@server/services/license-reconcile";
import {
  AppError,
  parseJsonBody,
  withApiHandler,
} from "@/server/http/api-handler";

const autoReconcileSchema = z.object({
  licenseId: z.coerce.number().int().positive("ID de licencia inválido"),
  assetIds: z
    .array(z.coerce.number().int().positive())
    .max(500)
    .optional(),
});

export const GET = withApiHandler(
  { name: "agent.reconcile.get", roles: ["ADMIN", "TECH", "VIEWER"] },
  async () => {
    const data = await reconcileFleetAndSecurity();
    return NextResponse.json(data);
  }
);

export const POST = withApiHandler(
  { name: "agent.reconcile.post", roles: ["ADMIN", "TECH"] },
  async ({ req, session }) => {
    const d = await parseJsonBody(req, autoReconcileSchema);
    const requestedIds =
      d.assetIds && d.assetIds.length > 0 ? new Set(d.assetIds) : null;

    const ipAddress =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      null;

    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "licenses" WHERE id = ${d.licenseId} FOR UPDATE`;

      const license = await tx.license.findUnique({
        where: { id: d.licenseId },
        include: {
          seats: {
            where: { releasedAt: null },
            select: { id: true, assetId: true, employeeId: true },
          },
        },
      });

      if (!license) {
        throw new AppError("Licencia no encontrada", 404, "NOT_FOUND");
      }

      const activeSeats = license.seats;
      const availableSeats = Math.max(0, license.seatsTotal - activeSeats.length);

      const seatedAssetIds = new Set<number>();
      const seatedEmployeeOnlyIds = new Set<number>();
      for (const s of activeSeats) {
        if (s.assetId != null) {
          seatedAssetIds.add(s.assetId);
        } else if (s.employeeId != null) {
          seatedEmployeeOnlyIds.add(s.employeeId);
        }
      }

      const fleetAssets = await tx.asset.findMany({
        where: { status: { not: "DADO_DE_BAJA" } },
        select: {
          id: true,
          assetCode: true,
          name: true,
          assignedEmployeeId: true,
          software: { select: { name: true } },
        },
        orderBy: { id: "asc" },
      });

      const allUnlicensed = fleetAssets.filter((a) => {
        if (seatedAssetIds.has(a.id)) return false;
        if (
          a.assignedEmployeeId != null &&
          seatedEmployeeOnlyIds.has(a.assignedEmployeeId)
        ) {
          return false;
        }
        return a.software.some((sw) => doesSoftwareMatchLicense(sw.name, license));
      });

      const candidates = requestedIds
        ? allUnlicensed.filter((a) => requestedIds.has(a.id))
        : allUnlicensed;

      const toAssign = candidates.slice(0, availableSeats);

      for (const asset of toAssign) {
        await tx.licenseSeat.create({
          data: {
            licenseId: license.id,
            assetId: asset.id,
            employeeId: asset.assignedEmployeeId ?? null,
            notes: "Vinculación automática por Agente v3 (conciliación de software)",
          },
        });
      }

      const assignedIdSet = new Set(toAssign.map((a) => a.id));
      const remainingUnlicensed = allUnlicensed.filter(
        (a) => !assignedIdSet.has(a.id)
      ).length;

      if (toAssign.length > 0) {
        await tx.auditLog.create({
          data: {
            userId: session.userId,
            userName: session.name,
            action: "SEAT_AUTO_RECONCILE",
            entity: "License",
            entityId: String(license.id),
            entityLabel: license.name,
            changes: {
              after: {
                assignedCount: toAssign.length,
                remainingUnlicensed,
                assetIds: toAssign.map((a) => a.id),
                assetCodes: toAssign.map((a) => a.assetCode),
              },
            },
            ip: ipAddress,
          },
        });
      }

      return {
        assignedCount: toAssign.length,
        remainingUnlicensed,
      };
    });

    if (result.assignedCount > 0) {
      await invalidateCache(DASHBOARD_CACHE_KEY);
    }

    return NextResponse.json(result);
  }
);
