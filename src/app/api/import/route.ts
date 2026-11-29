import { NextResponse } from "next/server";
import { z } from "zod";
import { AppError, parseJsonBody, withApiHandler } from "@/server/http/api-handler";
import {
  executeBulkImport,
  MAX_BULK_IMPORT_ROWS,
  validateBulkImportRows,
} from "@server/services/bulk-import";

const importRequestSchema = z.object({
  entity: z.enum(["assets", "employees", "stock"]),
  mode: z.enum(["preview", "commit"]),
  rows: z.array(z.record(z.string(), z.unknown())),
});

export const POST = withApiHandler(
  { name: "import.post", roles: ["ADMIN", "TECH"] },
  async ({ req, session }) => {
    const { entity, mode, rows } = await parseJsonBody(req, importRequestSchema);

    if (rows.length > MAX_BULK_IMPORT_ROWS) {
      throw new AppError(
        `El archivo supera el máximo permitido de ${MAX_BULK_IMPORT_ROWS} filas por importación.`,
        400,
        "VALIDATION_ERROR"
      );
    }

    if (mode === "preview") {
      const { validRows, errors } = validateBulkImportRows(entity, rows);
      return NextResponse.json({
        validCount: validRows.length,
        errors,
        previewSample: validRows.slice(0, 8),
      });
    }

    const { createdCount, skippedCount, errors } = await executeBulkImport(
      entity,
      rows,
      session
    );

    return NextResponse.json({
      createdCount,
      skippedCount,
      errors,
    });
  }
);
