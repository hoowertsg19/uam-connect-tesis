import { refreshAccessToken } from "@/lib/auth/session-refresh";
import { ApiClient } from "./client";
import { tabSessionStore } from "@/lib/auth/tab-session-store";

export { ApiClient, type ApiRequestOptions, type HttpMethod, type TokenProvider } from "./client";
export { buildApiUrl, getApiBaseUrl } from "./config";
export { ApiError, isAbortLikeError, normalizeApiError, type ApiErrorKind } from "./errors";

export type ApiUnauthorizedObserver = (code?: string) => void;

const unauthorizedObservers = new Set<ApiUnauthorizedObserver>();

/**
 * Permite que `SessionProvider` sincronice su estado en memoria si cualquier
 * petición del cliente recibe `401` (token expirado o sesión revocada).
 */
export function subscribeApiUnauthorized(observer: ApiUnauthorizedObserver): () => void {
  unauthorizedObservers.add(observer);
  return () => {
    unauthorizedObservers.delete(observer);
  };
}

/**
 * Instancia compartida del cliente HTTP para la app web.
 * Inyecta el JWT únicamente desde el almacén D02 aislado por pestaña.
 */
export const apiClient = new ApiClient({
  getToken: () => tabSessionStore.read(),
  refreshToken: refreshAccessToken,
  onUnauthorized: (code) => {
    try {
      tabSessionStore.clear();
    } catch {
      // Si el almacenamiento web está bloqueado, el estado en memoria no retiene sesión.
    }
    for (const observer of unauthorizedObservers) {
      observer(code);
    }
  },
});
