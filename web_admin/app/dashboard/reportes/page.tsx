"use client";
import { useCallback, useRef, useState } from "react";
import {
  ChartNoAxesCombined,
  FileSpreadsheet,
  FileText,
  Filter,
  BriefcaseBusiness,
  Users,
  CheckCircle2,
  Building2,
  Clock3,
  Loader2,
  Info,
} from "lucide-react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Field, FieldLabel, FieldDescription } from "@/components/ui/field";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import {
  Table,
  TableHeader,
  TableHead,
  TableBody,
  TableCell,
  TableRow,
} from "@/components/ui/table";
import {
  AdminPageHeader,
  AdminError,
  AdminLoading,
  AdminEmpty,
  AdminMetric,
  AdminPagination,
  SelectField,
  useAdminQuery,
  errorMessage,
} from "@/components/admin/admin-ui";
import {
  getReports,
  exportReportFile,
  getInternshipReportsAvailability,
  type ReportsFilterParams,
} from "@/lib/apiClient";
import {
  APPLICATION_STATUS_LABELS,
  reportDateRange,
  number,
  statusLabel,
  dateTime,
} from "@/lib/adminPresentation";
import { toast } from "sonner";
import { getManagementList } from "@/lib/adminManagement";
import { InternshipReportSection } from "./internship-report-section";

