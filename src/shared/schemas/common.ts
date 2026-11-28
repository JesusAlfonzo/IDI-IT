import { z } from "zod";

export const positiveIntSchema = z.coerce
  .number({ invalid_type_error: "Debe ser un número válido" })
  .int("Debe ser un número entero")
  .positive("Debe ser un identificador positivo");

export function parsePositiveInt(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === "") return null;
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) return null;
  return n;
}

export function isValidDateInput(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  const ts = Date.parse(trimmed);
  return !Number.isNaN(ts);
}

export const optionalDateStringSchema = z
  .string()
  .trim()
  .optional()
  .nullable()
  .refine((val) => !val || isValidDateInput(val), {
    message: "Formato de fecha inválido",
  });

export const requiredDateStringSchema = z
  .string()
  .trim()
  .min(1, "La fecha es obligatoria")
  .refine((val) => isValidDateInput(val), {
    message: "Formato de fecha inválido",
  });
