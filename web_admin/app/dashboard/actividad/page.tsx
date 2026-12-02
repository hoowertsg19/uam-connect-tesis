"use client";
import Link from "next/link";
import { useCallback, useState, type FormEvent } from "react";
import { History, RefreshCw, ArrowUpRight } from "lucide-react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, FieldLabel, FieldGroup } from "@/components/ui/field";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import {
  AdminPageHeader,
  AdminError,
  AdminEmpty,
  AdminLoading,
  AdminPagination,
  SelectField,
  useAdminQuery,
} from "@/components/admin/admin-ui";
import { getAuditLogs } from "@/lib/apiClient";
import {
  EVENT_LABELS,
  eventLabel,
  sourceLabel,
  readableText,
  dateTime,
  reportDateRange,
} from "@/lib/adminPresentation";
const PREFIX: Record<string, string> = {
  APPLICATION: "EV_APP_",
  JOB: "EV_JOB_",
  IDENTITY: "EV_ID_",
  COMPANY: "EV_CO_",
};
const EMPTY = { source: "ALL", type: "ALL", from: "", to: "", search: "" };
export default function ActivityPage() {
  const [draft, setDraft] = useState(EMPTY),
    [filters, setFilters] = useState(EMPTY),
    [page, setPage] = useState(1),
    [validation, setValidation] = useState("");
  const loader = useCallback(
    () => getAuditLogs({ ...filters, page, limit: 20 }),
    [filters, page],
  );
  const { data, loading, error, refresh } = useAdminQuery(loader);
  const types = Object.entries(EVENT_LABELS)
    .filter(
      ([key]) =>
        key.startsWith("EV_") &&
        (draft.source === "ALL" || key.startsWith(PREFIX[draft.source])),
    )
    .map(([value, label]) => ({ value, label }));
  function apply(e: FormEvent) {
    e.preventDefault();
    if (draft.from && draft.to) {
      const range = reportDateRange(draft.from, draft.to);
      if (range) {
        setValidation(range);
        return;
      }
    }
    setValidation("");
    setPage(1);
    setFilters({ ...draft, search: draft.search.trim() });
  }
  return (
    <div className="admin-stack">
      <AdminPageHeader
        title="Actividad"
        description="Encuentra decisiones por fecha, sección o nombre y abre su expediente desde el historial."
        icon={History}
        actions={
          <Button
            variant="outline"
            disabled={loading}
            onClick={() => void refresh()}
          >
            <RefreshCw data-icon="inline-start" />
            Actualizar
          </Button>
        }
      />
      <Card>
        <CardHeader>
          <CardTitle>Filtros de actividad</CardTitle>
          <CardDescription>
            Las fechas y horas corresponden a Nicaragua. Aplica los filtros para
            actualizar el historial.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={apply}>
            <FieldGroup className="admin-report-filters">
              <Field>
                <FieldLabel htmlFor="activity-search">
                  Nombre, correo o motivo
                </FieldLabel>
                <Input
                  id="activity-search"
                  value={draft.search}
                  maxLength={120}
                  onChange={(e) =>
                    setDraft({ ...draft, search: e.target.value })
                  }
                />
              </Field>
              <SelectField
                id="activity-source"
                label="Sección"
                value={draft.source}
                onChange={(source) =>
                  setDraft({ ...draft, source, type: "ALL" })
                }
                options={[
                  { value: "ALL", label: "Todas las secciones" },
                  ...Object.keys(PREFIX).map((value) => ({
                    value,
                    label: sourceLabel(value),
                  })),
                ]}
              />
              <SelectField
                id="activity-type"
                label="Actividad"
                value={draft.type}
                onChange={(type) => setDraft({ ...draft, type })}
                options={[
                  { value: "ALL", label: "Todas las actividades" },
                  ...types,
                ]}
              />
              <Field>
                <FieldLabel htmlFor="activity-from">Desde</FieldLabel>
                <Input
                  type="date"
                  id="activity-from"
                  value={draft.from}
                  onChange={(e) => setDraft({ ...draft, from: e.target.value })}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="activity-to">Hasta</FieldLabel>
                <Input
                  type="date"
                  id="activity-to"
                  value={draft.to}
                  onChange={(e) => setDraft({ ...draft, to: e.target.value })}
                />
              </Field>
              <div className="flex flex-wrap items-end gap-2">
                <Button type="submit" disabled={loading}>
                  Aplicar filtros
                </Button>
                <Button
                  variant="ghost"
                  type="button"
                  onClick={() => {
                    setDraft(EMPTY);
                    setFilters(EMPTY);
                    setPage(1);
                    setValidation("");
                  }}
                >
                  Limpiar
                </Button>
              </div>
            </FieldGroup>
          </form>
          {validation && (
            <Alert variant="destructive" className="mt-5">
              <AlertTitle>Revisa las fechas</AlertTitle>
              <AlertDescription>{validation}</AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>
      {error ? (
        <AdminError message={error} onRetry={() => void refresh()} />
      ) : loading ? (
        <AdminLoading rows={4} />
      ) : (
        data && (
          <Card>
            <CardHeader>
              <CardTitle>Registro de actividad</CardTitle>
              <CardDescription>
                {data.pagination?.total ?? data.events.length} acciones
                encontradas
              </CardDescription>
            </CardHeader>
            <CardContent>
              {data.events.length ? (
                  <ol className="admin-activity-list" aria-label="Acciones registradas">
                  {data.events.map((event) => (
                    <li key={event.id}>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-sm font-semibold">
                            {eventLabel(event.eventType)}
                          </h2>
                          <Badge variant="secondary">
                            {sourceLabel(event.source)}
                          </Badge>
                        </div>
                        <p className="mt-2 text-sm font-medium">
                          {readableText(event.subject)}
                        </p>
                        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                          {readableText(event.summary)}
                        </p>
                        {event.href && (
                          <Button variant="link" asChild className="mt-2">
                            <Link href={event.href}>
                              Abrir expediente
                              <ArrowUpRight data-icon="inline-end" />
                            </Link>
                          </Button>
                        )}
                      </div>
                      <div className="grid gap-2 text-xs text-muted-foreground md:w-56">
                        <p className="break-words">
                          {event.actor || "Equipo UAM"}
                        </p>
                         <time dateTime={event.createdAt}>{dateTime(event.createdAt)}</time>
                      </div>
                    </li>
                  ))}
                </ol>
              ) : (
                <AdminEmpty
                  title="No hay actividad con estos filtros"
                  description="Prueba otras fechas o consulta todas las actividades."
                />
              )}
              <AdminPagination
                page={data.pagination?.page ?? 1}
                pages={data.pagination?.totalPages ?? 1}
                total={data.pagination?.total ?? data.events.length}
                busy={loading}
                onChange={setPage}
              />
            </CardContent>
          </Card>
        )
      )}
    </div>
  );
}
