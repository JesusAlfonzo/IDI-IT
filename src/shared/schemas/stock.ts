import { z } from "zod";

export const stockCategoryEnum = z.enum([
  "TONER_TINTA",
  "CABLE",
  "ALMACENAMIENTO",
  "MEMORIA",
  "PERIFERICO",
  "REPUESTO",
  "RED",
  "ENERGIA",
  "OTRO",
]);

export const movementTypeEnum = z.enum([
  "ENTRADA",
  "SALIDA",
  "TRANSFERENCIA",
  "AJUSTE",
]);

export const createStockItemSchema = z.object({
  sku: z.string().trim().optional(),
  name: z.string().trim().min(2, "Nombre del artículo requerido"),
  category: stockCategoryEnum,
  unit: z.string().trim().default("unidad"),
  minStock: z.coerce.number().int().min(0).default(1),
  compatibleWith: z.string().trim().optional().nullable(),
  supplierId: z.coerce.number().int().positive().optional().nullable(),
  unitCost: z.coerce.number().nonnegative().optional().nullable(),
  currency: z.enum(["USD", "Bs"]).default("USD"),
  notes: z.string().trim().optional().nullable(),
  initialQuantity: z.coerce.number().int().min(0).optional(),
  initialLocationId: z.coerce.number().int().positive().optional(),
});

export const updateStockItemSchema = z.object({
  name: z.string().trim().min(2).optional(),
  category: stockCategoryEnum.optional(),
  unit: z.string().trim().optional(),
  minStock: z.coerce.number().int().min(0).optional(),
  compatibleWith: z.string().trim().optional().nullable(),
  supplierId: z.coerce.number().int().positive().optional().nullable(),
  unitCost: z.coerce.number().nonnegative().optional().nullable(),
  currency: z.enum(["USD", "Bs"]).optional(),
  active: z.boolean().optional(),
  notes: z.string().trim().optional().nullable(),
});

export const stockMovementSchema = z.object({
  itemId: z.coerce.number().int().positive(),
  type: movementTypeEnum,
  quantity: z.coerce.number().int().min(0),
  locationId: z.coerce.number().int().positive(),
  toLocationId: z.coerce.number().int().positive().optional().nullable(),
  unitCost: z.coerce.number().nonnegative().optional().nullable(),
  currency: z.enum(["USD", "Bs"]).optional().nullable(),
  ticketId: z.coerce.number().int().positive().optional().nullable(),
  maintenanceId: z.coerce.number().int().positive().optional().nullable(),
  assetId: z.coerce.number().int().positive().optional().nullable(),
  reference: z.string().trim().optional().nullable(),
  notes: z.string().trim().optional().nullable(),
});

export type CreateStockItemInput = z.infer<typeof createStockItemSchema>;
export type StockMovementInput = z.infer<typeof stockMovementSchema>;
