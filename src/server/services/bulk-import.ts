import { z } from "zod";
import type { AssetCategory, AssetStatus, Prisma, StockCategory } from "@prisma/client";
import type { SessionPayload } from "@server/security/auth";

export type BulkImportEntity = "assets" | "employees" | "stock";

export interface BulkImportError {
  row: number;
  field?: string;
  message: string;
}

export interface ValidatedAssetRow {
  name: string;
  assetCode: string | null;
  category: AssetCategory;
  subcategory: string;
  brand: string | null;
  model: string | null;
  serialNumber: string | null;
  status: AssetStatus;
  location: string | null;
  department: string | null;
  supplier: string | null;
  purchaseCost: number | null;
  currency: "USD" | "BS";
  ipAddress: string | null;
}

export interface ValidatedEmployeeRow {
  fullName: string;
  position: string | null;
  email: string | null;
  phone: string | null;
  department: string | null;
  location: string | null;
}

export interface ValidatedStockRow {
  name: string;
  sku: string | null;
  category: StockCategory;
  unit: string;
  minStock: number;
  unitCost: number | null;
  currency: "USD" | "BS";
  initialQuantity: number;
  warehouse: string;
}

export type ValidatedRowMap = {
  assets: ValidatedAssetRow;
  employees: ValidatedEmployeeRow;
  stock: ValidatedStockRow;
};

export const MAX_BULK_IMPORT_ROWS = 500;

const ASSET_CATEGORY_VALUES: readonly AssetCategory[] = [
  "COMPUTADORA",
  "SERVIDOR",
  "RED",
  "PERIFERICO",
  "TELEFONIA_IP",
  "OTRO",
];

const ASSET_CATEGORY_ALIASES: Record<string, AssetCategory> = {
  COMPUTADORA: "COMPUTADORA",
  COMPUTADORAS: "COMPUTADORA",
  PC: "COMPUTADORA",
  LAPTOP: "COMPUTADORA",
  PORTATIL: "COMPUTADORA",
  DESKTOP: "COMPUTADORA",
  SERVIDOR: "SERVIDOR",
  SERVIDORES: "SERVIDOR",
  SERVER: "SERVIDOR",
  RED: "RED",
  REDES: "RED",
  NETWORK: "RED",
  SWITCH: "RED",
  ROUTER: "RED",
  PERIFERICO: "PERIFERICO",
  PERIFERICOS: "PERIFERICO",
  IMPRESORA: "PERIFERICO",
  MONITOR: "PERIFERICO",
  TELEFONIAIP: "TELEFONIA_IP",
  TELEFONIA_IP: "TELEFONIA_IP",
  TELEFONOIP: "TELEFONIA_IP",
  VOIP: "TELEFONIA_IP",
  OTRO: "OTRO",
  OTROS: "OTRO",
  OTHER: "OTRO",
};

const ASSET_STATUS_ALIASES: Record<string, AssetStatus> = {
  OPERATIVO: "OPERATIVO",
  ACTIVO: "OPERATIVO",
  ACTIVE: "OPERATIVO",
  ENMANTENIMIENTO: "EN_MANTENIMIENTO",
  EN_MANTENIMIENTO: "EN_MANTENIMIENTO",
  MANTENIMIENTO: "EN_MANTENIMIENTO",
  ENALMACEN: "EN_ALMACEN",
  EN_ALMACEN: "EN_ALMACEN",
  ALMACEN: "EN_ALMACEN",
  DANADO: "DANADO",
  AVERIADO: "DANADO",
  DADODEBAJA: "DADO_DE_BAJA",
  DADO_DE_BAJA: "DADO_DE_BAJA",
  BAJA: "DADO_DE_BAJA",
};

