export type ApiErrorKind =
  | "http"
  | "network"
  | "timeout"
  | "aborted"
  | "invalid_response";

export interface ApiErrorOptions {
  kind: ApiErrorKind;
  message: string;
  status?: number;
  code?: string;
}

/**
 * Error normalizado del cliente HTTP.
 * Omite encabezados, tokens JWT, payloads sensibles y trazas crudas del servidor.
 */
export class ApiError extends Error {
  public readonly kind: ApiErrorKind;
  public readonly status?: number;
  public readonly code?: string;
  public readonly isAborted: boolean;

  constructor(options: ApiErrorOptions) {
    super(options.message);
    this.name = "ApiError";
    this.kind = options.kind;
    this.status = options.status;
    this.code = options.code;
    this.isAborted = options.kind === "aborted";
  }
}

export function isAbortLikeError(error: unknown): boolean {
  if (error instanceof ApiError) return error.isAborted;
  if (error instanceof DOMException && error.name === "AbortError") return true;
  if (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    (error as { name?: unknown }).name === "AbortError"
  ) {
    return true;
  }
  return false;
}

/**
 * Traduce errores desconocidos a `ApiError` seguro para mostrar en UI.
 * Nunca incluye el token Bearer ni URLs con secretos.
 */
export function normalizeApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;

  if (isAbortLikeError(error)) {
    return new ApiError({
      kind: "aborted",
      message: "La operación fue cancelada.",
      code: "REQUEST_ABORTED",
    });
  }

  if (error instanceof TypeError) {
    return new ApiError({
      kind: "network",
      message:
        "No se pudo conectar con el servidor de UAM Connect. Verifica tu conexión e intenta nuevamente.",
      code: "NETWORK_ERROR",
    });
  }

  return new ApiError({
    kind: "network",
    message: "No se pudo completar la operación solicitada.",
    code: "UNKNOWN_ERROR",
  });
}

export function defaultHttpErrorMessage(status: number): string {
  switch (status) {
    case 400:
      return "Los datos enviados no son válidos.";
    case 401:
      return "Tu sesión expiró o no es válida. Inicia sesión nuevamente.";
    case 403:
      return "No tienes permisos para realizar esta acción.";
    case 404:
      return "El recurso solicitado no está disponible.";
    case 409:
      return "Existe un conflicto con el estado actual de la operación.";
    case 413:
      return "El archivo excede el tamaño máximo permitido.";
    case 429:
      return "Demasiados intentos. Intenta de nuevo más tarde.";
    default:
      return status >= 500
        ? "El servicio de UAM Connect no está disponible en este momento."
        : "No se pudo completar la solicitud.";
  }
}
