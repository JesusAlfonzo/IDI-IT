import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { ZodError, type z } from "zod";
import type { Role } from "@prisma/client";
import type { ErrorCode } from "@/shared/errors";
import { parsePositiveInt, isValidDateInput } from "@/shared/schemas/common";
import { requireAuth, type SessionPayload } from "@server/security/auth";
import { decryptSecret } from "@server/security/crypto";

export class AppError extends Error {
  public readonly status: number;
  public readonly code: ErrorCode;
  public readonly details?: unknown;
  public readonly extra?: Record<string, unknown>;

  constructor(
    message: string,
    status = 400,
    code: ErrorCode = "BAD_REQUEST",
    opts?: { details?: unknown; extra?: Record<string, unknown> }
  ) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
    this.details = opts?.details;
    this.extra = opts?.extra;
  }
}

export function requireIntParam(raw: unknown, label = "ID"): number {
  const parsed = parsePositiveInt(raw);
  if (parsed === null) {
    throw new AppError(`${label} inválido`, 400, "VALIDATION_ERROR");
  }
  return parsed;
}

export function parseOptionalDate(
  raw: string | null | undefined,
  label = "Fecha"
): Date | null {
  if (raw === null || raw === undefined || raw.trim() === "") return null;
  if (!isValidDateInput(raw)) {
    throw new AppError(`${label} inválida`, 400, "VALIDATION_ERROR");
  }
  return new Date(raw);
}

export function parseRequiredDate(raw: string, label = "Fecha"): Date {
  if (!raw || !isValidDateInput(raw)) {
    throw new AppError(`${label} inválida`, 400, "VALIDATION_ERROR");
  }
  return new Date(raw);
}

export function safeDecryptSecret(ciphertext: string, label = "secreto"): string {
  try {
    return decryptSecret(ciphertext);
  } catch {
    throw new AppError(
      `No se pudo descifrar el ${label}. Verifica que APP_ENCRYPTION_KEY no haya cambiado.`,
      422,
      "CRYPTO_ERROR"
    );
  }
}

export async function parseJsonBody(
  req: NextRequest
): Promise<Record<string, unknown>>;
export async function parseJsonBody<TSchema extends z.ZodTypeAny>(
  req: NextRequest,
  schema: TSchema
): Promise<z.output<TSchema>>;
export async function parseJsonBody(
  req: NextRequest,
  schema?: z.ZodTypeAny
): Promise<unknown> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new AppError(
      "El cuerpo de la petición no es un JSON válido.",
      400,
      "INVALID_JSON"
    );
  }

  if (!schema) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      throw new AppError("Se esperaba un objeto JSON.", 400, "VALIDATION_ERROR");
    }
    return raw as Record<string, unknown>;
  }

  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw parsed.error;
  }
  return parsed.data;
}

function getPrismaKnownCode(err: unknown): string | null {
  if (!err || typeof err !== "object") return null;
  const maybe = err as { code?: unknown; name?: unknown; clientVersion?: unknown };
  if (
    typeof maybe.code === "string" &&
    /^P\d{4}$/.test(maybe.code) &&
    (maybe.name === "PrismaClientKnownRequestError" ||
      typeof maybe.clientVersion === "string")
  ) {
    return maybe.code;
  }
  return null;
}

export function mapErrorToResponse(
  err: unknown,
  contextLabel?: string
): NextResponse {
  if (err instanceof AppError) {
    return NextResponse.json(
      {
        error: err.message,
        code: err.code,
        ...(err.details !== undefined ? { details: err.details } : {}),
        ...(err.extra || {}),
      },
      { status: err.status }
    );
  }

  if (err instanceof SyntaxError) {
    return NextResponse.json(
      {
        error: "El cuerpo de la petición no es un JSON válido.",
        code: "INVALID_JSON" satisfies ErrorCode,
      },
      { status: 400 }
    );
  }

  if (err instanceof ZodError) {
    const first = err.issues[0];
    return NextResponse.json(
      {
        error: first?.message || "Datos inválidos.",
        code: "VALIDATION_ERROR" satisfies ErrorCode,
        issues: err.issues.map((i) => ({
          path: i.path.join("."),
          message: i.message,
        })),
      },
      { status: 400 }
    );
  }

  const prismaCode = getPrismaKnownCode(err);
  if (prismaCode === "P2002") {
    return NextResponse.json(
      {
        error: "Ya existe un registro con esos datos únicos.",
        code: "CONFLICT" satisfies ErrorCode,
      },
      { status: 409 }
    );
  }
  if (prismaCode === "P2025") {
    return NextResponse.json(
      {
        error: "El registro solicitado no existe o ya fue eliminado.",
        code: "NOT_FOUND" satisfies ErrorCode,
      },
      { status: 404 }
    );
  }
  if (prismaCode === "P2003") {
    return NextResponse.json(
      {
        error: "No se puede eliminar o modificar porque tiene registros asociados.",
        code: "FK_CONFLICT" satisfies ErrorCode,
      },
      { status: 409 }
    );
  }

  if (
    err &&
    typeof err === "object" &&
    (err as { name?: string }).name === "PrismaClientInitializationError"
  ) {
    return NextResponse.json(
      {
        error: "La base de datos no está disponible temporalmente.",
        code: "SERVICE_UNAVAILABLE" satisfies ErrorCode,
      },
      { status: 503 }
    );
  }

  if (process.env.NODE_ENV !== "test") {
    console.error(
      `[API Error${contextLabel ? ` · ${contextLabel}` : ""}]:`,
      err
    );
  }

  return NextResponse.json(
    {
      error: "Ocurrió un error interno procesando la solicitud.",
      code: "INTERNAL_ERROR" satisfies ErrorCode,
    },
    { status: 500 }
  );
}

export interface ApiHandlerOptions<RequireSession extends boolean = true> {
  name?: string;
  auth?: RequireSession;
  roles?: Role[];
}

export function withApiHandler<
  TContext = unknown,
  RequireSession extends boolean = true,
>(
  options: ApiHandlerOptions<RequireSession>,
  handler: (args: {
    req: NextRequest;
    context: TContext;
    session: RequireSession extends false ? SessionPayload | null : SessionPayload;
  }) => Promise<NextResponse | Response>
) {
  return async (req: NextRequest, context: TContext): Promise<NextResponse | Response> => {
    try {
      const needsAuth = options.auth !== false;
      let session: SessionPayload | null = null;

      if (needsAuth) {
        const authRes = await requireAuth(options.roles);
        if (authRes.error) return authRes.error;
        session = authRes.session;
      }

      return await handler({
        req,
        context,
        session: session as RequireSession extends false
          ? SessionPayload | null
          : SessionPayload,
      });
    } catch (err) {
      return mapErrorToResponse(err, options.name);
    }
  };
}