const STOCK_CATEGORY_ALIASES: Record<string, StockCategory> = {
  TONERTINTA: "TONER_TINTA",
  TONER_TINTA: "TONER_TINTA",
  TONER: "TONER_TINTA",
  TINTA: "TONER_TINTA",
  CABLE: "CABLE",
  CABLES: "CABLE",
  ALMACENAMIENTO: "ALMACENAMIENTO",
  DISCO: "ALMACENAMIENTO",
  SSD: "ALMACENAMIENTO",
  MEMORIA: "MEMORIA",
  RAM: "MEMORIA",
  PERIFERICO: "PERIFERICO",
  PERIFERICOS: "PERIFERICO",
  REPUESTO: "REPUESTO",
  REPUESTOS: "REPUESTO",
  RED: "RED",
  REDES: "RED",
  ENERGIA: "ENERGIA",
  BATERIA: "ENERGIA",
  UPS: "ENERGIA",
  OTRO: "OTRO",
  OTROS: "OTRO",
};

const ASSET_CODE_PREFIX: Record<AssetCategory, string> = {
  COMPUTADORA: "CPU",
  SERVIDOR: "SRV",
  RED: "RED",
  PERIFERICO: "PER",
  TELEFONIA_IP: "TEL",
  OTRO: "EQP",
};

const STOCK_SKU_PREFIX: Record<StockCategory, string> = {
  TONER_TINTA: "STK-TON",
  CABLE: "STK-CAB",
  ALMACENAMIENTO: "STK-ALM",
  MEMORIA: "STK-MEM",
  PERIFERICO: "STK-PER",
  REPUESTO: "STK-REP",
  RED: "STK-RED",
  ENERGIA: "STK-ENE",
  OTRO: "STK-OTR",
};

function normalizeKey(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function normalizeEnumToken(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");
}

function buildNormalizedRowLookup(row: Record<string, unknown>): Map<string, unknown> {
  const map = new Map<string, unknown>();
  for (const [k, v] of Object.entries(row)) {
    const nk = normalizeKey(k);
    if (nk && !map.has(nk)) {
      map.set(nk, v);
    }
  }
  return map;
}

function pickField(lookup: Map<string, unknown>, aliases: string[]): unknown {
  for (const alias of aliases) {
    const val = lookup.get(normalizeKey(alias));
    if (val !== undefined && val !== null && String(val).trim() !== "") {
      return val;
    }
  }
  return undefined;
}

function toCleanString(val: unknown): string | null {
  if (val === undefined || val === null) return null;
  const s = String(val).trim();
  return s.length > 0 ? s : null;
}

function parseOptionalNumber(
  val: unknown,
  fieldLabel: string
): { ok: true; value: number | null } | { ok: false; message: string } {
  if (val === undefined || val === null || String(val).trim() === "") {
    return { ok: true, value: null };
  }
  if (typeof val === "number") {
    if (!Number.isFinite(val) || val < 0) {
      return { ok: false, message: `${fieldLabel} debe ser un número mayor o igual a 0` };
    }
    return { ok: true, value: val };
  }
  const cleaned = String(val).trim().replace(/,/g, "");
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0) {
    return { ok: false, message: `${fieldLabel} inválido ("${String(val)}")` };
  }
  return { ok: true, value: num };
}

function parseNonNegativeInt(
  val: unknown,
  defaultVal: number,
  fieldLabel: string
): { ok: true; value: number } | { ok: false; message: string } {
  if (val === undefined || val === null || String(val).trim() === "") {
    return { ok: true, value: defaultVal };
  }
  const parsed = parseOptionalNumber(val, fieldLabel);
  if (!parsed.ok) return parsed;
  const num = parsed.value ?? defaultVal;
  if (!Number.isInteger(num) || num < 0) {
    return { ok: false, message: `${fieldLabel} debe ser un entero mayor o igual a 0` };
  }
  return { ok: true, value: num };
}

function parseCurrency(
  val: unknown
): { ok: true; value: "USD" | "BS" } | { ok: false; message: string } {
  const s = toCleanString(val);
  if (!s) return { ok: true, value: "USD" };
  const upper = s.toUpperCase().replace(/\./g, "");
  if (upper === "USD" || upper === "$") return { ok: true, value: "USD" };
  if (upper === "BS" || upper === "BOB" || upper === "VES") return { ok: true, value: "BS" };
  return { ok: false, message: `Moneda inválida "${s}" (use USD o BS)` };
}

