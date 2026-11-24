/**
 * Configuración del endpoint HTTP de `backend_api` por entorno.
 * Nunca expone secretos de servidor ni permite construir credenciales en URL.
 */

const DEFAULT_DEV_API_URL = "http://localhost:5000/api";

function normalizeBaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, "");
  if (!trimmed) return DEFAULT_DEV_API_URL;
  return trimmed;
}

export function getApiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL;
  if (configured && configured.trim().length > 0) {
    return normalizeBaseUrl(configured);
  }
  return DEFAULT_DEV_API_URL;
}

export function buildApiUrl(path: string): string {
  const base = getApiBaseUrl();
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${base}${normalizedPath}`;
}
