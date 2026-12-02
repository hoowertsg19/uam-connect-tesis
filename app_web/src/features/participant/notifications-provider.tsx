"use client";

import { createContext, useCallback, useContext, useEffect, useRef, type ReactNode } from "react";
import { useOptionalSession } from "@/features/auth/context/session-provider";
import { useApiRequest } from "@/hooks/use-api-request";
import { ApiError, normalizeApiError } from "@/lib/api";
import { tabSessionStore } from "@/lib/auth/tab-session-store";
import { getNotificationInbox, markAllNotificationsRead, markNotificationRead, type NotificationInbox } from "./notifications-api";

function useInboxState() {
  const { execute, data, loading, error } = useApiRequest<{ inbox: NotificationInbox; notice: string }>();
  const busy = useRef(false);
  const lastRead = useRef(0);

  const perform = useCallback(async (task: (signal: AbortSignal, checkSession: () => void) => Promise<{ inbox: NotificationInbox; notice: string }>) => {
    if (busy.current) return null;
    busy.current = true;
    const token = tabSessionStore.read();
    try {
      return await execute(async (signal) => {
        const checkSession = () => {
          if (signal.aborted || token !== tabSessionStore.read()) throw new ApiError({ kind: "aborted", message: "La sesión cambió." });
        };
        checkSession();
        const result = await task(signal, checkSession);
        checkSession();
        lastRead.current = Date.now();
        return result;
      });
    } finally {
      busy.current = false;
    }
  }, [execute]);

  const refresh = useCallback(() => perform(async (signal) => ({
    inbox: await getNotificationInbox(signal), notice: "",
  })), [perform]);

  const read = useCallback(async (id?: string) => {
    const result = await perform(async (signal, checkSession) => {
      let uncertain = false;
      try {
        if (id) await markNotificationRead(id, signal);
        else await markAllNotificationsRead(signal);
      } catch (cause) {
        checkSession();
        const error = normalizeApiError(cause);
        if (error.status === 401 || error.status === 403) throw error;
        uncertain = true;
      }
      checkSession();
      const inbox = await getNotificationInbox(signal);
      const confirmed = id
        ? inbox.notifications.find((item) => item.id === id)?.isRead === true
        : inbox.unreadCount === 0;
      return { inbox, notice: confirmed ? "Lectura actualizada." : uncertain
        ? "El buzón se actualizó. Algunos avisos siguen sin leer."
        : "El buzón se actualizó con los avisos más recientes." };
    });
    return Boolean(result && (id ? result.inbox.notifications.find((item) => item.id === id)?.isRead : true));
  }, [perform]);

  useEffect(() => {
    // En desarrollo, React repite el montaje de efectos. Evita iniciar una
    // solicitud que esa primera limpieza abortaría antes del montaje efectivo.
    let mounted = true;
    queueMicrotask(() => { if (mounted) void refresh(); });
    const onFocus = () => {
      if (document.visibilityState === "hidden" || Date.now() - lastRead.current < 4000) return;
      void refresh();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      mounted = false;
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [refresh]);

  return {
    inbox: data?.inbox ?? null, notice: data?.notice ?? "",
    loading, error,
    refresh, read,
  };
}
type InboxState = ReturnType<typeof useInboxState>;
const NotificationsContext = createContext<InboxState | null>(null);

function InboxForAccount({ children }: { children: ReactNode }) {
  const state = useInboxState();
  return <NotificationsContext.Provider value={state}>{children}</NotificationsContext.Provider>;
}

export function ParticipantNotificationsProvider({ children }: { children: ReactNode }) {
  const session = useOptionalSession();
  if (session?.status !== "authenticated" || !session.user || !["STUDENT", "ALUMNI"].includes(session.user.role)) return children;
  return <InboxForAccount key={session.user.id}>{children}</InboxForAccount>;
}

export function useParticipantNotifications() {
  return useContext(NotificationsContext);
}