const assetRowSchema = z.object({
  name: z.string().trim().min(1, "El nombre del equipo es obligatorio").max(180),
  assetCode: z.string().trim().max(60).nullable(),
  category: z.enum(["COMPUTADORA", "SERVIDOR", "RED", "PERIFERICO", "TELEFONIA_IP", "OTRO"]),
  subcategory: z.string().trim().min(1).max(100),
  brand: z.string().trim().max(100).nullable(),
  model: z.string().trim().max(120).nullable(),
  serialNumber: z.string().trim().max(120).nullable(),
  status: z.enum(["OPERATIVO", "EN_MANTENIMIENTO", "EN_ALMACEN", "DANADO", "DADO_DE_BAJA"]),
  location: z.string().trim().max(160).nullable(),
  department: z.string().trim().max(120).nullable(),
  supplier: z.string().trim().max(140).nullable(),
  purchaseCost: z.number().nonnegative().nullable(),
  currency: z.enum(["USD", "BS"]),
  ipAddress: z.string().trim().max(80).nullable(),
});

const employeeRowSchema = z.object({
  fullName: z.string().trim().min(2, "El nombre completo es obligatorio").max(160),
  position: z.string().trim().max(120).nullable(),
  email: z.string().trim().email("Correo electrónico inválido").max(160).nullable(),
  phone: z.string().trim().max(50).nullable(),
  department: z.string().trim().max(120).nullable(),
  location: z.string().trim().max(160).nullable(),
});

const stockRowSchema = z.object({
  name: z.string().trim().min(1, "El nombre del artículo es obligatorio").max(180),
  sku: z.string().trim().max(60).nullable(),
  category: z.enum([
    "TONER_TINTA",
    "CABLE",
    "ALMACENAMIENTO",
    "MEMORIA",
    "PERIFERICO",
    "REPUESTO",
    "RED",
    "ENERGIA",
    "OTRO",
  ]),
  unit: z.string().trim().min(1).max(40),
  minStock: z.number().int().nonnegative(),
  unitCost: z.number().nonnegative().nullable(),
  currency: z.enum(["USD", "BS"]),
  initialQuantity: z.number().int().nonnegative(),
  warehouse: z.string().trim().min(1).max(120),
});

