import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@server/db/prisma";
import { DASHBOARD_CACHE_KEY, invalidateCache } from "@server/db/redis";
import { getClientIp } from "@server/security/audit";
import { AppError, requireIntParam, withApiHandler } from "@/server/http/api-handler";

const offboardBodySchema = z.object({
  notes: z.string().trim().max(2000).optional(),
});

export const POST = withApiHandler<{ params: Promise<{ id: string }> }>(
  { name: "employees.offboard", roles: ["ADMIN", "TECH"] },
  async ({ req, context, session }) => {
    const { id: rawId } = await context.params;
    const id = requireIntParam(rawId, "ID de empleado");

    let notes: string | undefined;
    const rawText = await req.text();
    if (rawText.trim().length > 0) {
      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(rawText);
      } catch {
        throw new AppError("Cuerpo JSON inválido", 400, "INVALID_JSON");
      }
      const parsed = offboardBodySchema.safeParse(parsedJson);
      if (!parsed.success) {
        throw new AppError(
          parsed.error.issues[0]?.message || "Datos inválidos",
          400,
          "VALIDATION_ERROR"
        );
      }
      notes = parsed.data.notes || undefined;
    }

    const now = new Date();
    const year = now.getFullYear();

    const result = await prisma.$transaction(
      async (tx) => {
        const employee = await tx.employee.findUnique({
          where: { id },
          include: {
            department: true,
            assignments: {
              where: { returnedDate: null },
              include: { asset: true },
            },
            assets: true,
            licenseSeats: {
              where: { releasedAt: null },
              include: { license: true },
            },
          },
        });

        if (!employee) {
          throw new AppError("Empleado no encontrado", 404, "NOT_FOUND");
        }

        // Close all open Assignments
        const tag = notes ? `[Paz y Salvo TI] ${notes}` : "[Paz y Salvo TI]";
        for (const asg of employee.assignments) {
          const updatedCondition = asg.conditionNotes
            ? `${asg.conditionNotes} | ${tag}`
            : tag;
          await tx.assignment.update({
            where: { id: asg.id },
            data: {
              returnedDate: now,
              conditionNotes: updatedCondition,
            },
          });
        }

        // Collect all affected assets (from open assignments + directly assigned)
        const returnedAssetsMap = new Map<
          number,
          {
            id: number;
            assetCode: string;
            name: string;
            brand: string | null;
            model: string | null;
            serialNumber: string | null;
            status: string;
          }
        >();

        for (const asg of employee.assignments) {
          returnedAssetsMap.set(asg.asset.id, asg.asset);
        }
        for (const asset of employee.assets) {
          returnedAssetsMap.set(asset.id, asset);
        }

        const returnedAssets = Array.from(returnedAssetsMap.values());
        const returnedAssetIds = returnedAssets.map((a) => a.id);

        if (returnedAssetIds.length > 0) {
          await tx.asset.updateMany({
            where: { id: { in: returnedAssetIds }, status: "OPERATIVO" },
            data: { assignedEmployeeId: null, status: "EN_ALMACEN" },
          });
          await tx.asset.updateMany({
            where: { id: { in: returnedAssetIds }, status: { not: "OPERATIVO" } },
            data: { assignedEmployeeId: null },
          });
        }

        // Release all active LicenseSeats held by employee
        const releasedSeats = employee.licenseSeats;
        if (releasedSeats.length > 0) {
          await tx.licenseSeat.updateMany({
            where: { employeeId: id, releasedAt: null },
            data: { releasedAt: now },
          });
        }

        // Flag shared VaultItems linked to returned assets for immediate password rotation
        let flaggedVaultCount = 0;
        let flaggedVaultTitles: string[] = [];
        if (returnedAssetIds.length > 0) {
          const vaultItems = await tx.vaultItem.findMany({
            where: {
              assetId: { in: returnedAssetIds },
              visibility: "COMPARTIDA",
            },
            select: { id: true, title: true },
          });
          flaggedVaultCount = vaultItems.length;
          flaggedVaultTitles = vaultItems.map((v) => v.title);

          if (vaultItems.length > 0) {
            await tx.vaultItem.updateMany({
              where: { id: { in: vaultItems.map((v) => v.id) } },
              data: {
                rotateEveryDays: 1,
                passwordChangedAt: new Date(0),
              },
            });
          }
        }

        // Mark employee as inactive / offboarded
        await tx.employee.update({
          where: { id },
          data: {
            active: false,
            offboardedAt: now,
          },
        });

        // Generate sequential PZS-YYYY-XXXX reportCode
        const prefix = `PZS-${year}-`;
        const existingPzs = await tx.report.findMany({
          where: { reportCode: { startsWith: prefix } },
          select: { reportCode: true },
        });
        let maxSeq = 0;
        for (const r of existingPzs) {
          const num = Number.parseInt(r.reportCode.slice(prefix.length), 10);
          if (Number.isFinite(num) && num > maxSeq) maxSeq = num;
        }
        const reportCode = `${prefix}${String(maxSeq + 1).padStart(4, "0")}`;

        const returnedAssetsCount = returnedAssets.length;
        const releasedSeatsCount = releasedSeats.length;
        const deptLabel = employee.department?.name || "Recursos Humanos";

        const summary =
          `Se certifica el proceso formal de desvinculación tecnológica (Paz y Salvo TI) del colaborador ` +
          `${employee.fullName}${employee.position ? ` (${employee.position})` : ""}, adscrito a ${deptLabel}. ` +
          `Se procesó la recepción en almacén de ${returnedAssetsCount} equipo(s) tecnológico(s), la liberación de ` +
          `${releasedSeatsCount} licencia(s) de software y el marcaje preventivo de ${flaggedVaultCount} credencial(es) ` +
          `compartida(s) para rotación inmediata.`;

        const assetLines =
          returnedAssets.length > 0
            ? returnedAssets
                .map(
                  (a, idx) =>
                    `  ${idx + 1}. [${a.assetCode}] ${a.name}` +
                    `${a.brand || a.model ? ` — ${[a.brand, a.model].filter(Boolean).join(" ")}` : ""}` +
                    ` · Serial: ${a.serialNumber || "S/N"} (reingresado a Almacén TI)`
                )
                .join("\n")
            : "  • Sin equipos físicos pendientes o asignados al momento del cierre.";

        const licenseLines =
          releasedSeats.length > 0
            ? releasedSeats
                .map(
                  (ls, idx) =>
                    `  ${idx + 1}. ${ls.license.name}${ls.license.vendor ? ` (${ls.license.vendor})` : ""} — Cupo liberado`
                )
                .join("\n")
            : "  • Sin licencias de software nominales activas al momento del cierre.";

        const vaultLines =
          flaggedVaultTitles.length > 0
            ? `  • Se marcaron ${flaggedVaultCount} credencial(es) compartida(s) vinculadas para cambio obligatorio inmediato: ${flaggedVaultTitles.join(", ")}.`
            : "  • No se detectaron credenciales compartidas vinculadas directamente a los activos devueltos.";

        const bodyContent = [
          "1. DATOS DEL COLABORADOR SALIENTE",
          `  • Nombre completo: ${employee.fullName}`,
          `  • Cargo: ${employee.position || "No especificado"}`,
          `  • Departamento / Área: ${deptLabel}`,
          `  • Correo registrado: ${employee.email || "No registrado"}`,
          `  • Fecha y hora de cierre TI: ${now.toISOString().slice(0, 16).replace("T", " ")} UTC`,
          "",
          `2. INVENTARIO DE EQUIPOS DEVUELTOS (${returnedAssetsCount})`,
          assetLines,
          "",
          `3. LICENCIAS DE SOFTWARE LIBERADAS (${releasedSeatsCount})`,
          licenseLines,
          "",
          "4. SEGURIDAD DE ACCESOS Y OBSERVACIONES",
          vaultLines,
          notes ? `  • Observaciones de recepción: ${notes}` : "  • Observaciones de recepción: Conformidad estándar sin novedades adicionales.",
        ].join("\n");

        const recommendations =
          flaggedVaultCount > 0
            ? "Ejecutar de inmediato la rotación de las contraseñas compartidas marcadas en la Bóveda de Credenciales y confirmar el bloqueo del buzón corporativo / VPN si aplica."
            : "Verificar cierre de buzón de correo corporativo, accesos VPN y respaldos de información institucional según política de Recursos Humanos y Seguridad TI.";

        const report = await tx.report.create({
          data: {
            reportCode,
            reportType: "PERSONALIZADO",
            title: `Acta de Paz y Salvo TI — ${employee.fullName}`,
            recipient: deptLabel,
            periodFrom: employee.createdAt,
            periodTo: now,
            summary,
            bodyContent,
            recommendations,
            authorId: session.userId,
            metricsSnapshot: {
              kind: "PAZ_Y_SALVO",
              employeeId: employee.id,
              employeeName: employee.fullName,
              employeePosition: employee.position,
              department: employee.department?.name || null,
              returnedAssetsCount,
              releasedSeatsCount,
              flaggedVaultCount,
            },
          },
        });

        await tx.auditLog.create({
          data: {
            userId: session.userId,
            userName: session.name,
            action: "EMPLOYEE_OFFBOARD",
            entity: "Employee",
            entityId: String(employee.id),
            entityLabel: employee.fullName,
            changes: {
              active: { antes: employee.active, despues: false },
              returnedAssetsCount,
              releasedSeatsCount,
              flaggedVaultCount,
              reportCode: report.reportCode,
              notes: notes || null,
            },
            ip: getClientIp(req),
          },
        });

        return {
          reportId: report.id,
          reportCode: report.reportCode,
          returnedAssetsCount,
          releasedSeatsCount,
          flaggedVaultCount,
        };
      },
      { timeout: 30_000 }
    );

    await invalidateCache(DASHBOARD_CACHE_KEY, "catalog:departments");

    return NextResponse.json(result);
  }
);
