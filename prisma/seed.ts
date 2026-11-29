import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { DEFAULT_NOTIFY_EVENTS } from "@server/config/settings";
import { ensureAgentToken } from "@server/services/agent";
import { detectLocalServerSubnets, parseCidr24 } from "@server/services/ipam";

const envPath = path.join(process.cwd(), ".env");
if (fs.existsSync(envPath) && typeof process.loadEnvFile === "function") {
  process.loadEnvFile(envPath);
}

const prisma = new PrismaClient();

async function main() {
  console.log("[Seed] Inicializando datos base de IDI-IT...");

  // 1. Usuarios iniciales por rol
  const [adminPassword, techPassword, viewerPassword] = await Promise.all([
    bcrypt.hash("Admin123!", 10),
    bcrypt.hash("Tecnico123!", 10),
    bcrypt.hash("Jefe123!", 10),
  ]);

  const admin = await prisma.user.upsert({
    where: { email: "admin@idi-it.local" },
    update: {},
    create: {
      name: "Administrador IT",
      email: "admin@idi-it.local",
      passwordHash: adminPassword,
      role: "ADMIN",
      active: true,
    },
  });

  const tech = await prisma.user.upsert({
    where: { email: "tecnico@idi-it.local" },
    update: {},
    create: {
      name: "Técnico de Soporte",
      email: "tecnico@idi-it.local",
      passwordHash: techPassword,
      role: "TECH",
      active: true,
    },
  });

  await prisma.user.upsert({
    where: { email: "jefatura@idi-it.local" },
    update: {},
    create: {
      name: "Jefatura (Consulta)",
      email: "jefatura@idi-it.local",
      passwordHash: viewerPassword,
      role: "VIEWER",
      active: true,
    },
  });

  // 2. Departamentos base
  const deptDefs = [
    { name: "Tecnología (TI)", location: "Piso 1 - Cuarto de Sistemas" },
    { name: "Administración y Finanzas", location: "Piso 2 - Ala Norte" },
    { name: "Gerencia General", location: "Piso 3 - Dirección" },
    { name: "Operaciones y Atención", location: "Piso 1 - Recepción" },
  ];

  const departments = [];
  for (const d of deptDefs) {
    const dep = await prisma.department.upsert({
      where: { name: d.name },
      update: {},
      create: d,
    });
    departments.push(dep);
  }

  // 3. Almacenes iniciales de Stock
  const initialLocations = [
    {
      name: "Oficina Tecnología",
      details: "Almacén y estantería principal del área de TI",
    },
    {
      name: "Sala de Servidores",
      details: "Armario de repuestos críticos en cuarto de servidores",
    },
  ];
  for (const loc of initialLocations) {
    await prisma.stockLocation.upsert({
      where: { name: loc.name },
      update: {},
      create: loc,
    });
  }

  // 4. Carpetas base de Bóveda de Credenciales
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

  // 5. Políticas SLA por defecto
  const defaultSla = [
    {
      priority: "CRITICA" as const,
      responseMinutes: 30,
      resolutionMinutes: 240,
      businessHoursOnly: false,
    },
    {
      priority: "ALTA" as const,
      responseMinutes: 120,
      resolutionMinutes: 480,
      businessHoursOnly: true,
    },
    {
      priority: "MEDIA" as const,
      responseMinutes: 240,
      resolutionMinutes: 1080,
      businessHoursOnly: true,
    },
    {
      priority: "BAJA" as const,
      responseMinutes: 540,
      resolutionMinutes: 2700,
      businessHoursOnly: true,
    },
  ];
  for (const policy of defaultSla) {
    await prisma.slaPolicy.upsert({
      where: { priority: policy.priority },
      update: {},
      create: policy,
    });
  }

  // 6. Configuración inicial del sistema y los 19 eventos de notificación
  const defaultSettings: { key: string; value: string }[] = [
    {
      key: "business.hours",
      value: JSON.stringify({
        days: [1, 2, 3, 4, 5],
        startHour: 8,
        endHour: 17,
        holidays: [],
      }),
    },
    {
      key: "quiet.hours",
      value: JSON.stringify({ enabled: true, startHour: 22, endHour: 7 }),
    },
    {
      key: "monitor.config",
      value: JSON.stringify({
        intervalSec: 60,
        failThreshold: 3,
        autoTicketCritical: true,
      }),
    },
    {
      key: "finance.config",
      value: JSON.stringify({
        localCurrency: "Bs",
        exchangeRate: 50,
      }),
    },
    {
      key: "notify.events",
      value: JSON.stringify(DEFAULT_NOTIFY_EVENTS),
    },
  ];
  for (const s of defaultSettings) {
    await prisma.setting.upsert({
      where: { key: s.key },
      update: {},
      create: { key: s.key, value: s.value, encrypted: false },
    });
  }

  // 7. Token inicial del Agente Windows
  await ensureAgentToken();

  // 8. Datos demostrativos iniciales (solo si la base está vacía)
  const existingEmployees = await prisma.employee.count();
  let empMariaId: number | null = null;
  let empCarlosId: number | null = null;

  if (existingEmployees === 0) {
    const empMaria = await prisma.employee.create({
      data: {
        fullName: "María González",
        position: "Analista Contable",
        email: "maria.gonzalez@empresa.local",
        phone: "555-0101",
        departmentId: departments[1].id,
      },
    });
    const empCarlos = await prisma.employee.create({
      data: {
        fullName: "Carlos Rodríguez",
        position: "Coordinador de Operaciones",
        email: "carlos.rodriguez@empresa.local",
        phone: "555-0102",
        departmentId: departments[3].id,
      },
    });
    empMariaId = empMaria.id;
    empCarlosId = empCarlos.id;
  }

  const existingAssets = await prisma.asset.count();
  if (existingAssets === 0) {
    const now = new Date();
    const in10Days = new Date(now.getTime() + 10 * 24 * 60 * 60 * 1000);
    const in20Days = new Date(now.getTime() + 20 * 24 * 60 * 60 * 1000);
    const in180Days = new Date(now.getTime() + 180 * 24 * 60 * 60 * 1000);

    const swCore = await prisma.asset.create({
      data: {
        assetCode: "IT-RED-001",
        name: "Switch Core 24 Puertos PoE",
        category: "RED",
        subcategory: "Switch Administrable",
        brand: "Ubiquiti",
        model: "UniFi USW-24-PoE",
        serialNumber: "UBNT-SW24-7781",
        status: "OPERATIVO",
        location: "Rack Principal - U1",
        departmentId: departments[0].id,
        monitorEnabled: true,
        monitorHost: "192.168.1.2",
        monitorMethod: "PING",
        isCritical: true,
        specs: {
          ipAddress: "192.168.1.2",
          macAddress: "74:AC:B9:11:44:02",
          ports: "24 RJ45 PoE + 2 SFP",
          vlan: "VLAN 10 (Datos), VLAN 20 (Voz IP)",
        },
      },
    });

    const pc1 = await prisma.asset.create({
      data: {
        assetCode: "IT-PC-001",
        name: "Laptop Dell Latitude 5440",
        category: "COMPUTADORA",
        subcategory: "Laptop",
        brand: "Dell",
        model: "Latitude 5440",
        serialNumber: "DL-5440-98231A",
        status: "OPERATIVO",
        location: "Piso 2 - Escritorio 4",
        departmentId: departments[1].id,
        assignedEmployeeId: empMariaId,
        parentAssetId: swCore.id,
        purchaseDate: new Date("2025-03-15"),
        warrantyExpiry: in20Days,
        supplier: "CompuCentro S.A.",
        purchaseCost: 1150.0,
        specs: {
          cpu: "Intel Core i7-1355U",
          ram: "16 GB DDR4",
          storage: "512 GB NVMe SSD",
          os: "Windows 11 Pro",
          osLicense: "OEM Digital",
          ipAddress: "192.168.1.45",
          macAddress: "A4:5E:60:C1:22:10",
        },
        notes: "Equipo asignado para contabilidad y ERP.",
      },
    });

    await prisma.assetSoftware.createMany({
      data: [
        {
          assetId: pc1.id,
          name: "Microsoft 365 Business",
          version: "2024",
          licenseType: "Suscripción",
          expiryDate: in180Days,
        },
        {
          assetId: pc1.id,
          name: "ESET Endpoint Security",
          version: "11.1",
          licenseType: "Suscripción",
          expiryDate: in180Days,
        },
      ],
    });

    const srv1 = await prisma.asset.create({
      data: {
        assetCode: "IT-SRV-001",
        name: "Servidor Principal de Archivos y ERP",
        category: "SERVIDOR",
        subcategory: "Servidor Rack",
        brand: "HPE",
        model: "ProLiant DL380 Gen10",
        serialNumber: "HPE-DL380-44109",
        status: "OPERATIVO",
        location: "Rack Principal - U4",
        departmentId: departments[0].id,
        parentAssetId: swCore.id,
        purchaseDate: new Date("2024-08-10"),
        warrantyExpiry: in180Days,
        supplier: "InfraTech Soluciones",
        purchaseCost: 4800.0,
        monitorEnabled: true,
        monitorHost: "192.168.1.10",
        monitorMethod: "PING",
        isCritical: true,
        specs: {
          cpu: "2x Intel Xeon Silver 4214",
          ram: "64 GB ECC DDR4",
          storage: "4x 2TB SAS RAID-10",
          os: "Ubuntu Server 24.04 LTS",
          ipAddress: "192.168.1.10",
          macAddress: "3C:D9:2B:00:88:AA",
        },
      },
    });

    await prisma.asset.create({
      data: {
        assetCode: "IT-TEL-001",
        name: "Teléfono IP Recepción",
        category: "TELEFONIA_IP",
        subcategory: "Teléfono IP de Escritorio",
        brand: "Yealink",
        model: "SIP-T33G",
        serialNumber: "YL-T33G-55412",
        status: "OPERATIVO",
        location: "Piso 1 - Recepción",
        departmentId: departments[3].id,
        assignedEmployeeId: empCarlosId,
        parentAssetId: swCore.id,
        specs: {
          extension: "Ext. 101",
          ipAddress: "192.168.20.15",
          macAddress: "80:5E:C0:99:12:34",
          pbxServer: "192.168.20.5 (Issabel PBX)",
        },
      },
    });

    await prisma.asset.create({
      data: {
        assetCode: "IT-PER-001",
        name: "Monitor Dell 24 pulgadas FHD",
        category: "PERIFERICO",
        subcategory: "Monitor",
        brand: "Dell",
        model: "P2422H",
        serialNumber: "DL-MON-22190",
        status: "OPERATIVO",
        location: "Piso 2 - Escritorio 4",
        departmentId: departments[1].id,
        assignedEmployeeId: empMariaId,
        specs: {
          screenSize: "24 pulgadas IPS Full HD",
          connection: "HDMI / DisplayPort",
        },
      },
    });

    await prisma.asset.create({
      data: {
        assetCode: "IT-PER-002",
        name: "Kit Teclado y Ratón Inalámbrico",
        category: "PERIFERICO",
        subcategory: "Ratón / Teclado",
        brand: "Logitech",
        model: "MK295 Silent",
        serialNumber: "LOG-MK295-8812",
        status: "EN_ALMACEN",
        location: "Almacén TI - Estante B",
        departmentId: departments[0].id,
        specs: {
          connection: "USB Receptor 2.4GHz",
        },
      },
    });

    if (empMariaId) {
      await prisma.assignment.create({
        data: {
          actaNumber: "ACTA-2026-001",
          assetId: pc1.id,
          employeeId: empMariaId,
          assignedByUserId: admin.id,
          assignedDate: new Date("2025-03-20"),
          conditionNotes: "Entregado nuevo con cargador original y maletín.",
        },
      });
    }

    await prisma.maintenance.create({
      data: {
        assetId: srv1.id,
        technicianId: tech.id,
        type: "PREVENTIVO",
        status: "PROGRAMADO",
        scheduledDate: in10Days,
        nextDueDate: in10Days,
        description:
          "Limpieza interna de ventiladores, verificación de discos RAID y prueba de respaldos.",
      },
    });

    await prisma.ticket.create({
      data: {
        ticketCode: "TKT-0001",
        assetId: pc1.id,
        reporterName: "María González",
        departmentName: "Administración y Finanzas",
        title: "Lentitud al abrir hojas grandes de Excel",
        description:
          "Al abrir reportes mensuales el equipo tarda varios segundos y se calienta.",
        priority: "MEDIA",
        status: "ABIERTO",
        assignedToId: tech.id,
      },
    });

    await prisma.report.create({
      data: {
        reportCode: "INF-2026-001",
        title: "Informe Mensual de Estado de Infraestructura TI",
        recipient: "Gerencia General",
        reportType: "EJECUTIVO",
        periodFrom: new Date("2026-11-01"),
        periodTo: new Date("2026-11-30"),
        summary:
          "El 100% de los servicios críticos (Servidor Principal, Red Core y Telefonía IP) operaron sin interrupciones mayores durante el mes.",
        bodyContent:
          "Durante este período se inventariaron los activos principales de cómputo, red, periféricos y telefonía IP. Se programó el mantenimiento preventivo del servidor HPE DL380 y se atiende un ticket de rendimiento en el área de Administración.",
        recommendations:
          "1. Aprobar la renovación de garantía de la Laptop IT-PC-001 próxima a vencer.\n2. Mantener un stock mínimo de 3 kits de teclado/ratón en almacén.",
        metricsSnapshot: {
          totalAssets: 6,
          operationalAssets: 5,
          openTickets: 1,
          pendingMaintenances: 1,
        },
        authorId: admin.id,
      },
    });
  }

  // 9. Autodetección de subredes locales y de inventario
  for (const net of detectLocalServerSubnets()) {
    await prisma.subnet.upsert({
      where: { cidr_site: { cidr: net.cidr, site: "Principal" } },
      update: {},
      create: {
        name: net.name,
        cidr: net.cidr,
        site: "Principal",
        gateway: net.gateway,
        location: "Oficina Principal (Auto-detectada)",
      },
    });
  }

  for (const cidr of ["192.168.1.0/24", "192.168.20.0/24"]) {
    const parsed = parseCidr24(cidr);
    if (!parsed) continue;
    await prisma.subnet.upsert({
      where: { cidr_site: { cidr, site: "Principal" } },
      update: {},
      create: {
        name:
          cidr === "192.168.20.0/24"
            ? "Red Telefonía IP (20.x)"
            : "Red Corporativa Datos (1.x)",
        cidr,
        site: "Principal",
        gateway: `${parsed.prefix}.1`,
        vlanId: cidr === "192.168.20.0/24" ? 20 : 10,
      },
    });
  }

  // 10. Guías iniciales de la Base de Conocimiento
  const kbCount = await prisma.kbArticle.count();
  if (kbCount === 0) {
    await prisma.kbArticle.createMany({
      data: [
        {
          slug: "impresora-en-red-no-imprime-cola-atascada",
          title: "Impresora en red no imprime o documentos quedan en cola",
          category: "Impresoras y Escáneres",
          tags: ["impresora", "spooler", "cola", "red"],
          problem:
            "El usuario envía documentos a imprimir y no sale nada; en Windows aparecen en estado 'Imprimiendo' o 'Error'.",
          solution:
            "1. Verifica en Monitoreo de Red que la IP de la impresora responda ping.\n" +
            "2. En la PC afectada, abre CMD como Administrador y ejecuta:\n" +
            "   net stop spooler\n" +
            "   del /Q /F %systemroot%\\System32\\spool\\PRINTERS\\*.*\n" +
            "   net start spooler\n" +
            "3. Si la impresora cambió de IP por DHCP, entra a Mapa de Red (IPAM) y resérvale una IP fija.",
          authorId: admin.id,
          pinned: true,
        },
        {
          slug: "pc-windows-lenta-o-disco-casi-lleno",
          title: "PC Windows lenta o alerta de disco con menos de 10% libre",
          category: "Windows y Escritorio",
          tags: ["lentitud", "disco", "espacio", "excel", "reinicio"],
          problem:
            "El equipo tarda mucho en abrir programas o el Agente IDI-IT envía alerta de unidad C: con menos de 10% libre.",
          solution:
            "1. Revisa en la ficha del equipo cuántos días lleva encendido sin reiniciar.\n" +
            "2. Ejecuta Liberador de espacio (cleanmgr) como Administrador.\n" +
            "3. Verifica si el disco es HDD mecánico al 100% de uso y programa cambio a SSD NVMe desde Stock.",
          authorId: admin.id,
          pinned: true,
        },
        {
          slug: "telefono-ip-sin-servicio-o-no-registra",
          title: "Teléfono IP muestra 'Sin Servicio' o 'Sin Cuenta'",
          category: "Telefonía IP",
          tags: ["telefono", "voip", "sip", "pbx", "extension"],
          problem:
            "El teléfono de escritorio enciende pero no da tono ni recibe llamadas internas.",
          solution:
            "1. Presiona OK en el teléfono para ver qué IP tomó.\n" +
            "2. Si muestra 0.0.0.0, revisa el cable de red o el puerto PoE en el Switch.\n" +
            "3. Verifica la VLAN de voz y que la Central PBX responda en Monitoreo.",
          authorId: admin.id,
          pinned: false,
        },
      ],
    });
  }

  console.log("[Seed] Semilla unificada completada con éxito.");
}

main()
  .catch((e) => {
    console.error("[Seed] Error al sembrar la base de datos:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
