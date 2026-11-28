import { z } from "zod";

export const vaultKindEnum = z.enum([
  "LOGIN",
  "WIFI",
  "SERVIDOR",
  "CUENTA_CLOUD",
  "API_KEY",
  "NOTA_SEGURA",
]);

export const vaultVisibilityEnum = z.enum(["COMPARTIDA", "SOLO_ADMIN"]);

export const vaultFolderSchema = z.object({
  name: z.string().trim().min(2, "Nombre de carpeta requerido"),
  icon: z.string().trim().optional().nullable(),
  sortOrder: z.coerce.number().int().optional().default(0),
});

export const createVaultItemSchema = z.object({
  folderId: z.coerce.number().int().positive().optional().nullable(),
  title: z.string().trim().min(2, "Título requerido"),
  kind: vaultKindEnum.default("LOGIN"),
  username: z.string().trim().optional().nullable(),
  secret: z.string().min(1, "La contraseña / clave es requerida"),
  url: z.string().trim().optional().nullable(),
  host: z.string().trim().optional().nullable(),
  notes: z.string().trim().optional().nullable(),
  assetId: z.coerce.number().int().positive().optional().nullable(),
  visibility: vaultVisibilityEnum.default("COMPARTIDA"),
  rotateEveryDays: z.coerce.number().int().positive().optional().nullable(),
});

export const updateVaultItemSchema = z.object({
  folderId: z.coerce.number().int().positive().optional().nullable(),
  title: z.string().trim().min(2).optional(),
  kind: vaultKindEnum.optional(),
  username: z.string().trim().optional().nullable(),
  secret: z.string().optional(),
  url: z.string().trim().optional().nullable(),
  host: z.string().trim().optional().nullable(),
  notes: z.string().trim().optional().nullable(),
  assetId: z.coerce.number().int().positive().optional().nullable(),
  visibility: vaultVisibilityEnum.optional(),
  rotateEveryDays: z.coerce.number().int().positive().optional().nullable(),
});

export type CreateVaultItemInput = z.infer<typeof createVaultItemSchema>;
export type UpdateVaultItemInput = z.infer<typeof updateVaultItemSchema>;
