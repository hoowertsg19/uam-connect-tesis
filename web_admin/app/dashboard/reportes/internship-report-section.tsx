"use client";

import { useCallback, useRef, useState, type FormEvent } from "react";
import { BriefcaseBusiness, FileSpreadsheet, FileText, Filter } from "lucide-react";
import { toast } from "sonner";
import { AdminEmpty, AdminError, AdminLoading, AdminMetric, AdminPagination, SelectField, errorMessage, useAdminQuery } from "@/components/admin/admin-ui";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { dateTime, number, reportDateRange } from "@/lib/adminPresentation";
import { buildInternshipReportQuery, exportInternshipReport, getInternshipReport } from "@/lib/apiClient";
import type { InternshipFilters, InternshipReport, InternshipScope } from "@/lib/internshipReport";

const scopeLabels = { period: "Eventos del período", current: "Estado actual" };
const dimensions = { byCareer: "Carrera", byCompany: "Empresa", byMonth: "Mes" };
type Dimension = keyof typeof dimensions;
const selectFilters = [
  ["companyProfileId", "Empresa"],
  ["programCode", "Carrera"],
  ["status", "Estado actual de pasantía"],
  ["outcome", "Resultado laboral vigente"],
  ["kind", "Tipo de pasantía"],
] as const;
const all = { label: "Sin filtro", value: "*" };

export function InternshipReportSection() {
  const [draft, setDraft] = useState<InternshipFilters>({});
  const [applied, setApplied] = useState<InternshipFilters>({});
  const [validation, setValidation] = useState("");
  const [exporting, setExporting] = useState(false);
  const exportLock = useRef(false);
  const [previousOptions, setPreviousOptions] = useState<InternshipReport["filterOptions"] | null>(null);
  const loader = useCallback(() => getInternshipReport(applied), [applied]);
  const { data, loading, error, refresh } = useAdminQuery(loader);
  const options = data?.filterOptions ?? previousOptions;
  const dirty = String(buildInternshipReportQuery(draft)) !== String(buildInternshipReportQuery(applied));
  const update = (key: keyof InternshipFilters, value: string) => {
    setValidation("");
    setDraft((filters) => ({ ...filters, [key]: value || undefined }));
  };
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const invalid = draft.startDate && draft.endDate ? reportDateRange(draft.startDate, draft.endDate) : null;
    if (invalid) {
      setValidation(invalid);
      return;
    }
    if (data) setPreviousOptions(data.filterOptions);
    if (dirty) setApplied(draft);
    else void refresh();
  };
  const exportsDisabled = !data || loading || !!error || dirty || exporting;
  async function download(format: "xlsx" | "pdf") {
    if (!data || exportsDisabled || exportLock.current) return;
    exportLock.current = true;
    setExporting(true);
    try {
      await exportInternshipReport(format, applied);
      toast.success("El reporte está listo para descargar");
    } catch (issue) {
      toast.error("No pudimos descargar el reporte", { description: errorMessage(issue, "Inténtalo de nuevo.") });
    } finally {
      exportLock.current = false;
      setExporting(false);
    }
  }
  return (
    <section aria-labelledby="internship-report-title" className="grid min-w-0 gap-5">
      <Card className="min-w-0">
        <CardHeader>
          <h2 id="internship-report-title" tabIndex={-1} className="scroll-mt-20 text-lg font-semibold focus-visible:outline-ring">Pasantías y contratación</h2>
          <CardDescription>Seguimiento institucional por empresa, carrera y período.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <form onSubmit={submit} className="grid min-w-0 gap-4" aria-label="Filtros de pasantías y contratación">
            <div className="grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {([["startDate", "Fecha inicial"], ["endDate", "Fecha final"]] as const).map(([key, label]) => (
                <Field key={key} className="min-w-0">
                  <FieldLabel htmlFor={`internship-${key}`}>{label}</FieldLabel>
                  <Input id={`internship-${key}`} type="date" value={draft[key] ?? ""} onChange={(e) => update(key, e.target.value)}
                    aria-invalid={!!validation} aria-describedby={validation ? "internship-range-error" : "internship-date-scope"} />
                </Field>
              ))}
              {selectFilters.map(([key, label]) => (
                <div key={key} className="min-w-0 [&_[data-slot=select-value]]:truncate">
                  <SelectField id={`internship-${key}`} label={label} value={draft[key] ? `=${draft[key]}` : all.value}
                    onChange={(value) => update(key, value === all.value ? "" : value.slice(1))}
                    options={[all, ...(options?.[key] ?? []).map(({ label, value }) => ({ label, value: `=${value}` }))]} disabled={!options} />
                </div>
              ))}
            </div>
            <p id="internship-date-scope" className="text-sm text-muted-foreground">Las fechas solo filtran los eventos del período, en hora de Managua.</p>
            {validation && <p role="alert" id="internship-range-error" className="text-sm text-destructive">{validation}</p>}
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={loading}><Filter data-icon="inline-start" /> Consultar pasantías</Button>
              <Button variant="outline" type="button" onClick={() => { setDraft({}); setValidation(""); }}>Limpiar filtros</Button>
            </div>
          </form>
          <div className="flex flex-wrap gap-2" aria-label="Exportaciones de pasantías">
            <Button variant="outline" type="button" disabled={exportsDisabled} onClick={() => void download("xlsx")}><FileSpreadsheet data-icon="inline-start" /> Descargar Excel de pasantías</Button>
            <Button variant="outline" type="button" disabled={exportsDisabled} onClick={() => void download("pdf")}><FileText data-icon="inline-start" /> Descargar PDF de pasantías</Button>
          </div>
          {dirty && <p role="status" className="text-sm text-muted-foreground">Aplica los filtros para actualizar las cifras y las exportaciones.</p>}
        </CardContent>
      </Card>
      {loading && <AdminLoading rows={2} />}
      {error && <AdminError message={error} onRetry={refresh} />}
      {data && !loading && <InternshipResults key={data.generatedAt} data={data} />}
    </section>
  );
}

