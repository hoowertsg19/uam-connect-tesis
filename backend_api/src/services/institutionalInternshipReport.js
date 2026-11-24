'use strict';

const { Prisma, InternshipStatus, InternshipKind } = require('@prisma/client');
const { z } = require('zod');
const employment = require('./internshipEmployment');

const section = 'internships';
const timezone = 'America/Managua';
const enabled = () => employment.enabled() && process.env.INSTITUTIONAL_INTERNSHIP_REPORTS_ENABLED === 'true';
const statuses = { ACCEPTED_PENDING_START: 'Pendiente de inicio', ACTIVE: 'Activa', COMPLETED: 'Finalizada', CANCELLED: 'Cancelada', HISTORICAL: 'Histórica sin conciliar' };
const outcomes = { HIRED: 'Contratado', NOT_HIRED: 'No contratado', PENDING: 'Resultado pendiente' };
const kinds = { CURRICULAR: 'Curricular', NON_CURRICULAR: 'No curricular' };
const filterLabels = {
  companyProfileId: 'Empresa', programCode: 'Carrera', startDate: 'Fecha inicial', endDate: 'Fecha final',
  status: 'Estado actual de pasantía', outcome: 'Resultado laboral vigente', kind: 'Tipo de pasantía',
};
const notes = {
  period: 'Las fechas civiles de Managua filtran únicamente los eventos del período. Los demás filtros se aplican a ambos bloques.',
  current: 'Instantánea al generar el reporte. Las fechas del período no limitan los estados actuales.',
  people: 'Una persona puede tener varias pasantías y matrículas. Los conteos únicos de los desgloses no se suman para obtener el total.',
  historical: 'Las postulaciones históricas sin conciliación se muestran aparte, sin atribuirles una carrera, un evento ni un compromiso verificado.',
};
const counts = [
  ['commitments', 'Pasantías únicas', 'Postulaciones con compromiso de pasantía, contadas una vez.'],
  ['people', 'Personas únicas', 'Identidades institucionales distintas de los compromisos.'],
  ['enrollments', 'Matrículas únicas', 'Pares distintos de identidad institucional y código de carrera.'],
  ['companies', 'Empresas', 'Empresas distintas asociadas a los compromisos.'],
  ['careers', 'Carreras', 'Códigos institucionales distintos asociados a los compromisos.'],
];
const metrics = { period: [
  ['accepted', 'Pasantías aceptadas', 'Compromisos por fecha de reserva.'],
  ['started', 'Pasantías iniciadas', 'Compromisos por fecha de inicio registrada.'],
  ['completed', 'Pasantías finalizadas', 'Compromisos finalizados por fecha real de finalización.'],
  ['cancelled', 'Pasantías canceladas', 'Compromisos cancelados por fecha de resolución.'],
  ['hired', 'Contrataciones vigentes', 'Compromisos con última revisión HIRED, por fecha de contratación.'],
  ['notHired', 'No contrataciones vigentes', 'Compromisos con última revisión NOT_HIRED, por fecha de decisión.'],
  ...counts,
], current: [
  ['pendingStart', 'Pendientes de inicio', 'Compromisos actualmente aceptados y pendientes de inicio.'],
  ['active', 'Pasantías activas', 'Compromisos actualmente activos.'],
  ['hired', 'Contrataciones vigentes', 'Compromisos finalizados con última revisión HIRED.'],
  ['notHired', 'No contrataciones vigentes', 'Compromisos finalizados con última revisión NOT_HIRED.'],
  ['pendingOutcome', 'Resultados pendientes', 'Compromisos finalizados sin revisión laboral.'],
  ['historical', 'Históricas sin conciliar', 'Postulaciones de pasantía aceptadas pendientes de conciliación según T07.'],
  ...counts,
] };
const date = z.iso.date().refine((value) => !value.startsWith('0000'));
const filtersSchema = z.strictObject({
  companyProfileId: z.string().regex(/^[A-Za-z0-9_-]{1,128}$/).optional(),
  programCode: z.string().min(1).max(80).refine((value) => value === value.trim() && !value.includes('\0')).optional(),
  startDate: date.optional(),
  endDate: date.optional(),
  status: z.enum([...Object.values(InternshipStatus), 'HISTORICAL']).optional(),
  outcome: z.enum(['HIRED', 'NOT_HIRED', 'PENDING']).optional(),
  kind: z.enum(InternshipKind).optional(),
});

function parseFilters({ section: _section, format: _format, ...input }) {
  const result = filtersSchema.safeParse(input);
  if (!result.success) {
    throw Object.assign(new Error('Revisa los filtros del reporte de pasantías.'), { statusCode: 400 });
  }
  const { startDate, endDate } = result.data;
  if (startDate && endDate && startDate > endDate) {
    throw Object.assign(new Error('La fecha inicial debe ser anterior o igual a la fecha final.'), { statusCode: 400 });
  }
  return Object.fromEntries(Object.keys(filterLabels).map((key) => [key, result.data[key] ?? null]));
}