function initialFilters() {
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Managua",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const part = (name: string) => parts.find((p) => p.type === name)!.value;
  return {
    startDate: `${part("year")}-01-01`,
    endDate: `${part("year")}-${part("month")}-${part("day")}`,
    career: "",
    modality: "all",
    opportunityType: "all",
    companyProfileId: "all",
    companyLabel: "",
  };
}
function toQuery(
  filters: ReturnType<typeof initialFilters>,
): ReportsFilterParams {
  return {
    startDate: filters.startDate,
    endDate: filters.endDate,
    career: filters.career.trim() || undefined,
    modality: filters.modality === "all" ? undefined : filters.modality,
    opportunityType:
      filters.opportunityType === "all" ? undefined : filters.opportunityType,
    companyProfileId:
      filters.companyProfileId === "all" ? undefined : filters.companyProfileId,
  };
}
export default function ReportsPage() {
  const [draft, setDraft] = useState(initialFilters),
    [applied, setApplied] = useState(initialFilters),
    [validation, setValidation] = useState(""),
    [exporting, setExporting] = useState<"xlsx" | "pdf" | null>(null);
  const exportLock = useRef(false);
  const loader = useCallback(() => getReports(toQuery(applied)), [applied]);
  const { data, loading, error, refresh } = useAdminQuery(loader);
  const internships = useAdminQuery(getInternshipReportsAvailability);
  const [companyPage, setCompanyPage] = useState(1);
  const loadCompanies = useCallback(
    () => getManagementList("companies", { page: companyPage, limit: 20, sort: "name" }),
    [companyPage],
  );
  const companies = useAdminQuery(loadCompanies);
  const companyOptions = (companies.data?.rows ?? []).flatMap((row) =>
    "companyName" in row
      ? [{ value: row.id, label: `${row.companyName} · ${row.nif} · ${row.id.slice(0, 8)}` }]
      : [],
  );
  if (draft.companyProfileId !== "all" && !companyOptions.some(({ value }) => value === draft.companyProfileId)) {
    companyOptions.unshift({ value: draft.companyProfileId, label: draft.companyLabel });
  }
  const dirty =
    JSON.stringify(toQuery(draft)) !== JSON.stringify(toQuery(applied));
  async function download(format: "xlsx" | "pdf") {
    if (exportLock.current || !data || loading || error || dirty) return;
    exportLock.current = true;
    setExporting(format);
    try {
      await exportReportFile(format, toQuery(applied));
      toast.success(
        format === "xlsx"
          ? "Tu reporte en Excel está listo"
          : "Tu reporte en PDF está listo",
        {
          description:
            "La descarga utiliza el período y los filtros de esta consulta.",
        },
      );
    } catch (e) {
      toast.error("No pudimos descargar el reporte", {
        description: errorMessage(e, "Vuelve a intentarlo en unos momentos."),
      });
    } finally {
      exportLock.current = false;
      setExporting(null);
    }
  }
  const update = (key: keyof typeof draft, value: string) =>
    setDraft((previous) => ({ ...previous, [key]: value }));
  const exportsDisabled = !data || loading || !!error || dirty || !!exporting;
  return (
    <div className="grid gap-6">
      <AdminPageHeader
        title="Reportes e indicadores"
        description="Consulta los resultados del programa y convierte los datos en decisiones."
        eyebrow="Análisis institucional"
        icon={ChartNoAxesCombined}
        actions={
          <>
            <Button
              id="btn-exportar-xlsx"
              disabled={exportsDisabled}
              onClick={() => void download("xlsx")}
            >
              {exporting === "xlsx" ? (
                <Loader2 className="animate-spin" />
              ) : (
                <FileSpreadsheet data-icon="inline-start" />
              )}
              Descargar Excel
            </Button>
            <Button
              id="btn-exportar-pdf"
              variant="outline"
              disabled={exportsDisabled}
              onClick={() => void download("pdf")}
            >
              {exporting === "pdf" ? (
                <Loader2 className="animate-spin" />
              ) : (
                <FileText data-icon="inline-start" />
              )}
              Descargar PDF
            </Button>
          </>
        }
      />
      {internships.data?.enabled && (
        <Button variant="outline" asChild className="w-fit max-w-full">
          <a href="#internship-report-title">Pasantías y contratación</a>
        </Button>
      )}
      <Card>
        <CardHeader>
          <CardTitle>Define tu consulta</CardTitle>
          <CardDescription>
            Combina el período, la carrera y el tipo de oportunidad. Las fechas
            corresponden a Nicaragua.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const invalid = reportDateRange(draft.startDate, draft.endDate);
              setValidation(invalid ?? "");
              if (!invalid) {
                if (!dirty) void refresh();
                else setApplied({ ...draft });
              }
            }}
            className="grid gap-5"
          >
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-5">
              <Field data-invalid={!!validation}>
                <FieldLabel htmlFor="report-start">Desde</FieldLabel>
                <Input
                  id="report-start"
                  type="date"
                  required
                  value={draft.startDate}
                  aria-invalid={!!validation}
                  onChange={(e) => update("startDate", e.target.value)}
                />
              </Field>
              <Field data-invalid={!!validation}>
                <FieldLabel htmlFor="report-end">Hasta</FieldLabel>
                <Input
                  id="report-end"
                  type="date"
                  required
                  value={draft.endDate}
                  aria-invalid={!!validation}
                  onChange={(e) => update("endDate", e.target.value)}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="report-career">Carrera</FieldLabel>
                <Input
                  id="report-career"
                  placeholder="Todas las carreras"
                  list="report-careers"
                  value={draft.career}
                  onChange={(e) => update("career", e.target.value)}
                />
                <datalist id="report-careers">
                  {data?.opportunitiesByCareer.map((row) => (
                    <option key={row.career} value={row.career} />
                  ))}
                </datalist>
              </Field>
              <SelectField
                id="report-modality"
                label="Modalidad"
                value={draft.modality}
                onChange={(value) => update("modality", value)}
                options={[
                  { value: "all", label: "Todas" },
                  { value: "ON_SITE", label: "Presencial" },
                  { value: "HYBRID", label: "Híbrida" },
                  { value: "REMOTE", label: "Remota" },
                ]}
              />
              <SelectField
                id="report-type"
                label="Oportunidad"
                value={draft.opportunityType}
                onChange={(value) => update("opportunityType", value)}
                options={[
                  { value: "all", label: "Todas" },
                  { value: "INTERNSHIP", label: "Pasantías" },
                  { value: "VACANCY", label: "Empleos" },
                ]}
              />
            </div>
            <div className="grid gap-3 sm:max-w-xl">
              <SelectField
                id="report-company"
                label="Empresa"
                value={draft.companyProfileId}
                options={[{ value: "all", label: "Todas las empresas" }, ...companyOptions]}
                onChange={(companyProfileId) => {
                  const companyLabel = companyOptions.find(({ value }) => value === companyProfileId)?.label ?? "";
                  setDraft((previous) => ({ ...previous, companyProfileId, companyLabel }));
                }}
              />
              {companies.loading && <p role="status" className="text-sm">Cargando empresas…</p>}
              {companies.error && <AdminError message={companies.error} onRetry={() => void companies.refresh()} />}
              {companies.data && companies.data.pagination.totalPages > 1 && (
                <AdminPagination
                  page={companies.data.pagination.page}
                  pages={companies.data.pagination.totalPages}
                  total={companies.data.pagination.total}
                  busy={companies.loading}
                  onChange={setCompanyPage}
                />
              )}
            </div>
            {validation && (
              <p role="alert" className="text-sm text-destructive">
                {validation}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-4">
              <FieldDescription>
                {dirty
                  ? "Hay cambios pendientes. Aplica los filtros para actualizar los resultados y las descargas."
                  : "Los archivos descargados usarán los filtros aplicados a esta consulta."}
              </FieldDescription>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="ghost"
                  type="button"
                  disabled={!!exporting}
                  onClick={() => {
                    const next = initialFilters();
                    setDraft(next);
                    setApplied(next);
                    setCompanyPage(1);
                    setValidation("");
                  }}
                >
                  Restablecer
                </Button>
                <Button type="submit" disabled={loading || !!exporting}>
                  <Filter data-icon="inline-start" />
                  {loading ? "Consultando…" : "Aplicar filtros"}
                </Button>
              </div>
            </div>
          </form>
        </CardContent>
      </Card>
      {error && <AdminError message={error} onRetry={() => void refresh()} />}
      <div aria-live="polite">
        {loading ? (
          <AdminLoading rows={4} />
        ) : data && !error ? (
          <div className="grid gap-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="admin-section-title">Resultados del período</h2>
              <Badge variant="outline">
                {applied.startDate} al {applied.endDate}
              </Badge>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <AdminMetric
                title="Vacantes publicadas"
                value={data.publishedOpportunities.totalDistinctJobs}
                description="Cada vacante se cuenta una vez, aunque tenga revisiones."
                icon={BriefcaseBusiness}
              />
              <AdminMetric
                title="Postulaciones"
                value={data.applications.totalAttempts}
                description={`${number(data.applications.uniqueParticipants)} participantes en el período.`}
                icon={Users}
              />
              <AdminMetric
                title="Participantes seleccionados"
                value={data.selectedParticipants.uniqueSelectedUsers}
                description={`${number(data.selectedParticipants.totalAcceptedApplications)} postulaciones seleccionadas en total.`}
                icon={CheckCircle2}
              />
              <AdminMetric
                title="Empresas con publicaciones"
                value={data.companyActivity.withPublishedOpportunities}
                description="Organizaciones con oportunidades publicadas."
                icon={Building2}
              />
            </div>
            <div className="grid items-start gap-5 xl:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>Vacantes y postulaciones</CardTitle>
                  <CardDescription>
                    Distribución por tipo de oportunidad y estado del proceso.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="mb-5 flex flex-wrap gap-2">
                    <Badge variant="secondary">
                      {number(data.publishedOpportunities.byType.INTERNSHIP)}{" "}
                      pasantías
                    </Badge>
                    <Badge variant="secondary">
                      {number(data.publishedOpportunities.byType.VACANCY)}{" "}
                      empleos
                    </Badge>
                  </div>
                  <div className="grid gap-6 sm:grid-cols-2">
                    {[
                      {
                        title: "Vacantes",
                        values: data.publishedOpportunities.byStatus,
                        applications: false,
                      },
                      {
                        title: "Postulaciones",
                        values: data.applications.byStatus,
                        applications: true,
                      },
                    ].map((group) => (
                      <section key={group.title}>
                        <h3 className="mb-4 text-xs font-semibold text-muted-foreground">
                          {group.title}
                        </h3>
                        <dl className="grid gap-3">
                          {Object.entries(group.values).map(
                            ([status, count]) => (
                              <div
                                key={status}
                                className="flex items-center justify-between gap-3 border-b pb-3 last:border-0"
                              >
                                <dt className="text-sm text-muted-foreground">
                                  {group.applications
                                    ? (APPLICATION_STATUS_LABELS[status] ??
                                      statusLabel(status))
                                    : statusLabel(status)}
                                </dt>
                                <dd className="font-semibold">
                                  {number(count)}
                                </dd>
                              </div>
                            ),
                          )}
                        </dl>
                      </section>
                    ))}
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>Participación de las empresas</CardTitle>
                  <CardDescription>
                    Registro y aprobación de las organizaciones.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <dl className="grid gap-3">
                    {[
                      ["Registradas", data.companyActivity.registered],
                      ["Aprobadas", data.companyActivity.approved],
                      ["Pendientes de revisión", data.companyActivity.pending],
                      ["Rechazadas", data.companyActivity.rejected],
                    ].map(([label, value]) => (
                      <div
                        key={label}
                        className="flex items-center justify-between gap-3 border-b pb-3 last:border-0"
                      >
                        <dt className="text-sm text-muted-foreground">
                          {label}
                        </dt>
                        <dd className="font-semibold">
                          {number(Number(value))}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>Oportunidades por carrera</CardTitle>
                  <CardDescription>
                    Publicaciones y postulaciones asociadas a cada carrera.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {!data.opportunitiesByCareer.length ? (
                    <AdminEmpty
                      title="Sin resultados por carrera"
                      description="Cambia los filtros o consulta otro período."
                    />
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Carrera</TableHead>
                          <TableHead className="text-right">Vacantes</TableHead>
                          <TableHead className="text-right">
                            Postulaciones
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {data.opportunitiesByCareer.map((row) => (
                          <TableRow key={row.career}>
                            <TableCell className="whitespace-normal">
                              {row.career}
                            </TableCell>
                            <TableCell className="text-right">
                              {number(row.opportunitiesCount)}
                            </TableCell>
                            <TableCell className="text-right">
                              {number(row.applicationsCount)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <div className="flex items-center justify-between gap-3">
                    <CardTitle>Tiempos de respuesta</CardTitle>
                    <Clock3 className="size-5 text-primary" />
                  </div>
                  <CardDescription>
                    Tiempo mediano desde el envío de una postulación.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {[
                      {
                        label: "Primera revisión",
                        value: data.responseTimes.medianHoursToFirstReview,
                        sample: data.responseTimes.sampleSizeReviews,
                      },
                      {
                        label: "Decisión final",
                        value: data.responseTimes.medianHoursToDecision,
                        sample: data.responseTimes.sampleSizeDecisions,
                      },
                    ].map((item) => (
                      <div
                        className="rounded-2xl bg-muted p-5"
                        key={item.label}
                      >
                        <p className="text-sm font-medium">{item.label}</p>
                        <p className="my-3 text-3xl font-semibold">
                          {item.value === null
                            ? "—"
                            : `${number(item.value)} h`}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {number(item.sample)} registros evaluados
                        </p>
                      </div>
                    ))}
                  </div>
                  <p className="mt-4 text-xs text-muted-foreground">
                    Un guion indica que todavía no hay registros suficientes
                    para calcular el tiempo.
                  </p>
                </CardContent>
              </Card>
            </div>
            <Alert>
              <Info />
              <AlertTitle>Cómo interpretar la selección</AlertTitle>
              <AlertDescription>
                Una selección representa una decisión de la empresa dentro de
                UAM Connect; no confirma una contratación laboral. Una persona
                puede tener varias postulaciones seleccionadas y aparece una
                sola vez en el recuento de participantes.
              </AlertDescription>
            </Alert>
            {data.generatedAt && (
              <p className="text-xs text-muted-foreground">
                Última consulta: {dateTime(data.generatedAt)}
              </p>
            )}
          </div>
        ) : null}
      </div>
      {internships.error && <AdminError message={internships.error} onRetry={internships.refresh} />}
      {internships.data?.enabled && <InternshipReportSection />}
    </div>
  );
}