function InternshipResults({ data }: { data: InternshipReport }) {
  const [dimension, setDimension] = useState<Dimension>("byCareer");
  const [scope, setScope] = useState<InternshipScope>("period");
  const [page, setPage] = useState(1);
  const tableScope = dimension === "byMonth" ? "period" : scope;
  const rows = data.breakdown[dimension];
  const metrics = data.metrics[tableScope];
  const columns = Object.entries(dimensions).map(([value, label]) => ({ value, label }));
  const { startDate, endDate } = data.filters;
  const periodLabel = [startDate && `Desde ${startDate}`, endDate && `Hasta ${endDate}`].filter(Boolean).join(" · ") || "Todas las fechas";
  return (
    <div className="grid min-w-0 gap-5">
      {(["period", "current"] as const).map((block) => (
        <section key={block} aria-labelledby={`internship-${block}`} className="grid min-w-0 gap-3">
          <div>
            <h3 id={`internship-${block}`} className="font-semibold">{scopeLabels[block]}</h3>
            <p className="text-sm text-muted-foreground">{block === "period" ? periodLabel : dateTime(data.generatedAt)} · {data.notes[block]}</p>
          </div>
          {block === "period" && data.totals.period.commitments === 0 && (
            <AdminEmpty title="Sin eventos en este período" description="Las cifras del período muestran cero para los filtros aplicados." />
          )}
          <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {data.metrics[block].map(({ key, label, definition }) => (
              <AdminMetric key={key} title={label} value={data.totals[block][key]} description={definition} icon={BriefcaseBusiness} />
            ))}
          </div>
        </section>
      ))}
      <Card className="min-w-0">
        <CardHeader>
          <h3 className="font-semibold">Desglose de pasantías y contratación</h3>
          <CardDescription>{data.notes.people} {data.notes.historical}</CardDescription>
        </CardHeader>
        <CardContent className="grid min-w-0 gap-4">
          <div className="grid min-w-0 gap-4 sm:grid-cols-2">
            <SelectField id="internship-group" label="Agrupar por" value={dimension} options={columns}
              onChange={(value) => { setDimension(value as Dimension); setPage(1); }} />
            <SelectField id="internship-scope" label="Cifras del desglose" value={tableScope} disabled={dimension === "byMonth"}
              options={Object.entries(scopeLabels).map(([value, label]) => ({ value, label }))}
              onChange={(value) => { setScope(value as InternshipScope); setPage(1); }} />
          </div>
          {rows.length ? (
            <>
              <div role="region" aria-label={`Desglose por ${dimensions[dimension].toLowerCase()}: ${scopeLabels[tableScope]}`} tabIndex={0}
                className="min-w-0 overflow-x-auto rounded-md border focus-visible:ring-2 focus-visible:ring-ring [&_[data-slot=table-container]]:overflow-visible">
                <Table>
                  <caption className="sr-only">{scopeLabels[tableScope]}</caption>
                  <TableHeader><TableRow>
                    <TableHead scope="col">{dimensions[dimension]}</TableHead>
                    {metrics.map(({ key, label }) => <TableHead scope="col" className="min-w-28 whitespace-normal text-right" key={key}>{label}</TableHead>)}
                  </TableRow></TableHeader>
                  <TableBody>
                    {rows.slice((page - 1) * 10, page * 10).map((row) => (
                      <TableRow key={row.key ?? ""}>
                        <th scope="row" className="min-w-40 max-w-64 p-2 text-left font-medium whitespace-normal [overflow-wrap:anywhere]">{row.label}</th>
                        {metrics.map(({ key }) => {
                          const value = row[tableScope]?.[key];
                          return <TableCell className="text-right tabular-nums" key={key}>{value === undefined ? "—" : number(value)}</TableCell>;
                        })}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              {rows.length > 10 && <AdminPagination page={page} pages={Math.ceil(rows.length / 10)} total={rows.length} busy={false} onChange={setPage} />}
            </>
          ) : <AdminEmpty title="Sin registros para este desglose" description="Selecciona otra agrupación o modifica los filtros." />}
        </CardContent>
      </Card>
    </div>
  );
}
