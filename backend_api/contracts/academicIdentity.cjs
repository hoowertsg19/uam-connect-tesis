'use strict';

const { z } = require('zod');

// Contratos de T01 para validación de datos sintéticos, sin conexión a Express ni Prisma.
const identifier = z.string().trim().min(1);
const academicStatus = z.enum(['ACTIVE', 'ALUMNI', 'GRADUATED', 'INACTIVE']);
const applicationStatus = z.enum(['PENDING', 'REVIEWING', 'ACCEPTED', 'REJECTED', 'WITHDRAWN']);
const opportunityType = z.enum(['VACANCY', 'INTERNSHIP']);

const internshipPolicy = Object.freeze({
  opportunityType: 'INTERNSHIP',
  reservingStatuses: Object.freeze(['ACCEPTED_PENDING_START', 'ACTIVE']),
  blockedActions: Object.freeze(['APPLY_TO_ANOTHER_INTERNSHIP', 'ACCEPT_ANOTHER_INTERNSHIP']),
  adminFollowUpStatuses: Object.freeze(['ACTIVE']),
});

const verifiedGrade = z.strictObject({
  value: z.string().regex(/^-?\d+(?:\.\d+)?$/),
  scaleCode: identifier,
  academicPeriod: identifier,
  rosterVersionId: identifier,
});

const enrollment = z.strictObject({
  id: identifier,
  programCode: identifier,
  academicStatus,
  verifiedGrade: verifiedGrade.nullable(),
});

const person = z.strictObject({
  userId: identifier,
  cif: z.string().regex(/^[0-9]{8}$/),
  currentCvDocumentId: identifier.nullable(),
  enrollments: z.array(enrollment),
});

const company = z.strictObject({
  id: identifier,
  operationalStatus: z.enum(['ACTIVE', 'SUSPENDED']),
});

const application = z.strictObject({
  id: identifier,
  userId: identifier,
  companyId: identifier,
  opportunityType,
  status: applicationStatus,
  enrollmentId: identifier.nullable(),
  cvDocumentId: identifier.nullable(),
});

const employmentOutcome = z.discriminatedUnion('status', [
  z.strictObject({ status: z.literal('HIRED'), hiredOn: z.iso.date(), position: identifier.optional() }),
  z.strictObject({ status: z.literal('NOT_HIRED') }),
]);

const internship = z.strictObject({
  applicationId: identifier,
  curricular: z.boolean(),
  status: z.enum([...internshipPolicy.reservingStatuses, 'COMPLETED', 'CANCELLED']),
  employmentOutcome: employmentOutcome.nullable(),
});

function uniqueBy(items, key, path, ctx) {
  const ids = new Set();
  for (const [index, item] of items.entries()) {
    if (ids.has(item[key])) {
      ctx.addIssue({ code: 'custom', path: [...path, index, key], message: 'Identificador duplicado.' });
    }
    ids.add(item[key]);
  }
}