async function aggregate(tx, filters) {
  const where = [];
  if (filters.companyProfileId) where.push(Prisma.sql`j."companyProfileId" = ${filters.companyProfileId}`);
  if (filters.programCode) where.push(Prisma.sql`p.status IS NOT NULL AND p."programCode" = ${filters.programCode}`);
  if (filters.kind) where.push(Prisma.sql`p.status IS NOT NULL AND p.kind = ${filters.kind}::"InternshipKind"`);
  if (filters.status) where.push(filters.status === 'HISTORICAL'
    ? Prisma.sql`p.status IS NULL`
    : Prisma.sql`p.status = ${filters.status}::"InternshipStatus"`);
  const outcome = filters.outcome === 'PENDING'
    ? Prisma.sql`WHERE status = 'COMPLETED' AND outcome IS NULL`
    : filters.outcome ? Prisma.sql`WHERE outcome = ${filters.outcome}::"InternshipEmploymentStatus"` : Prisma.empty;
  const range = [Prisma.sql`e.day IS NOT NULL`];
  if (filters.startDate) range.push(Prisma.sql`e.day >= ${filters.startDate}::date`);
  if (filters.endDate) range.push(Prisma.sql`e.day <= ${filters.endDate}::date`);
  const period = Prisma.sql`event <> 'current'`;
  const current = Prisma.sql`event = 'current' AND status IS NOT NULL`;
  const distinctCounts = (scope, prefix) => Prisma.join([
    ['commitments', '"applicationId"'], ['people', '"recordId"'], ['enrollments', '("recordId", "programCode")'],
    ['companies', '"companyId"'], ['careers', '"programCode"'],
  ].map(([key, column]) => Prisma.sql`
    COUNT(DISTINCT ${Prisma.raw(column)}) FILTER (WHERE ${scope}) AS ${Prisma.raw(`"${prefix}_${key}"`)}
  `));
  // La rama histórica conserva el criterio de pendingHistorical de T07, incluyendo la versión fijada.
  return tx.$queryRaw`
    WITH placements AS (
      SELECT a.id AS "applicationId", j."companyProfileId" AS "companyId", p.status,
             CASE WHEN p.status IS NOT NULL THEN p."institutionalRecordId" END AS "recordId",
             CASE WHEN p.status IS NOT NULL THEN p."programCode" END AS "programCode",
             (p."reservedAt" AT TIME ZONE 'UTC' AT TIME ZONE ${timezone})::date AS reserved,
             (p."startedAt" AT TIME ZONE 'UTC' AT TIME ZONE ${timezone})::date AS started,
             (p."endedAt" AT TIME ZONE 'UTC' AT TIME ZONE ${timezone})::date AS ended,
             r.status AS outcome, r."hiredOn" AS hired,
             (r."decidedAt" AT TIME ZONE 'UTC' AT TIME ZONE ${timezone})::date AS decided
      FROM "Application" a
      JOIN "Job" j ON j.id = a."jobId"
      LEFT JOIN "JobVersion" v ON v.id = a."jobVersionId"
      LEFT JOIN "InternshipPlacement" p ON p."applicationId" = a.id
      LEFT JOIN LATERAL (
        SELECT revision.status, revision."hiredOn", revision."decidedAt"
        FROM "InternshipEmploymentRevision" revision
        WHERE revision."applicationId" = p."applicationId"
          AND revision."companyProfileId" = j."companyProfileId"
          AND revision."placementStatus" = p.status
        ORDER BY revision.revision DESC LIMIT 1
      ) r ON true
      WHERE (p.status IS NOT NULL OR (
        p."reconciledAt" IS NULL AND a.status = 'ACCEPTED'
        AND (v."opportunityType" = 'INTERNSHIP'
          OR (a."jobVersionId" IS NULL AND j."opportunityType" = 'INTERNSHIP'))
      ))
      ${where.length ? Prisma.sql`AND ${Prisma.join(where, ' AND ')}` : Prisma.empty}
    ), scope AS (
      SELECT * FROM placements ${outcome}
    ), facts AS (
      SELECT scope.*, 'current' AS event, NULL::text AS month FROM scope
      UNION ALL
      SELECT scope.*, e.event, to_char(e.day, 'YYYY-MM') AS month
      FROM scope
      CROSS JOIN LATERAL (VALUES
        ('accepted', reserved), ('started', started),
        ('completed', CASE WHEN status = 'COMPLETED' THEN ended END),
        ('cancelled', CASE WHEN status = 'CANCELLED' THEN ended END),
        ('hired', CASE WHEN outcome = 'HIRED' THEN hired END),
        ('notHired', CASE WHEN outcome = 'NOT_HIRED' THEN decided END)
      ) AS e(event, day)
      WHERE status IS NOT NULL AND ${Prisma.join(range, ' AND ')}
    )
    SELECT CASE WHEN GROUPING("programCode") = 0 THEN 'byCareer'
                WHEN GROUPING("companyId") = 0 THEN 'byCompany'
                WHEN GROUPING(month) = 0 THEN 'byMonth' ELSE 'total' END AS dimension,
           COALESCE("programCode", "companyId", month) AS key,
           ${Prisma.join(metrics.period.slice(0, 6).map(([key]) => Prisma.sql`
             COUNT(*) FILTER (WHERE event = ${key}) AS ${Prisma.raw(`"period_${key}"`)}
           `))},
           COUNT(*) FILTER (WHERE event = 'current' AND status = 'ACCEPTED_PENDING_START') AS "current_pendingStart",
           COUNT(*) FILTER (WHERE event = 'current' AND status = 'ACTIVE') AS "current_active",
           COUNT(*) FILTER (WHERE event = 'current' AND outcome = 'HIRED') AS "current_hired",
           COUNT(*) FILTER (WHERE event = 'current' AND outcome = 'NOT_HIRED') AS "current_notHired",
           COUNT(*) FILTER (WHERE event = 'current' AND status = 'COMPLETED' AND outcome IS NULL) AS "current_pendingOutcome",
           COUNT(*) FILTER (WHERE event = 'current' AND status IS NULL) AS "current_historical",
           ${distinctCounts(period, 'period')}, ${distinctCounts(current, 'current')}
    FROM facts GROUP BY GROUPING SETS ((), ("programCode"), ("companyId"), (month))
    HAVING GROUPING(month) = 1 OR month IS NOT NULL
    ORDER BY dimension, key NULLS LAST
  `;
}

