"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  type ReactNode,
} from "react";

import { useOptionalSession } from "@/features/auth/context/session-provider";
import { useApiRequest } from "@/hooks/use-api-request";
import { normalizeApiError } from "@/lib/api";

import {
  getCompanyNotificationInbox,
  markAllCompanyNotificationsRead,
  markCompanyNotificationRead,
  type CompanyNotificationInbox,
} from "./notifications-api";
import { useCompanySessionGuard } from "./session-guard";

function useCompanyInboxState() {
  const { execute, data, loading, error } = useApiRequest<{
    inbox: CompanyNotificationInbox;
    notice: string;
  }>();
  const guard = useCompanySessionGuard();
  const inFlightRef = useRef(0);
  const queueRef = useRef<Promise<unknown>>(Promise.resolve());
  const lastFetched = useRef(0);

  const perform = useCallback(
    (
      task: (
        signal: AbortSignal,
        assertSameSession: () => void,
      ) => Promise<{ inbox: CompanyNotificationInbox; notice: string }>,
      options: { coalesceIfBusy?: boolean } = {},
    ): Promise<{ inbox: CompanyNotificationInbox; notice: string } | null> => {
      if (options.coalesceIfBusy && inFlightRef.current > 0) {
        return Promise.resolve(null);
      }
      const snapshot = guard.capture();
      if (!snapshot) return Promise.resolve(null);

      inFlightRef.current += 1;
      const run = queueRef.current.then(
        async () => {
          try {
            if (!guard.isActive(snapshot)) return null;
            return await execute(async (signal) => {
              const assertSameSession = () => guard.assertActive(snapshot, signal);
              assertSameSession();
              const result = await task(signal, assertSameSession);
              assertSameSession();
              lastFetched.current = Date.now();
              return result;
            });
          } finally {
            inFlightRef.current = Math.max(0, inFlightRef.current - 1);
          }
        },
        () => {
          inFlightRef.current = Math.max(0, inFlightRef.current - 1);
          return null;
        },
      );
      queueRef.current = run;
      return run;
    },
    [execute, guard],
  );

  const refresh = useCallback(
    async (options: { background?: boolean } = {}) => {
      await perform(
        async (signal) => ({
          inbox: await getCompanyNotificationInbox(signal),
          notice: "",
        }),
        { coalesceIfBusy: options.background },
      );
    },
    [perform],
  );

  const markRead = useCallback(
    async (notificationId?: string): Promise<boolean> => {
      const result = await perform(async (signal, assertSameSession) => {
        let uncertain = false;
        try {
          if (notificationId) {
            await markCompanyNotificationRead(notificationId, signal);
          } else {
            await markAllCompanyNotificationsRead(signal);
          }
        } catch (cause) {
          assertSameSession();
          const normalized = normalizeApiError(cause);
          if (normalized.status === 401 || normalized.status === 403) {
            throw normalized;
          }
          uncertain = true;
        }
        assertSameSession();
        const inbox = await getCompanyNotificationInbox(signal);
        const confirmed = notificationId
          ? inbox.notifications.find((item) => item.id === notificationId)?.isRead === true
          : inbox.unreadCount === 0;
        return {
          inbox,
          notice: confirmed
            ? "Lectura actualizada."
            : uncertain
              ? "El buzón se actualizó. Algunos avisos siguen sin leer."
              : "El buzón se actualizó con los avisos más recientes.",
        };
      });
      if (!result) return false;
      return notificationId
        ? result.inbox.notifications.find((item) => item.id === notificationId)?.isRead === true
        : result.inbox.unreadCount === 0;
    },
    [perform],
  );

  useEffect(() => {
    void refresh();
    const onFocusOrVisible = () => {
      if (document.visibilityState === "hidden" || Date.now() - lastFetched.current < 4_000) {
        return;
      }
      void refresh({ background: true });
    };
    window.addEventListener("focus", onFocusOrVisible);
    document.addEventListener("visibilitychange", onFocusOrVisible);
    return () => {
      window.removeEventListener("focus", onFocusOrVisible);
      document.removeEventListener("visibilitychange", onFocusOrVisible);
    };
  }, [refresh]);

  return {
    inbox: data?.inbox ?? null,
    unreadCount: error ? undefined : data?.inbox.unreadCount,
    notice: data?.notice ?? "",
    loading,
    error,
    refresh,
    markRead,
  };
}

type CompanyNotificationsContextValue = ReturnType<typeof useCompanyInboxState>;

const CompanyNotificationsContext = createContext<CompanyNotificationsContextValue | null>(null);

function CompanyInboxBoundary({ children }: { children: ReactNode }) {
  const state = useCompanyInboxState();
  return (
    <CompanyNotificationsContext.Provider value={state}>
      {children}
    </CompanyNotificationsContext.Provider>
  );
}

/**
 * Proveedor de notificaciones empresariales aislado por cuenta y época D02.
 * No ejecuta ninguna solicitud cuando la sesión no pertenece a una empresa `APPROVED`.
 */
export function CompanyNotificationsProvider({ children }: { children: ReactNode }) {
  const session = useOptionalSession();
  if (
    session?.status !== "authenticated" ||
    !session.user ||
    session.user.role !== "COMPANY" ||
    session.user.approvalStatus !== "APPROVED"
  ) {
    return children;
  }
  return (
    <CompanyInboxBoundary key={`${session.user.id}:${session.sessionEpoch}`}>
      {children}
    </CompanyInboxBoundary>
  );
}

export function useCompanyNotifications() {
  return useContext(CompanyNotificationsContext);
}