const academicSnapshot = z.strictObject({
  people: z.array(person),
  companies: z.array(company),
  applications: z.array(application),
  internships: z.array(internship),
}).superRefine((data, ctx) => {
  const { people, companies, applications, internships } = data;
  uniqueBy(people, 'userId', ['people'], ctx);
  uniqueBy(people, 'cif', ['people'], ctx);
  uniqueBy(companies, 'id', ['companies'], ctx);
  uniqueBy(applications, 'id', ['applications'], ctx);
  uniqueBy(internships, 'applicationId', ['internships'], ctx);

  const enrollmentsByUser = new Map();
  const allEnrollments = new Set();
  for (const [index, { userId, enrollments }] of people.entries()) {
    const path = ['people', index, 'enrollments'];
    uniqueBy(enrollments, 'programCode', path, ctx);
    for (const [enrollmentIndex, item] of enrollments.entries()) {
      if (allEnrollments.has(item.id)) {
        ctx.addIssue({ code: 'custom', path: [...path, enrollmentIndex, 'id'], message: 'Matrícula duplicada.' });
      }
      allEnrollments.add(item.id);
    }
    enrollmentsByUser.set(userId, new Set(enrollments.map(({ id }) => id)));
  }

  const companyIds = new Set(companies.map(({ id }) => id));
  const linkedApplications = new Set(internships.map(({ applicationId }) => applicationId));
  const applicationsById = new Map();
  for (const [index, item] of applications.entries()) {
    const { id, userId, companyId, enrollmentId } = item;
    const enrollments = enrollmentsByUser.get(userId);
    if (!enrollments || !companyIds.has(companyId) || (enrollmentId !== null && !enrollments.has(enrollmentId))) {
      ctx.addIssue({ code: 'custom', path: ['applications', index], message: 'Cuenta, empresa o matrícula incompatibles.' });
    }
    if (item.opportunityType === 'INTERNSHIP' && item.status === 'ACCEPTED' && !linkedApplications.has(id)) {
      ctx.addIssue({ code: 'custom', path: ['applications', index, 'status'], message: 'La aceptación requiere un compromiso de pasantía.' });
    }
    applicationsById.set(id, item);
  }

  const reservedUsers = new Set();
  const curricularEnrollments = new Set();
  for (const [index, item] of internships.entries()) {
    const path = ['internships', index];
    const linked = applicationsById.get(item.applicationId);
    if (linked?.opportunityType !== 'INTERNSHIP' || linked.status !== 'ACCEPTED' ||
        (item.curricular && linked.enrollmentId === null)) {
      ctx.addIssue({ code: 'custom', path: [...path, 'applicationId'], message: 'Se requiere una postulación aceptada a pasantía con matrícula cuando es curricular.' });
      continue;
    }

    if (item.employmentOutcome && item.status !== 'COMPLETED') {
      ctx.addIssue({ code: 'custom', path: [...path, 'employmentOutcome'], message: 'El resultado laboral requiere una pasantía finalizada.' });
    }

    if (internshipPolicy.reservingStatuses.includes(item.status)) {
      if (reservedUsers.has(linked.userId)) {
        ctx.addIssue({ code: 'custom', path, message: 'La persona ya tiene un compromiso de pasantía.' });
      }
      reservedUsers.add(linked.userId);
    }

    if (item.curricular && item.status !== 'CANCELLED') {
      if (curricularEnrollments.has(linked.enrollmentId)) {
        ctx.addIssue({ code: 'custom', path, message: 'Solo se admite una pasantía curricular comprometida o completada por carrera.' });
      }
      curricularEnrollments.add(linked.enrollmentId);
    }
  }
});

const candidateGrade = verifiedGrade.omit({ rosterVersionId: true });
const candidateAcademicView = z.strictObject({
  snapshot: academicSnapshot,
  recruiterCompanyId: identifier,
  authorization: z.strictObject({
    companyId: identifier,
    applicationId: identifier,
    enrollmentId: identifier,
    status: z.enum(['GRANTED', 'REVOKED']),
  }).nullable(),
  response: z.strictObject({
    applicationId: identifier,
    verifiedGrade: candidateGrade.optional(),
  }),
}).superRefine(({ snapshot, recruiterCompanyId, authorization, response }, ctx) => {
  const application = snapshot.applications.find(({ id }) => id === response.applicationId);
  const company = snapshot.companies.find(({ id }) => id === recruiterCompanyId);
  if (application?.companyId !== recruiterCompanyId || company?.operationalStatus !== 'ACTIVE') {
    ctx.addIssue({ code: 'custom', path: ['response'], message: 'La postulación requiere una empresa propia y operativa.' });
    return;
  }

  if (!response.verifiedGrade) return;
  const person = snapshot.people.find(({ userId }) => userId === application.userId);
  const grade = person?.enrollments.find(({ id }) => id === application.enrollmentId)?.verifiedGrade;
  const authorized = authorization?.status === 'GRANTED' &&
    authorization.companyId === recruiterCompanyId &&
    authorization.applicationId === application.id &&
    authorization.enrollmentId === application.enrollmentId;
  if (!authorized || !grade ||
      !Object.entries(response.verifiedGrade).every(([key, value]) => grade[key] === value)) {
    ctx.addIssue({ code: 'custom', path: ['response', 'verifiedGrade'], message: 'El promedio requiere fuente verificada y autorización para esa empresa, postulación y carrera.' });
  }
});

module.exports = { academicSnapshot, academicStatus, applicationStatus, candidateAcademicView, internshipPolicy };
