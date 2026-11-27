import { PrismaClient, LicenseType } from "@prisma/client";
import { encryptSecret } from "../../src/lib/crypto";
import { DEFAULT_NOTIFY_EVENTS } from "../../src/lib/settings";

const prisma = new PrismaClient();

function mapLicenseType(raw?: string | null): LicenseType {
  const s = (raw || "").toLowerCase();
  if (s.includes("perp")) return "PERPETUA";
  if (s.includes("oem")) return "OEM";
  if (s.includes("vol")) return "VOLUMEN";
  if (s.includes("grat") || s.includes("open") || s.includes("libre")) return "GRATUITA";
  return "SUSCRIPCION";
}

async function main() {
  console.log("[Fase 2] Iniciando migración y datos iniciales...");

  // 1. Almacenes iniciales acordados con el usuario
  const initialLocations = [
    { name: "Oficina Tecnología", details: "Almacén y estantería principal del área de TI" },
    { name: "Sala de Servidores", details: "Gaveta / armario de repuestos críticos en cuarto de servidores" },
  ];
  for (const loc of initialLocations) {
    await prisma.stockLocation.upsert({
      where: { name: loc.name },
      update: {},
      create: loc,
    });
  }

  // 2. Carpetas iniciales de Bóveda
  const vaultFolders = [
    { name: "Equipos de Red y Routers", icon: "Network", sortOrder: 1 },
    { name: "Servidores y Virtualización", icon: "Server", sortOrder: 2 },
    { name: "Redes Wi-Fi", icon: "Wifi", sortOrder: 3 },
    { name: "Cuentas Cloud y Correo", icon: "Cloud", sortOrder: 4 },
    { name: "Impresoras, Cámaras y Telefonía", icon: "Printer", sortOrder: 5 },
    { name: "Otros Accesos y Notas Seguras", icon: "KeyRound", sortOrder: 6 },
  ];
  for (const vf of vaultFolders) {
    await prisma.vaultFolder.upsert({
      where: { name: vf.name },
      update: {},
      create: vf,
    });
  }

  // 3. Configuración financiera (USD + Bs) y nuevos eventos de notificación
  await prisma.setting.upsert({
    where: { key: "finance.config" },
    update: {},
    create: {
      key: "finance.config",
      value: JSON.stringify({
        localCurrency: "Bs",
        exchangeRate: 50, // Bs por 1 USD (editable en Configuración)
      }),
      encrypted: false,
    },
  });

  const existingNotify = await prisma.setting.findUnique({
    where: { key: "notify.events" },
  });
  const mergedEvents = {
    ...DEFAULT_NOTIFY_EVENTS,
    RENEWAL_DUE: true,
    CONTRACT_NOTICE: true,
    STOCK_LOW: true,
    LICENSE_OVERUSE: true,
    PASSWORD_ROTATION: true,
    ...(existingNotify ? JSON.parse(existingNotify.value) : {}),
  };
  await prisma.setting.upsert({
    where: { key: "notify.events" },
    update: { value: JSON.stringify(mergedEvents) },
    create: { key: "notify.events", value: JSON.stringify(mergedEvents), encrypted: false },
  });

  // 4. Migrar proveedores en texto libre (assets.supplier) al directorio Supplier
  const assetsWithSupplier = await prisma.asset.findMany({
    where: { supplier: { not: null } },
    select: { id: true, supplier: true, supplierId: true },
  });

  for (const a of assetsWithSupplier) {
    const supName = a.supplier?.trim();
    if (!supName) continue;
    const sup = await prisma.supplier.upsert({
      where: { name: supName },
      update: {},
      create: {
        name: supName,
        category: "Hardware / Equipos",
        notes: "Proveedor migrado automáticamente desde el inventario inicial.",
      },
    });
    if (!a.supplierId) {
      await prisma.asset.update({
        where: { id: a.id },
        data: { supplierId: sup.id },
      });
    }
  }

  // 5. Migrar AssetSoftware existente a Licencias centrales + Puestos (idempotente)
  const flag = await prisma.setting.findUnique({
    where: { key: "migration.fase2.software_to_licenses" },
  });

  if (!flag) {
    const swRows = await prisma.assetSoftware.findMany({
      orderBy: { id: "asc" },
    });

    const groups = new Map<string, typeof swRows>();
    for (const row of swRows) {
      const key = `${row.name.trim()}||${(row.licenseType || "Suscripción").trim()}`;
      const list = groups.get(key) || [];
      list.push(row);
      groups.set(key, list);
    }

    for (const [, rows] of groups) {
      const first = rows[0];
      const expiries = rows
        .map((r) => r.expiryDate)
        .filter((d): d is Date => Boolean(d))
        .sort((a, b) => a.getTime() - b.getTime());
      const firstKey = rows.find((r) => r.licenseKey && r.licenseKey.trim())?.licenseKey;

      const createdLic = await prisma.license.create({
        data: {
          name: first.version ? `${first.name} (${first.version})` : first.name,
          vendor: first.name.split(" ")[0] || null,
          licenseType: mapLicenseType(first.licenseType),
          seatsTotal: Math.max(1, rows.length),
          licenseKeyEnc: firstKey ? encryptSecret(firstKey.trim()) : null,
          expiryDate: expiries[0] || null,
          currency: "USD",
          billingCycle: "ANUAL",
          notes: "Licencia migrada automáticamente desde las fichas de equipo.",
        },
      });

      for (const r of rows) {
        await prisma.licenseSeat.create({
          data: {
            licenseId: createdLic.id,
            assetId: r.assetId,
            notes: r.notes || "Migrado desde software del equipo",
          },
        });
      }
    }

    await prisma.setting.create({
      data: {
        key: "migration.fase2.software_to_licenses",
        value: new Date().toISOString(),
        encrypted: false,
      },
    });
    console.log(`[Fase 2] Migradas ${groups.size} licencias desde AssetSoftware.`);
  }

  console.log("[Fase 2] Migración y datos iniciales completados con éxito.");
}

main()
  .catch((err) => {
    console.error("[Fase 2] Error en migración:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
