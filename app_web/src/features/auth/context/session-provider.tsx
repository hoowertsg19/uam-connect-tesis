"use client";

import * as React from "react";
import { refreshAccessToken, revokeWebSession } from "@/lib/auth/session-refresh";

import { ApiError, subscribeApiUnauthorized } from "@/lib/api";
import {
  SessionStorageUnavailableError,
  isJwtExpiredOrMalformed,
  tabSessionStore,
} from "@/lib/auth";
import type {
  AuthPortalTrack,
  AuthenticatedSessionUser,
  LoginPayload,
  SessionStatus,
  SessionTerminationReason,
} from "@/types/api";

import {
  evaluateAccountSessionBlock,
  fetchCurrentSession,
  isRoleAllowedInTrack,
  loginWithCredentials,
  toSessionUserFromLogin,
  toSessionUserFromMe,
} from "../api/auth-api";

export type SignInResult =
  | {
      ok: true;
      user: AuthenticatedSessionUser;
    }
  | {
      ok: false;
      message: string;
      status?: number;
      code?: string;
      blockReason?:
        | SessionTerminationReason
        | "wrong_portal"
        | "invalid_credentials"
        | "network"
        | "invalid_response";
    };

export type PendingAuthChallenge =
  | {
      kind: "password_change_required";
      transientToken: string;
      email: string;
      track: AuthPortalTrack;
      sharedReviewAccount?: boolean;
    }
  | {
      kind: "email_verification_required";
      requestId: string;
      email: string;
      track: AuthPortalTrack;
    }
  | {
      kind: "registration_review_required";
      transientToken: string;
      email: string;
      track: AuthPortalTrack;
    }
  | {
      kind: "registration_review_ready";
      reviewToken: string;
      email: string;
    };

export interface SessionContextValue {
  status: SessionStatus;
  user: AuthenticatedSessionUser | null;
  sessionEpoch: number;
  getSessionEpoch: () => number;
  terminationReason: SessionTerminationReason | null;
  terminationMessage: string | null;
  restoreError: string | null;
  isSigningOut: boolean;
  pendingAuthChallenge: PendingAuthChallenge | null;
  signIn: (track: AuthPortalTrack, payload: LoginPayload) => Promise<SignInResult>;
  signOut: (reason?: SessionTerminationReason, message?: string) => Promise<void>;
  refreshSession: (options?: { background?: boolean }) => Promise<void>;
  clearTerminationNotice: () => void;
  setPendingReviewToken: (reviewToken: string, email: string) => void;
  clearPendingAuthChallenge: () => void;
}

const SessionContext = React.createContext<SessionContextValue | null>(null);

const REASON_DEFAULT_MESSAGES: Record<SessionTerminationReason, string> = {
  logged_out: "Has cerrado tu sesión en esta pestaña.",
  expired: "Tu sesión expiró. Inicia sesión nuevamente para continuar.",
  revoked: "Tu sesión fue revocada. Inicia sesión nuevamente para continuar.",
  disabled:
    "Tu cuenta no está habilitada para acceder al portal en este momento.",
  password_change_required:
    "Debes cambiar tu contraseña temporal antes de continuar.",
  email_verification_required:
    "Debes confirmar tu correo electrónico antes de continuar.",
  registration_review_required:
    "Debes completar la revisión de tus datos de registro antes de ingresar.",
  storage_unavailable:
    "El almacenamiento privado de sesión no está disponible en esta pestaña.",
};

function mapUnauthorizedCodeToReason(code?: string): SessionTerminationReason {
  if (code === "SESSION_REVOKED") return "revoked";
  return "expired";
}