export function validateBulkImportRows<E extends BulkImportEntity>(
  entity: E,
  rawRows: Record<string, unknown>[]
): {
  validRows: ValidatedRowMap[E][];
  errors: BulkImportError[];
} {
  if (!Array.isArray(rawRows)) {
    return {
      validRows: [],
      errors: [{ row: 0, field: "rows", message: "El formato de filas es inválido." }],
    };
  }

  if (rawRows.length > MAX_BULK_IMPORT_ROWS) {
    return {
      validRows: [],
      errors: [
        {
          row: 0,
          field: "rows",
          message: `El lote supera el límite máximo de ${MAX_BULK_IMPORT_ROWS} filas (recibidas: ${rawRows.length}).`,
        },
      ],
    };
  }

  const validRows: ValidatedRowMap[E][] = [];
  const errors: BulkImportError[] = [];
  const seenCodes = new Set<string>();

  rawRows.forEach((raw, idx) => {
    const rowNum = idx + 2; // Excel row number (header = 1)
    if (!raw || typeof raw !== "object") {
      errors.push({ row: rowNum, message: "Fila vacía o con formato inválido." });
      return;
    }

    const lookup = buildNormalizedRowLookup(raw);

    if (entity === "assets") {
      const name = toCleanString(pickField(lookup, ["nombre", "name", "equipo", "activo"])) ?? "";
      const rawCode = toCleanString(
        pickField(lookup, ["codigo", "assetCode", "code", "etiqueta", "tag"])
      );
      const assetCode = rawCode ? rawCode.toUpperCase() : null;

      if (assetCode) {
        if (seenCodes.has(assetCode)) {
          errors.push({
            row: rowNum,
            field: "assetCode",
            message: `Código de equipo duplicado en el archivo: "${assetCode}"`,
          });
          return;
        }
      }

      const rawCat = toCleanString(pickField(lookup, ["categoria", "category", "tipo"]));
      let category: AssetCategory = "COMPUTADORA";
      if (rawCat) {
        const token = normalizeEnumToken(rawCat);
        const mapped = ASSET_CATEGORY_ALIASES[token] ?? ASSET_CATEGORY_ALIASES[token.replace(/_/g, "")];
        if (!mapped) {
          errors.push({
            row: rowNum,
            field: "category",
            message: `Categoría inválida "${rawCat}". Valores válidos: ${ASSET_CATEGORY_VALUES.join(", ")}`,
          });
          return;
        }
        category = mapped;
      }

      const rawStatus = toCleanString(pickField(lookup, ["estado", "status"]));
      let status: AssetStatus = "OPERATIVO";
      if (rawStatus) {
        const token = normalizeEnumToken(rawStatus);
        const mapped = ASSET_STATUS_ALIASES[token] ?? ASSET_STATUS_ALIASES[token.replace(/_/g, "")];
        if (!mapped) {
          errors.push({
            row: rowNum,
            field: "status",
            message: `Estado inválido "${rawStatus}"`,
          });
          return;
        }
        status = mapped;
      }

      const costParsed = parseOptionalNumber(
        pickField(lookup, ["costo", "purchaseCost", "costoCompra", "precio"]),
        "Costo"
      );
      if (!costParsed.ok) {
        errors.push({ row: rowNum, field: "purchaseCost", message: costParsed.message });
        return;
      }

      const currParsed = parseCurrency(pickField(lookup, ["moneda", "currency"]));
      if (!currParsed.ok) {
        errors.push({ row: rowNum, field: "currency", message: currParsed.message });
        return;
      }

      const candidate = {
        name,
        assetCode,
        category,
        subcategory:
          toCleanString(pickField(lookup, ["subcategoria", "subcategory"])) ?? "General",
        brand: toCleanString(pickField(lookup, ["marca", "brand", "fabricante"])),
        model: toCleanString(pickField(lookup, ["modelo", "model"])),
        serialNumber: toCleanString(
          pickField(lookup, ["serie", "serialNumber", "serial", "numeroSerie", "nroSerie"])
        ),
        status,
        location: toCleanString(pickField(lookup, ["ubicacion", "location", "sede", "oficina"])),
        department: toCleanString(
          pickField(lookup, ["departamento", "department", "area", "gerencia"])
        ),
        supplier: toCleanString(pickField(lookup, ["proveedor", "supplier", "vendor"])),
        purchaseCost: costParsed.value,
        currency: currParsed.value,
        ipAddress: toCleanString(pickField(lookup, ["ip", "ipAddress", "direccionIp"])),
      };

      const parsed = assetRowSchema.safeParse(candidate);
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        errors.push({
          row: rowNum,
          field: issue?.path[0] ? String(issue.path[0]) : undefined,
          message: issue?.message || "Datos inválidos en fila de equipo",
        });
        return;
      }

      if (parsed.data.assetCode) seenCodes.add(parsed.data.assetCode);
      validRows.push(parsed.data as ValidatedRowMap[E]);
      return;
    }

    if (entity === "employees") {
      const fullName =
        toCleanString(
          pickField(lookup, [
            "nombre",
            "fullName",
            "nombreCompleto",
            "empleado",
            "colaborador",
            "name",
          ])
        ) ?? "";

      const candidate = {
        fullName,
        position: toCleanString(pickField(lookup, ["cargo", "position", "puesto", "rol"])),
        email: toCleanString(pickField(lookup, ["correo", "email", "mail", "correoElectronico"])),
        phone: toCleanString(pickField(lookup, ["telefono", "phone", "celular", "movil"])),
        department: toCleanString(
          pickField(lookup, ["departamento", "department", "area", "gerencia"])
        ),
        location: toCleanString(pickField(lookup, ["ubicacion", "location", "sede", "oficina"])),
      };

      const parsed = employeeRowSchema.safeParse(candidate);
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        errors.push({
          row: rowNum,
          field: issue?.path[0] ? String(issue.path[0]) : undefined,
          message: issue?.message || "Datos inválidos en fila de empleado",
        });
        return;
      }

      validRows.push(parsed.data as ValidatedRowMap[E]);
      return;
    }

    // entity === "stock"
    const name =
      toCleanString(pickField(lookup, ["nombre", "name", "articulo", "descripcion"])) ?? "";
    const rawSku = toCleanString(pickField(lookup, ["sku", "codigo", "code"]));
    const sku = rawSku ? rawSku.toUpperCase() : null;

    if (sku && seenCodes.has(sku)) {
      errors.push({
        row: rowNum,
        field: "sku",
        message: `SKU duplicado en el archivo: "${sku}"`,
      });
      return;
    }

    const rawCat = toCleanString(pickField(lookup, ["categoria", "category", "tipo"]));
    let category: StockCategory = "REPUESTO";
    if (rawCat) {
      const token = normalizeEnumToken(rawCat);
      const mapped = STOCK_CATEGORY_ALIASES[token] ?? STOCK_CATEGORY_ALIASES[token.replace(/_/g, "")];
      if (!mapped) {
        errors.push({
          row: rowNum,
          field: "category",
          message: `Categoría de stock inválida "${rawCat}"`,
        });
        return;
      }
      category = mapped;
    }

    const minParsed = parseNonNegativeInt(
      pickField(lookup, ["minimo", "minStock", "stockMinimo"]),
      1,
      "Stock mínimo"
    );
    if (!minParsed.ok) {
      errors.push({ row: rowNum, field: "minStock", message: minParsed.message });
      return;
    }

    const initQtyParsed = parseNonNegativeInt(
      pickField(lookup, ["cantidadInicial", "initialQuantity", "cantidad", "stockInicial", "stock"]),
      0,
      "Cantidad inicial"
    );
    if (!initQtyParsed.ok) {
      errors.push({ row: rowNum, field: "initialQuantity", message: initQtyParsed.message });
      return;
    }

    const costParsed = parseOptionalNumber(
      pickField(lookup, ["costo", "unitCost", "costoUnitario", "precio"]),
      "Costo unitario"
    );
    if (!costParsed.ok) {
      errors.push({ row: rowNum, field: "unitCost", message: costParsed.message });
      return;
    }

    const currParsed = parseCurrency(pickField(lookup, ["moneda", "currency"]));
    if (!currParsed.ok) {
      errors.push({ row: rowNum, field: "currency", message: currParsed.message });
      return;
    }

    const candidate = {
      name,
      sku,
      category,
      unit: toCleanString(pickField(lookup, ["unidad", "unit", "medida"])) ?? "unidad",
      minStock: minParsed.value,
      unitCost: costParsed.value,
      currency: currParsed.value,
      initialQuantity: initQtyParsed.value,
      warehouse:
        toCleanString(pickField(lookup, ["almacen", "warehouse", "bodega", "ubicacion"])) ??
        "Almacén Principal TI",
    };

    const parsed = stockRowSchema.safeParse(candidate);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      errors.push({
        row: rowNum,
        field: issue?.path[0] ? String(issue.path[0]) : undefined,
        message: issue?.message || "Datos inválidos en fila de stock",
      });
      return;
    }

    if (parsed.data.sku) seenCodes.add(parsed.data.sku);
    validRows.push(parsed.data as ValidatedRowMap[E]);
  });

  return { validRows, errors };
}

