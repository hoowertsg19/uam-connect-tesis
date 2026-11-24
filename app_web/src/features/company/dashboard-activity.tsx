"use client";

import { useEffect, useState } from "react";

import { ErrorState } from "@/components/shared/error-state";
import { LoadingState } from "@/components/shared/loading-state";
import { normalizeApiError } from "@/lib/api";

import { getCompanyDashboardActivity, type CompanyDashboardDay } from "./company-api";
import { useCompanySessionGuard } from "./session-guard";

const shortDay = new Intl.DateTimeFormat("es-NI", { weekday: "short", timeZone: "UTC" });
const fullDay = new Intl.DateTimeFormat("es-NI", { dateStyle: "full", timeZone: "UTC" });

type ActivityState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; days: CompanyDashboardDay[] };

export function CompanyDashboardActivity({ refresh }: { refresh: number }) {
  const guard = useCompanySessionGuard();
  const [state, setState] = useState<ActivityState>({ status: "loading" });
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const snapshot = guard.capture();
    if (!snapshot) return () => controller.abort();
    void Promise.resolve().then(async () => {
      if (controller.signal.aborted || !guard.isActive(snapshot)) return;
      setState({ status: "loading" });
      try {
        const data = await getCompanyDashboardActivity(controller.signal);
        if (guard.isActive(snapshot) && !controller.signal.aborted) {
          if (!Array.isArray(data.days) || data.days.length !== 7) {
            setState({ status: "error", message: "Los datos de la semana están incompletos." });
            return;
          }
          setState({ status: "ready", days: data.days });
        }
      } catch (cause) {
        const error = normalizeApiError(cause);
        if (guard.isActive(snapshot) && !controller.signal.aborted && !error.isAborted) {
          setState({ status: "error", message: error.message });
        }
      }
    });
    return () => controller.abort();
  }, [guard, refresh, retry]);

  const days = state.status === "ready" ? state.days : [];
  const total = days.reduce((sum, day) => sum + day.count, 0);
  const max = Math.max(1, ...days.map((day) => day.count));

  return (
    <section className="company-panel grid min-w-0 gap-3" aria-labelledby="company-week-heading">
      <h2 id="company-week-heading" className="text-lg font-bold text-[#073F4B]">Esta semana</h2>
      {state.status === "loading" && <LoadingState title="Cargando postulaciones por día..." />}
      {state.status === "error" && (
        <ErrorState title="No pudimos cargar la actividad semanal" description={state.message}
          onRetry={() => setRetry((previous) => previous + 1)} />
      )}
      {state.status === "ready" && (
        <>
          <p className="text-sm text-uam-muted">
            {total === 0 ? "Sin postulaciones nuevas" : `${total} ${total === 1 ? "postulación nueva" : "postulaciones nuevas"}`}
            {" · Últimos siete días (Managua)"}
          </p>
          <ul className="grid grid-cols-7 gap-1.5 text-center" aria-label="Postulaciones recibidas por día">
            {days.map(({ date, count }) => (
              <li key={date} className="grid min-w-0 gap-1 text-xs font-medium text-[#073F4B]">
                <span className="sr-only">{fullDay.format(new Date(date))}: {count} {count === 1 ? "postulación" : "postulaciones"}</span>
                <span aria-hidden="true" className="grid gap-1">
                  <span className="break-all tabular-nums">{count}</span>
                  <span className="relative block h-20 overflow-hidden rounded-md bg-[#EFF4F5]">
                    <span className="absolute inset-x-0 bottom-0 rounded-md bg-[#008697]"
                      style={{ height: `${(count / max) * 100}%` }} />
                  </span>
                  <span className="truncate">{shortDay.format(new Date(date))}</span>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
