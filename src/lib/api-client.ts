import type { ApiErrorShape, ErrorCode } from "@/shared/errors";

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code?: ErrorCode;
  public readonly locked?: boolean;

  constructor(
    message: string,
    status: number,
    opts?: { code?: ErrorCode; locked?: boolean }
  ) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = opts?.code;
    this.locked = opts?.locked;
  }
}

export interface ApiFetchOptions extends RequestInit {
  skipAuthRedirect?: boolean;
}

export async function apiFetch<T>(
  input: string,
  init?: ApiFetchOptions
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(input, init);
  } catch {
    throw new ApiClientError(
      "No se pudo conectar con el servidor. Verifica tu conexión de red.",
      0
    );
  }

  let parsedBody: unknown = null;
  const text = await res.text();
  if (text) {
    try {
      parsedBody = JSON.parse(text);
    } catch {
      parsedBody = null;
    }
  }

  if (!res.ok) {
    if (
      res.status === 401 &&
      !init?.skipAuthRedirect &&
      typeof window !== "undefined" &&
      window.location.pathname !== "/login"
    ) {
      window.location.assign("/login");
    }

    const errShape =
      parsedBody && typeof parsedBody === "object"
        ? (parsedBody as Partial<ApiErrorShape>)
        : {};

    const fallbackMsg =
      res.status === 401
        ? "Tu sesión ha expirado. Inicia sesión nuevamente."
        : res.status === 403
          ? "No tienes permisos para realizar esta acción."
          : res.status === 404
            ? "El recurso solicitado no fue encontrado."
            : `Error del servidor (HTTP ${res.status}).`;

    throw new ApiClientError(errShape.error || fallbackMsg, res.status, {
      code: errShape.code,
      locked: errShape.locked,
    });
  }

  if (parsedBody === null && text) {
    throw new ApiClientError(
      "Respuesta inesperada del servidor (formato no JSON).",
      res.status
    );
  }

  return parsedBody as T;
}

export function getErrorMessage(
  err: unknown,
  fallback = "Ocurrió un error inesperado."
): string {
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}