async function buildReport(prisma, query) {
  if (!enabled()) throw Object.assign(new Error('El reporte de pasantías y contratación no está habilitado.'), { statusCode: 404 });
  const filters = parseFilters(query);
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SET TRANSACTION READ ONLY`;
    const [{ generatedAt }] = await tx.$queryRaw`SELECT transaction_timestamp() AS "generatedAt"`;
    const rows = await aggregate(tx, filters);
    const companies = await tx.companyProfile.findMany({ select: { id: true, companyName: true }, orderBy: [{ companyName: 'asc' }, { id: 'asc' }] });
    const careers = await tx.$queryRaw`
      SELECT p.code, COALESCE(labels."programName", p.code) AS name
      FROM "AcademicProgram" p
      LEFT JOIN (
        SELECT DISTINCT ON (o."programCode") o."programCode", o."programName"
        FROM "AcademicEnrollmentObservation" o
        JOIN "InstitutionalRosterVersion" v ON v.id = o."rosterVersionId"
        ORDER BY o."programCode", v."activatedAt" DESC, v.id DESC, o."sourceRow", o."institutionalRecordId"
      ) labels ON labels."programCode" = p.code
      ORDER BY name, p.code
    `;
    const companyLabels = new Map(companies.map(({ id, companyName }) => [id, `${companyName} · ${id}`]));
    const careerLabels = new Map(careers.map(({ code, name }) => [code, name === code ? code : `${name} · ${code}`]));
    const choices = { companyProfileId: companyLabels, programCode: careerLabels, status: new Map(Object.entries(statuses)),
      outcome: new Map(Object.entries(outcomes)), kind: new Map(Object.entries(kinds)) };
    const appliedFilters = Object.entries(filters).map(([key, value]) => ({
      label: filterLabels[key], value: choices[key]?.get(value) ?? value,
    }));
    const breakdown = { byCareer: [], byCompany: [], byMonth: [] };
    let totals;
    for (const row of rows) {
      const read = (scope) => Object.fromEntries(metrics[scope].map(([key]) => [key, Number(row[`${scope}_${key}`])]));
      const period = read('period');
      const current = read('current');
      if (row.dimension === 'total') {
        totals = { period, current };
      } else if (row.dimension === 'byMonth') {
        breakdown.byMonth.push({ key: row.key, label: row.key, period });
      } else {
        const labels = row.dimension === 'byCompany' ? companyLabels : careerLabels;
        breakdown[row.dimension].push({ key: row.key, label: row.key === null ? 'Sin conciliación académica' : labels.get(row.key) ?? row.key, period, current });
      }
    }
    return {
      section, timezone, generatedAt: generatedAt.toISOString(), filters, appliedFilters, notes, totals, breakdown,
      metrics: Object.fromEntries(Object.entries(metrics).map(([scope, list]) => [scope, list.map(([key, label, definition]) => ({ key, label, definition }))])),
      filterOptions: Object.fromEntries(Object.entries(choices).map(([key, list]) => [key, Array.from(list, ([value, label]) => ({ value, label }))])),
    };
  }, { isolationLevel: 'RepeatableRead', timeout: 15000 });
}

module.exports = { section, enabled, buildReport };