function nextSequentialCode(prefix: string, existingSet: Set<string>, counters: Map<string, number>): string {
  let current = counters.get(prefix);
  if (current === undefined) {
    let maxFound = 0;
    const prefixDash = `${prefix}-`;
    for (const code of existingSet) {
      if (code.toUpperCase().startsWith(prefixDash.toUpperCase())) {
        const numPart = Number.parseInt(code.slice(prefixDash.length), 10);
        if (Number.isFinite(numPart) && numPart > maxFound) {
          maxFound = numPart;
        }
      }
    }
    current = maxFound;
  }

  let candidate = "";
  do {
    current += 1;
    candidate = `${prefix}-${String(current).padStart(4, "0")}`;
  } while (existingSet.has(candidate.toUpperCase()));

  counters.set(prefix, current);
  existingSet.add(candidate.toUpperCase());
  return candidate;
}

export async function executeBulkImport(
  entity: BulkImportEntity,
  rawRows: Record<string, unknown>[],
  session?: SessionPayload | null
): Promise<{
  createdCount: number;
  skippedCount: number;
  errors: BulkImportError[];
}> {
  const { validRows, errors: validationErrors } = validateBulkImportRows(entity, rawRows);
  const errors: BulkImportError[] = [...validationErrors];

  if (validRows.length === 0) {
    return {
      createdCount: 0,
      skippedCount: Array.isArray(rawRows) ? rawRows.length : 0,
      errors,
    };
  }

  const [{ prisma }, { DASHBOARD_CACHE_KEY, invalidateCache }] = await Promise.all([
    import("@server/db/prisma"),
    import("@server/db/redis"),
  ]);

  const result = await prisma.$transaction(
    async (tx) => {
      let createdCount = 0;
      let skippedCount = validationErrors.length;

      async function resolveDepartmentsMap(
        entries: { name: string; location?: string | null }[]
      ): Promise<Map<string, number>> {
        const map = new Map<string, number>();
        if (entries.length === 0) return map;

        const existing = await tx.department.findMany({ select: { id: true, name: true } });
        for (const d of existing) {
          map.set(d.name.trim().toLowerCase(), d.id);
        }

        for (const entry of entries) {
          const cleanName = entry.name.trim();
          const key = cleanName.toLowerCase();
          if (map.has(key)) continue;

          const created = await tx.department.upsert({
            where: { name: cleanName },
            update: {},
            create: {
              name: cleanName,
              location: entry.location?.trim() || null,
            },
          });
          map.set(key, created.id);
        }
        return map;
      }

      async function resolveSuppliersMap(names: string[]): Promise<Map<string, { id: number; name: string }>> {
        const map = new Map<string, { id: number; name: string }>();
        if (names.length === 0) return map;

        const existing = await tx.supplier.findMany({ select: { id: true, name: true } });
        for (const s of existing) {
          map.set(s.name.trim().toLowerCase(), { id: s.id, name: s.name });
        }

        for (const rawName of names) {
          const cleanName = rawName.trim();
          const key = cleanName.toLowerCase();
          if (map.has(key)) continue;

          const created = await tx.supplier.upsert({
            where: { name: cleanName },
            update: {},
            create: { name: cleanName },
          });
          map.set(key, { id: created.id, name: created.name });
        }
        return map;
      }

      if (entity === "assets") {
        const rows = validRows as ValidatedAssetRow[];
        const deptMap = await resolveDepartmentsMap(
          rows
            .filter((r) => r.department)
            .map((r) => ({ name: r.department!, location: r.location }))
        );
        const supplierMap = await resolveSuppliersMap(
          rows.filter((r) => r.supplier).map((r) => r.supplier!)
        );

        const existingAssets = await tx.asset.findMany({ select: { assetCode: true } });
        const existingCodes = new Set(existingAssets.map((a) => a.assetCode.toUpperCase()));
        const counters = new Map<string, number>();

        for (let i = 0; i < rows.length; i++) {
          const row = rows[i];
          if (row.assetCode && existingCodes.has(row.assetCode.toUpperCase())) {
            skippedCount += 1;
            errors.push({
              row: i + 2,
              field: "assetCode",
              message: `El código "${row.assetCode}" ya existe en la base de datos (omitido).`,
            });
            continue;
          }

          const finalCode = row.assetCode
            ? (existingCodes.add(row.assetCode.toUpperCase()), row.assetCode)
            : nextSequentialCode(ASSET_CODE_PREFIX[row.category], existingCodes, counters);

          const deptId = row.department
            ? (deptMap.get(row.department.trim().toLowerCase()) ?? null)
            : null;
          const supRef = row.supplier
            ? (supplierMap.get(row.supplier.trim().toLowerCase()) ?? null)
            : null;
          const specs: Prisma.InputJsonObject = row.ipAddress ? { ipAddress: row.ipAddress } : {};

          await tx.asset.create({
            data: {
              assetCode: finalCode,
              name: row.name,
              category: row.category,
              subcategory: row.subcategory,
              brand: row.brand,
              model: row.model,
              serialNumber: row.serialNumber,
              status: row.status,
              location: row.location,
              departmentId: deptId,
              supplier: supRef?.name ?? row.supplier,
              supplierId: supRef?.id ?? null,
              purchaseCost: row.purchaseCost,
              currency: row.currency,
              specs,
            },
          });
          createdCount += 1;
        }
      } else if (entity === "employees") {
        const rows = validRows as ValidatedEmployeeRow[];
        const deptMap = await resolveDepartmentsMap(
          rows
            .filter((r) => r.department)
            .map((r) => ({ name: r.department!, location: r.location }))
        );

        for (const row of rows) {
          const deptId = row.department
            ? (deptMap.get(row.department.trim().toLowerCase()) ?? null)
            : null;

          await tx.employee.create({
            data: {
              fullName: row.fullName,
              position: row.position,
              email: row.email,
              phone: row.phone,
              departmentId: deptId,
              active: true,
            },
          });
          createdCount += 1;
        }
      } else {
        const rows = validRows as ValidatedStockRow[];
        const existingLocs = await tx.stockLocation.findMany({ select: { id: true, name: true } });
        const locMap = new Map<string, number>();
        for (const l of existingLocs) {
          locMap.set(l.name.trim().toLowerCase(), l.id);
        }

        for (const row of rows) {
          const whName = row.warehouse.trim();
          const key = whName.toLowerCase();
          if (!locMap.has(key)) {
            const createdLoc = await tx.stockLocation.upsert({
              where: { name: whName },
              update: {},
              create: { name: whName, active: true },
            });
            locMap.set(key, createdLoc.id);
          }
        }

        const existingItems = await tx.stockItem.findMany({ select: { sku: true } });
        const existingSkus = new Set(existingItems.map((it) => it.sku.toUpperCase()));
        const counters = new Map<string, number>();

        for (let i = 0; i < rows.length; i++) {
          const row = rows[i];
          if (row.sku && existingSkus.has(row.sku.toUpperCase())) {
            skippedCount += 1;
            errors.push({
              row: i + 2,
              field: "sku",
              message: `El SKU "${row.sku}" ya existe en inventario de stock (omitido).`,
            });
            continue;
          }

          const finalSku = row.sku
            ? (existingSkus.add(row.sku.toUpperCase()), row.sku)
            : nextSequentialCode(STOCK_SKU_PREFIX[row.category], existingSkus, counters);

          const locationId = locMap.get(row.warehouse.trim().toLowerCase())!;

          const item = await tx.stockItem.create({
            data: {
              sku: finalSku,
              name: row.name,
              category: row.category,
              unit: row.unit,
              minStock: row.minStock,
              unitCost: row.unitCost,
              currency: row.currency,
              active: true,
            },
          });

          if (row.initialQuantity > 0) {
            await tx.stockLevel.create({
              data: {
                itemId: item.id,
                locationId,
                quantity: row.initialQuantity,
              },
            });

            await tx.stockMovement.create({
              data: {
                itemId: item.id,
                type: "ENTRADA",
                quantity: row.initialQuantity,
                locationId,
                unitCost: row.unitCost,
                currency: row.currency,
                userId: session?.userId ?? null,
                reference: "BULK-IMPORT",
                notes: "Inventario inicial por importación masiva Excel/CSV",
              },
            });
          }

          createdCount += 1;
        }
      }

      await tx.auditLog.create({
        data: {
          userId: session?.userId ?? null,
          userName: session?.name ?? "Sistema",
          action: "BULK_IMPORT",
          entity: entity === "assets" ? "Asset" : entity === "employees" ? "Employee" : "StockItem",
          entityLabel: `Importación masiva (${entity}): ${createdCount} creados`,
          changes: {
            entity,
            createdCount,
            skippedCount,
            totalRows: rawRows.length,
          },
        },
      });

      return { createdCount, skippedCount };
    },
    { timeout: 60_000 }
  );

  await invalidateCache(DASHBOARD_CACHE_KEY, "catalog:departments");

  return {
    createdCount: result.createdCount,
    skippedCount: result.skippedCount,
    errors,
  };
}
