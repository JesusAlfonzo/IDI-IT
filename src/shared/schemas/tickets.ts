import { z } from "zod";

export const ticketPriorityEnum = z.enum(["BAJA", "MEDIA", "ALTA", "CRITICA"]);
export const ticketStatusEnum = z.enum([
  "ABIERTO",
  "EN_PROGRESO",
  "RESUELTO",
  "CERRADO",
]);

export const createTicketSchema = z.object({
  assetId: z.coerce.number().int().positive().optional().nullable(),
  reporterName: z.string().trim().min(2, "Nombre de quien reporta es requerido"),
  departmentName: z.string().trim().optional().nullable(),
  title: z.string().trim().min(3, "Título de la falla requerido"),
  description: z.string().trim().min(3, "Describe el problema"),
  priority: ticketPriorityEnum.default("MEDIA"),
  assignedToId: z.coerce.number().int().positive().optional().nullable(),
});

export const updateTicketSchema = z.object({
  status: ticketStatusEnum.optional(),
  priority: ticketPriorityEnum.optional(),
  assignedToId: z.coerce.number().int().positive().optional().nullable(),
  resolution: z.string().trim().optional().nullable(),
  convertToMaintenance: z.boolean().optional(),
  stockUsed: z
    .array(
      z.object({
        itemId: z.coerce.number().int().positive(),
        locationId: z.coerce.number().int().positive(),
        quantity: z.coerce.number().int().positive(),
      })
    )
    .optional(),
});

export type CreateTicketInput = z.infer<typeof createTicketSchema>;
export type UpdateTicketInput = z.infer<typeof updateTicketSchema>;