function mapApiErrorToReasonAndMessage(error: ApiError): {
  reason?: SessionTerminationReason;
  message: string;
  shouldInvalidateToken: boolean;
} {
  if (error.status === 401) {
    const reason = mapUnauthorizedCodeToReason(error.code);
    return {
      reason,
      message:
        reason === "revoked"
          ? REASON_DEFAULT_MESSAGES.revoked
          : REASON_DEFAULT_MESSAGES.expired,
      shouldInvalidateToken: true,
    };
  }

  if (error.status === 403 && error.code === "PASSWORD_CHANGE_REQUIRED") {
    return {
      reason: "password_change_required",
      message: error.message || REASON_DEFAULT_MESSAGES.password_change_required,
      shouldInvalidateToken: true,
    };
  }

  if (
    error.status === 403 &&
    (error.code === "COMPANY_NOT_ENABLED" || error.code === "PARTICIPANT_NOT_ENABLED")
  ) {
    return {
      reason: "disabled",
      message: error.message || REASON_DEFAULT_MESSAGES.disabled,
      shouldInvalidateToken: true,
    };
  }

  return {
    message: error.message,
    shouldInvalidateToken: false,
  };
}

export function getTerminationMessageForReason(
  reason: SessionTerminationReason | null,
): string | null {
  if (!reason) return null;
  return REASON_DEFAULT_MESSAGES[reason];
}

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = React.useState<SessionStatus>("restoring");
  const [user, setUser] = React.useState<AuthenticatedSessionUser | null>(null);
  const [terminationReason, setTerminationReason] =
    React.useState<SessionTerminationReason | null>(null);
  const [terminationMessage, setTerminationMessage] = React.useState<
    string | null
  >(null);
  const [restoreError, setRestoreError] = React.useState<string | null>(null);
  const [isSigningOut, setIsSigningOut] = React.useState(false);
  const [sessionEpoch, setSessionEpoch] = React.useState(0);
  const [pendingAuthChallenge, setPendingAuthChallenge] =
    React.useState<PendingAuthChallenge | null>(null);

  // Control estricto de concurrencia: evita que respuestas rezagadas pisen
  // cambios de cuenta o cierres de sesión en la misma pestaña.
  const epochRef = React.useRef(0);
  const mountedRef = React.useRef(true);
  const activeControllerRef = React.useRef<AbortController | null>(null);
  const storageQueueRef = React.useRef<Promise<void>>(Promise.resolve());
  const userRef = React.useRef<AuthenticatedSessionUser | null>(null);
  const lastVerifiedAtRef = React.useRef<number>(0);

  React.useEffect(() => {
    userRef.current = user;
  }, [user]);

  const enqueueStorageOp = React.useCallback((task: () => void) => {
    storageQueueRef.current = storageQueueRef.current
      .then(() => {
        task();
      })
      .catch(() => {
        // Las fallas individuales de almacenamiento se notifican explícitamente
        // en el flujo que invoca la operación.
      });
    return storageQueueRef.current;
  }, []);

  const clearStorageSafely = React.useCallback(async () => {
    await enqueueStorageOp(() => {
      try {
        tabSessionStore.clear();
      } catch {
        // Si sessionStorage está bloqueado, igualmente limpiamos el estado en memoria.
      }
    });
  }, [enqueueStorageOp]);

  const beginExclusiveOperation = React.useCallback(() => {
    epochRef.current += 1;
    activeControllerRef.current?.abort();
    const controller = new AbortController();
    activeControllerRef.current = controller;
    return { epoch: epochRef.current, controller };
  }, []);

  const invalidateLocalSession = React.useCallback(
    async (
      reason: SessionTerminationReason,
      customMessage?: string,
      bumpEpoch = true,
    ) => {
      if (bumpEpoch) {
        epochRef.current += 1;
        activeControllerRef.current?.abort();
        activeControllerRef.current = null;
      }

      userRef.current = null;
      lastVerifiedAtRef.current = 0;

      if (mountedRef.current) {
        setUser(null);
        setStatus("unauthenticated");
        setRestoreError(null);
        setTerminationReason(reason);
        setTerminationMessage(customMessage ?? REASON_DEFAULT_MESSAGES[reason]);
      }

      await clearStorageSafely();
    },
    [clearStorageSafely],
  );

  const verifyCurrentTabSession = React.useCallback(
    async (options: { showRestoring?: boolean; silentIfNetworkError?: boolean } = {}) => {
      const { showRestoring = false, silentIfNetworkError = false } = options;
      const { epoch, controller } = beginExclusiveOperation();

      if (showRestoring && mountedRef.current) {
        setStatus("restoring");
        setUser(null);
        setRestoreError(null);
      }

      let storedToken: string | null = null;
      try {
        storedToken = tabSessionStore.read();
      } catch (error) {
        if (!mountedRef.current || epoch !== epochRef.current) return;
        if (error instanceof SessionStorageUnavailableError) {
          await invalidateLocalSession("storage_unavailable", error.message, false);
        } else {
          await invalidateLocalSession("expired", undefined, false);
        }
        return;
      }

      if (!mountedRef.current || epoch !== epochRef.current) return;

      if (!storedToken) {
        userRef.current = null;
        if (mountedRef.current) {
          setUser(null);
          setStatus("unauthenticated");
          setRestoreError(null);
        }
        return;
      }

      if (isJwtExpiredOrMalformed(storedToken)) {
        try {
          storedToken = await refreshAccessToken(storedToken);
          if (!mountedRef.current || epoch !== epochRef.current) return;
          if (!storedToken) {
            await invalidateLocalSession("expired", REASON_DEFAULT_MESSAGES.expired, false);
            return;
          }
        } catch {
          if (mountedRef.current && epoch === epochRef.current) {
            setStatus("unauthenticated");
            setRestoreError("No se pudo renovar la sesión. Intenta nuevamente.");
          }
          return;
        }
      }

      try {
        const me = await fetchCurrentSession(controller.signal);
        if (!mountedRef.current || epoch !== epochRef.current) return;

        // Verificar que la pestaña conserve todavía el mismo token tras el await.
        let latestToken: string | null = null;
        try {
          latestToken = tabSessionStore.read();
        } catch {
          latestToken = null;
        }
        if (latestToken !== storedToken) return;

        const previousPic =
          userRef.current?.id === me.id ? userRef.current.profilePictureUrl : null;
        const verifiedUser = toSessionUserFromMe(me, previousPic);
        const block = evaluateAccountSessionBlock(verifiedUser);

        if (block) {
          await invalidateLocalSession(block.reason, block.message, false);
          return;
        }

        lastVerifiedAtRef.current = Date.now();
        userRef.current = verifiedUser;
        setUser(verifiedUser);
        setStatus("authenticated");
        setRestoreError(null);
        setTerminationReason(null);
        setTerminationMessage(null);
      } catch (error) {
        if (!mountedRef.current || epoch !== epochRef.current) return;
        if (error instanceof ApiError && error.isAborted) return;

        if (error instanceof ApiError) {
          const mapped = mapApiErrorToReasonAndMessage(error);
          if (mapped.shouldInvalidateToken && mapped.reason) {
            await invalidateLocalSession(mapped.reason, mapped.message, false);
            return;
          }

          if (!silentIfNetworkError) {
            userRef.current = null;
            setUser(null);
            setStatus("unauthenticated");
            setRestoreError(mapped.message);
          }
          return;
        }

        if (!silentIfNetworkError) {
          userRef.current = null;
          setUser(null);
          setStatus("unauthenticated");
          setRestoreError("No se pudo verificar la vigencia de la sesión.");
        }
      }
    },
    [beginExclusiveOperation, invalidateLocalSession],
  );

  // Restauración inicial al montar (hidrata `sessionStorage` solo en cliente).
  React.useEffect(() => {
    mountedRef.current = true;
    void verifyCurrentTabSession({ showRestoring: true });

    const unsubscribeUnauthorized = subscribeApiUnauthorized((code) => {
      if (!mountedRef.current) return;
      const reason = mapUnauthorizedCodeToReason(code);
      void invalidateLocalSession(reason, REASON_DEFAULT_MESSAGES[reason]);
    });

    const handleVisibilityOrFocus = () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
        return;
      }
      if (!userRef.current) return;
      // Evita disparos duplicados consecutivos al alternar pestañas rápidamente.
      if (Date.now() - lastVerifiedAtRef.current < 4_000) return;
      void verifyCurrentTabSession({
        showRestoring: false,
        silentIfNetworkError: true,
      });
    };

    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);

    return () => {
      mountedRef.current = false;
      activeControllerRef.current?.abort();
      unsubscribeUnauthorized();
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
    };
  }, [invalidateLocalSession, verifyCurrentTabSession]);

  const signIn = React.useCallback(
    async (track: AuthPortalTrack, payload: LoginPayload): Promise<SignInResult> => {
      const { epoch, controller } = beginExclusiveOperation();

      try {
        const loginData = await loginWithCredentials(payload, controller.signal, track);
        if (!mountedRef.current || epoch !== epochRef.current) {
          return {
            ok: false,
            message: "La operación fue reemplazada por una acción más reciente.",
          };
        }

        const candidateUser = toSessionUserFromLogin(loginData);

        if (!isRoleAllowedInTrack(candidateUser.role, track)) {
          setPendingAuthChallenge(null);
          const portalMessage =
            track === "participant"
              ? "Esta cuenta no corresponde al portal de estudiantes."
              : "Esta cuenta no corresponde al portal de empresas.";
          return {
            ok: false,
            message: portalMessage,
            blockReason: "wrong_portal",
          };
        }

        const block = evaluateAccountSessionBlock(candidateUser);
        if (block) {
          if (block.reason === "password_change_required") {
            setPendingAuthChallenge({
              kind: "password_change_required",
              transientToken: loginData.token,
              email: candidateUser.email,
              track,
              sharedReviewAccount: Boolean(candidateUser.sharedReviewAccount),
            });
          } else if (
            block.reason === "email_verification_required" &&
            loginData.verificationRequestId
          ) {
            setPendingAuthChallenge({
              kind: "email_verification_required",
              requestId: loginData.verificationRequestId,
              email: candidateUser.email,
              track,
            });
          } else if (block.reason === "registration_review_required") {
            setPendingAuthChallenge({
              kind: "registration_review_required",
              transientToken: loginData.token,
              email: candidateUser.email,
              track,
            });
          } else {
            setPendingAuthChallenge(null);
          }

          await clearStorageSafely();
          return {
            ok: false,
            message: block.message,
            blockReason: block.reason,
          };
        }

        setPendingAuthChallenge(null);

        let writeError: Error | null = null;
        await enqueueStorageOp(() => {
          if (epoch !== epochRef.current) return;
          try {
            tabSessionStore.write(loginData.token);
          } catch (err) {
            writeError =
              err instanceof Error
                ? err
                : new SessionStorageUnavailableError();
          }
        });

        if (writeError) {
          return {
            ok: false,
            message:
              "No fue posible guardar la sesión aislada en esta pestaña. Verifica la configuración del navegador.",
            blockReason: "storage_unavailable",
          };
        }

        if (!mountedRef.current || epoch !== epochRef.current) {
          return {
            ok: false,
            message: "La sesión fue actualizada por otra operación.",
          };
        }

        lastVerifiedAtRef.current = Date.now();
        userRef.current = candidateUser;
        setSessionEpoch((current) => current + 1);
        setUser(candidateUser);
        setStatus("authenticated");
        setRestoreError(null);
        setTerminationReason(null);
        setTerminationMessage(null);

        return { ok: true, user: candidateUser };
      } catch (error) {
        if (mountedRef.current) {
          setPendingAuthChallenge(null);
        }
        if (error instanceof ApiError) {
          if (error.isAborted) {
            return {
              ok: false,
              message: "La solicitud fue cancelada.",
              code: error.code,
            };
          }

          if (error.status === 401) {
            return {
              ok: false,
              status: error.status,
              code: error.code,
              message: error.message || "Credenciales inválidas.",
              blockReason: "invalid_credentials",
            };
          }

          if (error.status === 403) {
            const isPasswordRequired = error.code === "PASSWORD_CHANGE_REQUIRED";
            return {
              ok: false,
              status: error.status,
              code: error.code,
              message: error.message,
              blockReason: isPasswordRequired
                ? "password_change_required"
                : "disabled",
            };
          }

          if (error.kind === "network" || error.kind === "timeout") {
            return {
              ok: false,
              code: error.code,
              message: error.message,
              blockReason: "network",
            };
          }

          if (error.kind === "invalid_response") {
            return {
              ok: false,
              status: error.status,
              code: error.code,
              message: error.message,
              blockReason: "invalid_response",
            };
          }

          return {
            ok: false,
            status: error.status,
            code: error.code,
            message: error.message,
          };
        }

        return {
          ok: false,
          message: "No se pudo completar el inicio de sesión.",
        };
      }
    },
    [beginExclusiveOperation, clearStorageSafely, enqueueStorageOp],
  );

  const signOut = React.useCallback(
    async (
      reason: SessionTerminationReason = "logged_out",
      message?: string,
    ) => {
      if (mountedRef.current) {
        setIsSigningOut(true);
        setPendingAuthChallenge(null);
      }
      try {
        beginExclusiveOperation();
        const expectedToken = tabSessionStore.read();
        const closingToken = expectedToken ? await revokeWebSession(expectedToken) : null;
        if (closingToken !== tabSessionStore.read()) return;
        await invalidateLocalSession(
          reason,
          message ?? REASON_DEFAULT_MESSAGES[reason],
          true,
        );
        if (mountedRef.current) {
          setSessionEpoch((current) => current + 1);
        }
      } finally {
        if (mountedRef.current) setIsSigningOut(false);
      }
    },
    [beginExclusiveOperation, invalidateLocalSession],
  );

  const refreshSession = React.useCallback(
    async ({ background = false }: { background?: boolean } = {}) => {
      await verifyCurrentTabSession({
        showRestoring: !background && !userRef.current,
        silentIfNetworkError: background,
      });
    },
    [verifyCurrentTabSession],
  );

  const clearTerminationNotice = React.useCallback(() => {
    setTerminationReason(null);
    setTerminationMessage(null);
    setRestoreError(null);
  }, []);

  const setPendingReviewToken = React.useCallback(
    (reviewToken: string, email: string) => {
      setPendingAuthChallenge({
        kind: "registration_review_ready",
        reviewToken,
        email,
      });
    },
    [],
  );

  const clearPendingAuthChallenge = React.useCallback(() => {
    setPendingAuthChallenge(null);
  }, []);

  const getSessionEpoch = React.useCallback(() => epochRef.current, []);

  const contextValue = React.useMemo<SessionContextValue>(
    () => ({
      status,
      user,
      sessionEpoch,
      getSessionEpoch,
      terminationReason,
      terminationMessage,
      restoreError,
      isSigningOut,
      pendingAuthChallenge,
      signIn,
      signOut,
      refreshSession,
      clearTerminationNotice,
      setPendingReviewToken,
      clearPendingAuthChallenge,
    }),
    [
      status,
      user,
      sessionEpoch,
      getSessionEpoch,
      terminationReason,
      terminationMessage,
      restoreError,
      isSigningOut,
      pendingAuthChallenge,
      signIn,
      signOut,
      refreshSession,
      clearTerminationNotice,
      setPendingReviewToken,
      clearPendingAuthChallenge,
    ],
  );

  return (
    <SessionContext.Provider value={contextValue}>
      {children}
    </SessionContext.Provider>
  );
}

export function useOptionalSession(): SessionContextValue | null {
  return React.useContext(SessionContext);
}

export function useSession(): SessionContextValue {
  const ctx = React.useContext(SessionContext);
  if (!ctx) {
    throw new Error("useSession debe utilizarse dentro de <SessionProvider>.");
  }
  return ctx;
}
