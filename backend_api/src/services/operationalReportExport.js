"use strict";
const { section } = require("./institutionalInternshipReport");
const internshipTitle = "Pasantías y contratación";
const internshipSubtitle = "Seguimiento institucional de pasantías y resultados laborales";
const scopeTitle = {
  period: "Eventos del período",
  current: "Estado actual",
};

function internshipRows(data) {
  const rows = [];
  const add = (group, metric, value) => rows.push({ group, metric, value });
  add("Contexto", "Generado en", data.generatedAt);
  add("Contexto", "Zona horaria", data.timezone);
  add("Contexto", scopeTitle.period, data.notes.period);
  add("Contexto", scopeTitle.current, data.notes.current);
  add("Contexto", "Personas, matrículas y pasantías", data.notes.people);
  add("Contexto", "Históricas sin conciliar", data.notes.historical);
  for (const { label, value } of data.appliedFilters) add("Filtros", label, value ?? "Sin filtro");
  function appendMetrics(group, values, scope) {
    for (const { key, label } of data.metrics[scope]) add(group, label, values[key]);
  }
  for (const [scope, title] of Object.entries(scopeTitle)) appendMetrics(title, data.totals[scope], scope);
  for (const [dimension, title] of [["byCareer", "Carrera"], ["byCompany", "Empresa"], ["byMonth", "Mes"]]) {
    const breakdown = data.breakdown[dimension];
    if (!breakdown.length) add(`Desglose por ${title.toLowerCase()}`, "Registros", "Sin registros");
    breakdown.forEach((entry, index) => {
      const group = dimension === "byMonth" ? `Mes ${entry.key}` : `${title} ${index + 1}`;
      add(`${group} · Período`, title, entry.label);
      appendMetrics(`${group} · Período`, entry.period, "period");
      if (entry.current) {
        add(`${group} · Actual`, title, entry.label);
        appendMetrics(`${group} · Actual`, entry.current, "current");
      }
    });
  }
  for (const [scope, title] of Object.entries(scopeTitle)) {
    for (const { label, definition } of data.metrics[scope]) add(`Definiciones · ${title}`, label, definition);
  }
  return rows;
}
// Un mismo conjunto de filas alimenta ambos formatos; no recorta carreras ni filtros.
function reportRows(data) {
  if (data.section === section) return internshipRows(data);
  const groups = {
    publishedOpportunities: "1. Oportunidades publicadas",
    "publishedOpportunities.byType": "1. Oportunidades por tipo",
    "publishedOpportunities.byStatus": "1. Oportunidades por estado",
    applications: "2. Postulaciones",
    "applications.byStatus": "2. Postulaciones por estado",
    companyActivity: "3. Empresas",
    selectedParticipants: "4. Participantes seleccionados",
    "selectedParticipants.byOpportunityType": "4. Seleccionados por tipo",
    responseTimes: "5. Tiempos de respuesta",
  };
  const labels = {
    timezone: "Zona horaria",
    generatedAt: "Generado en",
    startDate: "Fecha inicial",
    endDate: "Fecha final",
    career: "Carrera",
    modality: "Modalidad",
    opportunityType: "Tipo de oportunidad",
    companyProfileId: "Identificador de empresa",
    totalDistinctJobs: "Oportunidades distintas",
    VACANCY: "Vacantes laborales",
    INTERNSHIP: "Pasantías",
    OPEN: "Abiertas",
    PAUSED: "Pausadas",
    CLOSED: "Cerradas",
    ARCHIVED: "Archivadas",
    DRAFT: "Borradores",
    PENDING_APPROVAL: "Pendientes de aprobación",
    REJECTED: "Rechazadas",
    PENDING: "Recibidas",
    REVIEWING: "En revisión",
    ACCEPTED: "Seleccionadas",
    WITHDRAWN: "Retiradas",
    totalAttempts: "Postulaciones totales",
    uniqueParticipants: "Participantes únicos",
    registered: "Registradas",
    approved: "Aprobadas",
    rejected: "Rechazadas",
    pending: "Pendientes",
    withPublishedOpportunities: "Con oportunidades publicadas",
    uniqueSelectedUsers: "Participantes únicos seleccionados",
    totalAcceptedApplications: "Postulaciones seleccionadas",
    scopeDisclaimer: "Alcance del indicador",
    medianHoursToFirstReview: "Mediana de horas hasta primera revisión",
    medianHoursToDecision: "Mediana de horas hasta decisión final",
    sampleSizeReviews: "Cantidad de primeras revisiones",
    sampleSizeDecisions: "Cantidad de decisiones finales",
  };
  const friendlyValue = (metric, value) =>
    metric === "scopeDisclaimer"
      ? "Selecciones registradas en UAM Connect; no confirman una contratación formal."
      : ["modality", "opportunityType", "status"].includes(metric)
        ? {
            ON_SITE: "Presencial",
            HYBRID: "Híbrida",
            REMOTE: "Remota",
            VACANCY: "Empleo",
            INTERNSHIP: "Pasantía",
            OPEN: "Activa",
            PENDING_APPROVAL: "Pendiente de revisión",
            CLOSED: "Cerrada",
            ARCHIVED: "Archivada",
          }[value] || value
        : value;
  const rows = [];
  const add = (group, metric, value) =>
    rows.push({
      group: groups[group] || group,
      metric:
        group === "applications.byStatus" && metric === "REJECTED"
          ? "No seleccionadas"
          : labels[metric] || metric,
      value: friendlyValue(metric, value) ?? "Sin muestra",
    });
  add("Contexto", "timezone", data.timezone);
  add("Contexto", "generatedAt", data.generatedAt);
  for (const [k, v] of Object.entries(data.filters || {}))
    add("Filtros", k, v ?? "Todos");
  for (const group of [
    "publishedOpportunities",
    "applications",
    "companyActivity",
    "selectedParticipants",
    "responseTimes",
  ]) {
    for (const [k, v] of Object.entries(data[group])) {
      if (v && typeof v === "object")
        for (const [sub, value] of Object.entries(v))
          add(group + "." + k, sub, value);
      else add(group, k, v);
    }
  }
  for (const item of data.opportunitiesByCareer)
    add("Carreras", item.career, item.opportunitiesCount);
  for (const item of data.opportunitiesByCareer)
    add("Postulaciones por carrera", item.career, item.applicationsCount);
  const ordered = new Map();
  for (const row of rows) {
    if (!ordered.has(row.group)) ordered.set(row.group, []);
    ordered.get(row.group).push(row);
  }
  return [...ordered.values()].flat();
}
async function buildXlsxReportBuffer(data) {
  const D = require("./reportDesign");
  const book = D.workbook();
  if (data.section === section) {
    const sheet = D.baseSheet(book, internshipTitle, [34, 48, 57]);
    D.title(sheet, book, internshipTitle, internshipSubtitle);
    D.table(sheet, ["Grupo", "Indicador / filtro", "Valor"], reportRows(data).map(({ group, metric, value }) => [
      group, metric, metric === "Generado en" ? D.localDate(value) : value,
    ]), { numericColumns: [3] });
    return Buffer.from(await book.xlsx.writeBuffer());
  }
  const main = D.baseSheet(book, "Reporte institucional", [32, 32, 32]);
  D.title(
    main,
    book,
    "Reporte institucional",
    `Generado el ${D.localDate(data.generatedAt)} · Hora de Nicaragua`,
  );
  D.metrics(main, [
    {
      label: "Oportunidades",
      value: data.publishedOpportunities.totalDistinctJobs,
    },
    { label: "Postulaciones", value: data.applications.totalAttempts },
    { label: "Empresas", value: data.companyActivity.registered },
    { label: "Participantes", value: data.applications.uniqueParticipants },
    {
      label: "Personas seleccionadas",
      value: data.selectedParticipants.uniqueSelectedUsers,
    },
    {
      label: "Primera revisión (horas)",
      value: data.responseTimes.medianHoursToFirstReview ?? "Sin muestra",
    },
  ]);
  D.note(
    main,
    16,
    "Selecciones registradas en UAM Connect; no confirman una contratación formal.",
  );
  D.note(main, 18, "Contexto del reporte");
  let row = 20;
  for (const filter of reportRows(data).filter((r) => r.group === "Filtros"))
    D.note(main, row++, `${filter.metric}: ${filter.value}`);
  D.note(
    main,
    row + 2,
    "Los indicadores utilizan los mismos filtros que la vista del panel. El detalle completo se conserva en las hojas de indicadores y carreras.",
  );
  main.pageSetup.printArea = `A1:C${row + 2}`;
  const detail = D.baseSheet(book, "Detalle de indicadores", [34, 55, 43]);
  D.title(
    detail,
    book,
    "Indicadores y filtros",
    "Cifras completas del período consultado",
  );
  const rows = reportRows(data).map((r) => [
    r.group,
    r.metric,
    r.metric === "Generado en" ? D.localDate(r.value) : r.value,
  ]);
  D.table(detail, ["Grupo", "Indicador / filtro", "Valor"], rows, {
    numericColumns: [3],
  });
  const careers = D.baseSheet(book, "Carreras", [65, 23, 23]);
  D.title(
    careers,
    book,
    "Oportunidades por carrera",
    "Distribución de oportunidades y postulaciones",
  );
  D.table(
    careers,
    ["Carrera", "Oportunidades", "Postulaciones"],
    data.opportunitiesByCareer.map((r) => [
      r.career,
      r.opportunitiesCount,
      r.applicationsCount,
    ]),
    { numericColumns: [2, 3] },
  );
  if (!data.opportunitiesByCareer.length)
    D.note(careers, 9, "No hay oportunidades para los filtros seleccionados.");
  return Buffer.from(await book.xlsx.writeBuffer());
}
async function buildPdfReportBuffer(data) {
  return require("./reportPdf").buildReportPdf(
    data,
    reportRows(data).map((r) => ({
      ...r,
      value:
        r.metric === "Generado en"
          ? require("../utils/brand").localDate(r.value)
          : r.value,
    })),
    data.section === section ? {
      title: internshipTitle,
      subtitle: internshipSubtitle,
      summary: [
        ["Pasantías del período", data.totals.period.commitments],
        ["Personas del período", data.totals.period.people],
        ["Pasantías activas", data.totals.current.active],
      ],
    } : undefined,
  );
}
module.exports = { reportRows, buildXlsxReportBuffer, buildPdfReportBuffer };
