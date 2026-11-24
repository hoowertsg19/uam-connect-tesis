"use client";

import { useCallback, useEffect } from "react";
import { useApiRequest } from "@/hooks/use-api-request";

export function useDashboardResource<T>(load: (signal: AbortSignal) => Promise<T>) {
  const { execute, ...state } = useApiRequest<T>();
  const reload = useCallback(() => execute(load), [execute, load]);
  useEffect(() => { void reload(); }, [reload]);
  return { ...state, reload };
}
