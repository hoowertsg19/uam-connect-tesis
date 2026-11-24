"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";

import { useOptionalSession } from "@/features/auth/context/session-provider";
import { ApiError } from "@/lib/api";
import { tabSessionStore } from "@/lib/auth/tab-session-store";
import type { CompanySessionSnapshot } from "@/types/company";

function readTokenSafely(): string | null {
  try {
    return tabSessionStore.read();
  } catch {
    return null;
  }
}

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const objectUrl = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = fileName;
    anchor.rel = "noopener noreferrer";
    anchor.style.display = "none";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

interface ActiveRequestEntry {
  captured: CompanySessionSnapshot;
  controller: AbortController;
  abortedBySession: boolean;
}

/**
 * Única guarda canónica de sesión D02 por pestaña para M06 (empresa).
 * Mantiene instantánea síncrona actualizada en cada render y cancela operaciones
 * privadas en vuelo inmediatamente si cambia la identidad, época o aprobación.
 */
export function useCompanySessionGuard() {
  const session = useOptionalSession();
  const latestRef = useRef({
    status: session?.status ?? "unauthenticated",
    userId: session?.user?.id ?? null,
    role: session?.user?.role ?? null,
    approvalStatus: session?.user?.approvalStatus ?? null,
    getEpoch: () => session?.getSessionEpoch?.() ?? session?.sessionEpoch ?? 0,
  });

  const activeRequestsRef = useRef<Set<ActiveRequestEntry>>(new Set());
  const mountedRef = useRef(true);

  const capture = useCallback((): CompanySessionSnapshot | null => {
    if (!mountedRef.current) return null;
    const current = latestRef.current;
    const token = readTokenSafely();
    if (
      current.status !== "authenticated" ||
      !current.userId ||
      current.role !== "COMPANY" ||
      current.approvalStatus !== "APPROVED" ||
      !token
    ) {
      return null;
    }
    return {
      sessionEpoch: current.getEpoch(),
      userId: current.userId,
      role: "COMPANY",
      token,
    };
  }, []);

  const isActive = useCallback((captured: CompanySessionSnapshot | null): boolean => {
    if (!captured || !mountedRef.current) return false;
    const current = latestRef.current;
    const token = readTokenSafely();
    return (
      current.status === "authenticated" &&
      current.role === "COMPANY" &&
      current.approvalStatus === "APPROVED" &&
      current.userId === captured.userId &&
      current.getEpoch() === captured.sessionEpoch &&
      token === captured.token
    );
  }, []);

  // Sincroniza instantánea y cancela activamente operaciones en vuelo tras commit sin tocar refs en render.
  useLayoutEffect(() => {
    latestRef.current = {
      status: session?.status ?? "unauthenticated",
      userId: session?.user?.id ?? null,
      role: session?.user?.role ?? null,
      approvalStatus: session?.user?.approvalStatus ?? null,
      getEpoch: () => session?.getSessionEpoch?.() ?? session?.sessionEpoch ?? 0,
    };
    for (const entry of activeRequestsRef.current) {
      if (!isActive(entry.captured)) {
        entry.abortedBySession = true;
        entry.controller.abort();
      }
    }
  }, [
    isActive,
    session,
    session?.sessionEpoch,
    session?.status,
    session?.user?.approvalStatus,
    session?.user?.id,
    session?.user?.role,
  ]);

  useEffect(() => {
    mountedRef.current = true;
    const requests = activeRequestsRef.current;
    return () => {
      mountedRef.current = false;
      for (const entry of requests) {
        entry.abortedBySession = true;
        entry.controller.abort();
      }
      requests.clear();
    };
  }, []);

  const assertActive = useCallback(
    (captured: CompanySessionSnapshot | null, signal?: AbortSignal): void => {
      if (signal?.aborted || !isActive(captured)) {
        throw new ApiError({
          kind: "aborted",
          code: "SESSION_CHANGED",
          message: "La sesión empresarial cambió durante la operación.",
        });
      }
    },
    [isActive],
  );

  const beginRequest = useCallback(() => {
    const snapshot = capture();
    if (!snapshot) return null;
    const controller = new AbortController();
    const entry: ActiveRequestEntry = { captured: snapshot, controller, abortedBySession: false };
    activeRequestsRef.current.add(entry);
    return {
      snapshot,
      signal: controller.signal,
      finish: () => activeRequestsRef.current.delete(entry),
    };
  }, [capture]);

  const downloadPrivateBlob = useCallback(
    async (
      fetcher: (signal: AbortSignal) => Promise<{ blob: Blob; fileName: string }>,
      signal?: AbortSignal,
    ): Promise<boolean> => {
      const captured = capture();
      assertActive(captured, signal);
      const controller = new AbortController();
      const entry: ActiveRequestEntry = {
        captured: captured!,
        controller,
        abortedBySession: false,
      };
      activeRequestsRef.current.add(entry);
      const onExternalAbort = () => controller.abort();
      signal?.addEventListener("abort", onExternalAbort, { once: true });

      try {
        const { blob, fileName } = await fetcher(controller.signal);
        if (entry.abortedBySession) {
          throw new ApiError({
            kind: "aborted",
            code: "SESSION_CHANGED",
            message: "La sesión empresarial cambió durante la descarga.",
          });
        }
        assertActive(captured, signal);
        triggerBlobDownload(blob, fileName);
        return true;
      } catch (error) {
        if (entry.abortedBySession || !isActive(captured)) {
          throw new ApiError({
            kind: "aborted",
            code: "SESSION_CHANGED",
            message: "La sesión empresarial cambió durante la descarga.",
          });
        }
        throw error;
      } finally {
        activeRequestsRef.current.delete(entry);
        signal?.removeEventListener("abort", onExternalAbort);
      }
    },
    [assertActive, capture, isActive],
  );

  return useMemo(
    () => ({
      capture,
      isActive,
      assertActive,
      downloadPrivateBlob,
      beginRequest,
    }),
    [assertActive, beginRequest, capture, downloadPrivateBlob, isActive],
  );
}
