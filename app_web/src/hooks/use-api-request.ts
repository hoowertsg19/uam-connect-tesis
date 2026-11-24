"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, isAbortLikeError, normalizeApiError } from "@/lib/api/errors";

export interface ApiRequestState<T> {
  data: T | null;
  loading: boolean;
  error: ApiError | null;
}

/**
 * Hook reutilizable para ejecutar llamadas tipadas con estado de carga, error y cancelación automática
 * al desmontar o al lanzar una nueva operación que invalide la anterior.
 */
export function useApiRequest<T>() {
  const [state, setState] = useState<ApiRequestState<T>>({
    data: null,
    loading: false,
    error: null,
  });

  const controllerRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);

  const cancel = useCallback(() => {
    controllerRef.current?.abort();
    controllerRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      controllerRef.current?.abort();
    };
  }, []);

  const execute = useCallback(
    async (task: (signal: AbortSignal) => Promise<T>): Promise<T | null> => {
      controllerRef.current?.abort();
      const controller = new AbortController();
      controllerRef.current = controller;
      const currentId = ++requestIdRef.current;

      setState((prev) => ({
        data: prev.data,
        loading: true,
        error: null,
      }));

      try {
        const result = await task(controller.signal);
        if (controller.signal.aborted || currentId !== requestIdRef.current) {
          return null;
        }
        setState({ data: result, loading: false, error: null });
        return result;
      } catch (error) {
        if (
          controller.signal.aborted ||
          currentId !== requestIdRef.current ||
          isAbortLikeError(error)
        ) {
          return null;
        }
        const normalized = normalizeApiError(error);
        setState((prev) => ({
          data: prev.data,
          loading: false,
          error: normalized,
        }));
        return null;
      }
    },
    [],
  );

  const reset = useCallback(() => {
    cancel();
    requestIdRef.current += 1;
    setState({ data: null, loading: false, error: null });
  }, [cancel]);

  return {
    ...state,
    execute,
    cancel,
    reset,
  };
}
