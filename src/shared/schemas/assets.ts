import { z } from "zod";
import { optionalDateStringSchema } from "./common";

export const assetCategoryEnum = z.enum([
  "COMPUTADORA",
  "SERVIDOR",
  "RED",
  "PERIFERICO",
  "TELEFONIA_IP",
  "OTRO",
]);

export const assetStatusEnum = z.enum([
  "OPERATIVO",
  "EN_MANTENIMIENTO",
  "EN_ALMACEN",
  "DANADO",
  "DADO_DE_BAJA",
]);

export const monitorMethodEnum = z.enum(["PING", "TCP", "HTTP"]);
export const currencyEnum = z.enum(["USD", "Bs"]);

export const createAssetSchema = z.object({
  assetCode: z.string().trim().optional(),
  name: z.string().trim().min(2, "El nombre del equipo es requerido"),
  category: assetCategoryEnum,
  subcategory: z.string().trim().min(1, "La subcategoría es requerida"),
  brand: z.string().trim().optional().nullable(),
  model: z.string().trim().optional().nullable(),
  serialNumber: z.string().trim().optional().nullable(),
  status: assetStatusEnum.default("OPERATIVO"),
  location: z.string().trim().optional().nullable(),
  departmentId: z.coerce.number().int().positive().optional().nullable(),
  assignedEmployeeId: z.coerce.number().int().positive().optional().nullable(),
  specs: z.record(z.string(), z.any()).optional().default({}),
  purchaseDate: optionalDateStringSchema,
  warrantyExpiry: optionalDateStringSchema,
  supplier: z.string().trim().optional().nullable(),
  supplierId: z.coerce.number().int().positive().optional().nullable(),
  purchaseCost: z.coerce.number().nonnegative().optional().nullable(),
  currency: currencyEnum.optional().default("USD"),
  notes: z.string().trim().optional().nullable(),
  monitorEnabled: z.boolean().optional().default(false),
  monitorHost: z.string().trim().optional().nullable(),
  monitorMethod: monitorMethodEnum.optional().default("PING"),
  monitorPort: z.coerce.number().int().positive().max(65535).optional().nullable(),
  isCritical: z.boolean().optional().default(false),
});

export const updateAssetSchema = z.object({
  name: z.string().trim().min(2).optional(),
  category: assetCategoryEnum.optional(),
  subcategory: z.string().trim().min(1).optional(),
  brand: z.string().trim().optional().nullable(),
  model: z.string().trim().optional().nullable(),
  serialNumber: z.string().trim().optional().nullable(),
  status: assetStatusEnum.optional(),
  location: z.string().trim().optional().nullable(),
  departmentId: z.coerce.number().int().positive().optional().nullable(),
  assignedEmployeeId: z.coerce.number().int().positive().optional().nullable(),
  specs: z.record(z.string(), z.any()).optional(),
  purchaseDate: optionalDateStringSchema,
  warrantyExpiry: optionalDateStringSchema,
  supplier: z.string().trim().optional().nullable(),
  supplierId: z.coerce.number().int().positive().optional().nullable(),
  purchaseCost: z.coerce.number().nonnegative().optional().nullable(),
  currency: currencyEnum.optional(),
  notes: z.string().trim().optional().nullable(),
  monitorEnabled: z.boolean().optional(),
  monitorHost: z.string().trim().optional().nullable(),
  monitorMethod: monitorMethodEnum.optional(),
  monitorPort: z.coerce.number().int().positive().max(65535).optional().nullable(),
  isCritical: z.boolean().optional(),
  parentAssetId: z.coerce.number().int().positive().optional().nullable(),
  uplinkPort: z.string().trim().optional().nullable(),
});

export type CreateAssetInput = z.infer<typeof createAssetSchema>;
export type UpdateAssetInput = z.infer<typeof updateAssetSchema>;
