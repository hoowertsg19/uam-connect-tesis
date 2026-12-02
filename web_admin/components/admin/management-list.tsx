"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  useCallback,
  useEffect,
  useState,
  Suspense,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  Building2,
  BriefcaseBusiness,
  ArrowUpRight,
  Clock3,
  MapPin,
  Users,
  Search,
  RefreshCw,
} from "lucide-react";
import { VacancyStatus } from "./vacancy-content";
import { AdminViewSwitch } from "./admin-view-switch";
import {
  AdminPageHeader,
  AdminEmpty,
  AdminError,
  AdminLoading,
  AdminPagination,
  SelectField,
  useAdminQuery,
} from "./admin-ui";
import { Field, FieldLabel, FieldGroup } from "@/components/ui/field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getManagementList, waitingLabel } from "@/lib/adminManagement";
import { statusLabel, dateTime, number } from "@/lib/adminPresentation";
import type { CompanyProfile, Job } from "@/lib/apiClient";
export function ManagementList({ kind, actions, related }: { kind: "companies" | "jobs"; actions?: ReactNode; related?: ReactNode }) {
  return (
    <Suspense fallback={<AdminLoading />}>
      <ManagementContent key={kind} kind={kind} actions={actions} related={related} />
    </Suspense>
  );
}
function ManagementContent({ kind, actions, related }: { kind: "companies" | "jobs"; actions?: ReactNode; related?: ReactNode }) {
  const params = useSearchParams();
  const companies = kind === "companies",
    pending = companies ? "PENDING" : "PENDING_APPROVAL";
  const [status, setStatus] = useState(params.get("status") || pending),
    [sort, setSort] = useState(params.get("sort") || "oldest"),
    [draft, setDraft] = useState(params.get("search") || ""),
    [search, setSearch] = useState(params.get("search") || ""),
    [page, setPage] = useState(Math.max(1, Number(params.get("page")) || 1));
  const loader = useCallback(
    () => getManagementList(kind, { status, sort, search, page, limit: 12 }),
    [kind, status, sort, search, page],
  );
  const { data, loading, error, refresh } = useAdminQuery(loader);
  useEffect(() => {
    const query = new URLSearchParams({
      status,
      sort,
      search,
      page: String(page),
    });
    window.history.replaceState(
      null,
      "",
      window.location.pathname + "?" + query,
    );
  }, [status, sort, search, page]);
  const statuses = companies
    ? ["ALL", "PENDING", "APPROVED", "REJECTED"]
    : [
        "ALL",
        "PENDING_APPROVAL",
        "OPEN",
        "PAUSED",
        "CLOSED",
        "ARCHIVED",
        "REJECTED",
        "DRAFT",
      ];
  function submit(e: FormEvent) {
    e.preventDefault();
    setSearch(draft.trim());
    setPage(1);
  }
  return (
    <div className="admin-stack">
        <AdminPageHeader
          title={companies ? "Empresas" : "Vacantes"}
          description={
            companies
              ? "Revisa solicitudes de acceso y consulta los expedientes de empresas aprobadas o rechazadas."
              : "Revisa ofertas pendientes y consulta las publicaciones, postulaciones e historial de cada vacante."
          }
          icon={companies ? Building2 : BriefcaseBusiness}
          actions={
            <>{actions}<Button
              variant="outline"
              disabled={loading}
              onClick={() => void refresh()}
            >
              <RefreshCw data-icon="inline-start" />
              Actualizar
            </Button></>
          }
        />
      {related}
      <section className="admin-directory" aria-label="Filtros y resultados">
        <div className="admin-directory-toolbar">
          <AdminViewSwitch label="Vistas frecuentes" value={status}>
          {(companies
            ? ["PENDING", "APPROVED", "REJECTED"]
            : ["PENDING_APPROVAL", "OPEN", "CLOSED"]
          ).map((s) => (
            <Button
              key={s}
              variant="ghost"
              aria-pressed={status === s}
              disabled={loading}
              onClick={() => {
                setStatus(s);
                setPage(1);
              }}
            >
              {statusLabel(s)}{" "}
              <Badge variant="secondary" className="admin-view-count">
                {data ? number(data.counts[s] ?? 0) : "—"}
              </Badge>
            </Button>
          ))}
          </AdminViewSwitch>
          <form onSubmit={submit}>
            <FieldGroup className="admin-management-filters">
              <Field>
                <FieldLabel htmlFor="management-search">Buscar</FieldLabel>
                <Input
                  id="management-search"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  maxLength={120}
                  placeholder={
                    companies
                      ? "Nombre, contacto, NIF o sector"
                      : "Título o empresa"
                  }
                />
              </Field>
              <SelectField
                id="management-status"
                label="Estado"
                value={status}
                onChange={(v) => {
                  setStatus(v);
                  setPage(1);
                }}
                options={statuses.map((value) => ({
                  value,
                  label:
                    value === "ALL" ? "Todos los estados" : statusLabel(value),
                }))}
              />
              <SelectField
                id="management-sort"
                label="Orden"
                value={sort}
                onChange={(v) => {
                  setSort(v);
                  setPage(1);
                }}
                options={[
                  { value: "oldest", label: "Más antiguas primero" },
                  { value: "newest", label: "Más recientes primero" },
                  { value: "name", label: "Orden alfabético" },
                ]}
              />
              <Button type="submit" disabled={loading}>
                <Search data-icon="inline-start" />
                Buscar
              </Button>
            </FieldGroup>
          </form>
        </div>
      {error ? (
        <div className="admin-directory-inset"><AdminError message={error} onRetry={() => void refresh()} /></div>
      ) : loading ? (
        <div className="admin-directory-inset"><AdminLoading /></div>
      ) : data?.rows.length ? (
        <>
          <p className="admin-management-count" role="status">
            {number(data.pagination.total)}{" "}
            {companies
              ? data.pagination.total === 1
                ? "empresa"
                : "empresas"
              : data.pagination.total === 1
                ? "vacante"
                : "vacantes"}{" "}
            · {status === "ALL" ? "Todos los estados" : statusLabel(status)}
          </p>
          <ul className="admin-management-results">
            {data.rows.map((row) => {
              const c = row as CompanyProfile,
                j = row as Job,
                state = companies ? c.approvalStatus : j.status,
                name = companies ? c.companyName : j.title,
                href = `/dashboard/${companies ? "empresas" : "vacantes"}/${encodeURIComponent(row.id)}?list=${encodeURIComponent(new URLSearchParams({ status, sort, search, page: String(page) }).toString())}`;
              return (
                <li key={row.id} className="admin-management-row">
                  <div className="admin-directory-identity">
                    <h2><Link href={href} className="admin-directory-link">{name}
                      <ArrowUpRight className="admin-record-arrow" aria-hidden="true" />
                    </Link></h2>
                    <p>{companies ? c.sector : j.companyProfile?.companyName}</p>
                    {!companies && <p className="vacancy-list-type">
                      {j.opportunityType ? statusLabel(j.opportunityType) : "Oportunidad"}
                      {j.modality ? ` · ${statusLabel(j.modality)}` : ""}
                    </p>}
                  </div>
                  <div className="admin-directory-identity">
                    <p className="vacancy-list-fact"><MapPin aria-hidden="true" />
                      {companies ? c.location : j.location || j.companyProfile?.location || "Ubicación por confirmar"}
                    </p>
                    <p className="vacancy-list-fact"><Users aria-hidden="true" />
                      {companies ? `${number(c._count?.jobs ?? 0)} publicaciones` : `${number(j._count?.applications ?? 0)} postulaciones`}
                    </p>
                  </div>
                  <div className="admin-directory-identity">
                    <div className="admin-row-actions">
                      {companies ? (
                        <>
                          <span className="admin-status" data-tone={state === "APPROVED" ? "success" : state === "REJECTED" ? "danger" : "warning"}>{statusLabel(state)}</span>
                          {c.approvalStatus === "APPROVED" && c.operationStatus && (
                            <Badge variant="outline">{c.operationStatus === "SUSPENDED" ? "Suspendida" : "Habilitada"}</Badge>
                          )}
                        </>
                      ) : (
                        <VacancyStatus state={state} />
                      )}
                      {state === pending && (
                        <span
                          className={
                            row.waitingHours >= 72
                              ? "admin-waiting-attention"
                              : "admin-waiting"
                          }
                        >
                          <Clock3 className="size-3.5" />
                          {waitingLabel(row.waitingHours)}
                        </span>
                      )}
                    </div>
                    <time dateTime={row.submittedAt}>
                      {state === pending ? "Solicitud: " : "Registro: "}
                      {dateTime(row.submittedAt)}
                    </time>
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="admin-management-pagination"><AdminPagination
            page={data.pagination.page}
            pages={data.pagination.totalPages}
            total={data.pagination.total}
            busy={loading}
            onChange={setPage}
          /></div>
        </>
      ) : (
        <div className="admin-directory-inset"><AdminEmpty
          title="No hay resultados con estos filtros"
          description="Prueba otro estado o cambia la búsqueda."
        /></div>
      )}
      </section>
    </div>
  );
}
