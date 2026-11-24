"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  useCallback,
  useEffect,
  useState,
  Suspense,
  type FormEvent,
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
import AnimatedContent from "@/components/AnimatedContent";
import { VacancyStatus } from "./vacancy-content";
import {
  AdminPageHeader,
  AdminEmpty,
  AdminError,
  AdminLoading,
  AdminPagination,
  SelectField,
  useAdminQuery,
} from "./admin-ui";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from "@/components/ui/card";
import { Field, FieldLabel, FieldGroup } from "@/components/ui/field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getManagementList, waitingLabel } from "@/lib/adminManagement";
import { statusLabel, dateTime, number } from "@/lib/adminPresentation";
import type { CompanyProfile, Job } from "@/lib/apiClient";
export function ManagementList({ kind }: { kind: "companies" | "jobs" }) {
  return (
    <Suspense fallback={<AdminLoading />}>
      <ManagementContent key={kind} kind={kind} />
    </Suspense>
  );
}
function ManagementContent({ kind }: { kind: "companies" | "jobs" }) {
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
    <div className="grid gap-6">
      <AnimatedContent trigger="mount" distance={16} duration={0.4}>
        <AdminPageHeader
          title={companies ? "Empresas" : "Vacantes"}
          description={
            companies
              ? "Acompaña cada solicitud y consulta las empresas del programa en un mismo lugar."
              : "Revisa nuevas ofertas y consulta el recorrido completo de las oportunidades."
          }
          eyebrow="Gestión del programa"
          icon={companies ? Building2 : BriefcaseBusiness}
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
      </AnimatedContent>
      <Card
        className={
          companies
            ? "admin-management-intro"
            : "admin-management-intro vacancy-list-intro"
        }
      >
        <CardHeader>
          <CardTitle>
            {companies
              ? "Una relación que continúa después de aprobar"
              : "Oportunidades que conectan talento"}
          </CardTitle>
          <CardDescription>
            {companies
              ? "Consulta contactos, publicaciones y decisiones anteriores antes de actuar."
              : "El envío revisado, las observaciones y los cambios permanecen juntos en el expediente."}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          {(companies
            ? ["PENDING", "APPROVED", "REJECTED"]
            : ["PENDING_APPROVAL", "OPEN", "CLOSED"]
          ).map((s) => (
            <Button
              key={s}
              variant={status === s ? "default" : "outline"}
              disabled={loading}
              onClick={() => {
                setStatus(s);
                setPage(1);
              }}
            >
              {statusLabel(s)}{" "}
              <Badge variant="secondary">
                {data ? number(data.counts[s] ?? 0) : "—"}
              </Badge>
            </Button>
          ))}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>
            Encuentra {companies ? "una empresa" : "una vacante"}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit}>
            <FieldGroup className="grid gap-5 md:grid-cols-2 xl:grid-cols-[1.5fr_1fr_1fr_auto] items-end">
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
        </CardContent>
      </Card>
      {error ? (
        <AdminError message={error} onRetry={() => void refresh()} />
      ) : loading ? (
        <AdminLoading />
      ) : data?.rows.length ? (
        <>
          <p className="text-sm text-muted-foreground" role="status">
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
          <div className="admin-management-grid">
            {data.rows.map((row) => {
              const c = row as CompanyProfile,
                j = row as Job,
                state = companies ? c.approvalStatus : j.status;
              return (
                <Card
                  key={row.id}
                  className={
                    companies
                      ? "admin-case-card"
                      : "admin-case-card vacancy-list-card"
                  }
                >
                  <CardHeader>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      {companies ? (
                        <>
                          <Badge variant="secondary">{statusLabel(state)}</Badge>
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
                    {!companies && (
                      <span className="vacancy-list-type">
                        <BriefcaseBusiness
                          className="size-3.5"
                          aria-hidden="true"
                        />
                        {j.opportunityType
                          ? statusLabel(j.opportunityType)
                          : "Oportunidad"}
                        {j.modality && (
                          <>
                            <span aria-hidden="true">·</span>
                            {statusLabel(j.modality)}
                          </>
                        )}
                      </span>
                    )}
                    <CardTitle className="break-words leading-snug">
                      {companies ? c.companyName : j.title}
                    </CardTitle>
                    <CardDescription>
                      {companies ? c.sector : j.companyProfile?.companyName}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="grid gap-2 text-sm text-muted-foreground">
                    <p className={!companies ? "vacancy-list-fact" : undefined}>
                      {!companies && <MapPin aria-hidden="true" />}
                      {companies
                        ? c.location
                        : j.location ||
                          j.companyProfile?.location ||
                          "Ubicación por confirmar"}
                    </p>
                    <p className={!companies ? "vacancy-list-fact" : undefined}>
                      {!companies && <Users aria-hidden="true" />}
                      {companies
                        ? `${number(c._count?.jobs ?? 0)} publicaciones`
                        : `${number(j._count?.applications ?? 0)} postulaciones`}
                    </p>
                    <time>
                      {state === pending ? "Solicitud: " : "Registro: "}
                      {dateTime(row.submittedAt)}
                    </time>
                  </CardContent>
                  <CardFooter className="mt-auto">
                    <Button asChild className="w-full">
                      <Link
                        href={`/dashboard/${companies ? "empresas" : "vacantes"}/${encodeURIComponent(row.id)}?list=${encodeURIComponent(new URLSearchParams({ status, sort, search, page: String(page) }).toString())}`}
                      >
                        Abrir expediente
                        <ArrowUpRight data-icon="inline-end" />
                      </Link>
                    </Button>
                  </CardFooter>
                </Card>
              );
            })}
          </div>
          <AdminPagination
            page={data.pagination.page}
            pages={data.pagination.totalPages}
            total={data.pagination.total}
            busy={loading}
            onChange={setPage}
          />
        </>
      ) : (
        <AdminEmpty
          title="No hay resultados con estos filtros"
          description="Prueba otro estado o cambia la búsqueda."
        />
      )}
    </div>
  );
}
