'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const fixture = require('./fixtures/academic-identity.json');
const {
  academicSnapshot,
  academicStatus,
  applicationStatus,
  candidateAcademicView,
  internshipPolicy,
} = require('../contracts/academicIdentity.cjs');

const snapshot = () => structuredClone(fixture.snapshot);

function addSecondInternship(data, { status = 'ACCEPTED_PENDING_START', enrollmentId = 'enrollment-b' } = {}) {
  data.applications[1].status = 'ACCEPTED';
  data.applications[1].enrollmentId = enrollmentId;
  data.internships.push({
    applicationId: 'application-b',
    curricular: true,
    status,
    employmentOutcome: null,
  });
}

function candidateCase() {
  const data = snapshot();
  const { value, scaleCode, academicPeriod } = data.people[0].enrollments[0].verifiedGrade;
  return {
    snapshot: data,
    recruiterCompanyId: 'company-a',
    authorization: structuredClone(fixture.gradeAuthorization),
    response: {
      applicationId: 'application-a',
      verifiedGrade: { value, scaleCode, academicPeriod },
    },
  };
}

test('conserva un CIF textual, una cuenta y un CV con dos carreras independientes', () => {
  const result = academicSnapshot.parse(snapshot());
  const [person] = result.people;
  assert.equal(result.people.length, 1);
  assert.equal(person.cif, '00112233');
  assert.deepEqual(person.enrollments.map((item) => item.academicStatus), ['ACTIVE', 'ALUMNI']);
  assert.equal(person.enrollments[0].verifiedGrade.value, '88.50');
  assert.equal(person.enrollments[1].verifiedGrade, null);
  assert.ok(result.applications.every(({ userId, cvDocumentId }) =>
    userId === person.userId && cvDocumentId === person.currentCvDocumentId));
});

test('rechaza CIF numérico o truncado, CIF duplicado, cuenta duplicada y carrera repetida', () => {
  for (const cif of [112233, '112233']) {
    const data = snapshot();
    data.people[0].cif = cif;
    assert.equal(academicSnapshot.safeParse(data).success, false);
  }

  for (const overrides of [{ userId: 'another-user' }, { cif: '00998877' }]) {
    const data = snapshot();
    data.people.push({ ...data.people[0], enrollments: [], ...overrides });
    assert.equal(academicSnapshot.safeParse(data).success, false);
  }

  const data = snapshot();
  data.people[0].enrollments[1].programCode = 'TEST-A';
  assert.equal(academicSnapshot.safeParse(data).success, false);
});

test('el promedio requiere fuente y metadatos de su carrera', () => {
  const data = snapshot();
  delete data.people[0].enrollments[0].verifiedGrade.rosterVersionId;
  assert.equal(academicSnapshot.safeParse(data).success, false);
});

test('la aceptación reserva el cupo antes del inicio y una vacante ordinaria sigue disponible', () => {
  const data = snapshot();
  assert.deepEqual(internshipPolicy.reservingStatuses, ['ACCEPTED_PENDING_START', 'ACTIVE']);
  assert.deepEqual(internshipPolicy.blockedActions, [
    'APPLY_TO_ANOTHER_INTERNSHIP',
    'ACCEPT_ANOTHER_INTERNSHIP',
  ]);
  assert.equal(internshipPolicy.opportunityType, 'INTERNSHIP');
  assert.equal(academicSnapshot.parse(data).applications[2].opportunityType, 'VACANCY');
  addSecondInternship(data);
  assert.equal(academicSnapshot.safeParse(data).success, false);
});

test('la exclusividad también se aplica tras el inicio', () => {
  const data = snapshot();
  data.internships[0].status = 'ACTIVE';
  addSecondInternship(data, { status: 'ACTIVE' });
  assert.equal(academicSnapshot.safeParse(data).success, false);
});

test('una pasantía curricular completada bloquea la misma carrera y permite otra', () => {
  const data = snapshot();
  data.internships[0].status = 'COMPLETED';
  addSecondInternship(data);
  assert.equal(academicSnapshot.safeParse(data).success, true);
  data.applications[1].enrollmentId = 'enrollment-a';
  assert.equal(academicSnapshot.safeParse(data).success, false);
  data.internships[1].status = 'COMPLETED';
  assert.equal(academicSnapshot.safeParse(data).success, false);
});

test('un compromiso requiere una postulación aceptada a pasantía y una matrícula propia', () => {
  for (const fields of [
    { status: 'REVIEWING' },
    { opportunityType: 'VACANCY' },
    { enrollmentId: null },
    { enrollmentId: 'unknown-enrollment' },
  ]) {
    const data = snapshot();
    Object.assign(data.applications[0], fields);
    assert.equal(academicSnapshot.safeParse(data).success, false);
  }
  const acceptedWithoutCommitment = snapshot();
  acceptedWithoutCommitment.internships = [];
  assert.equal(academicSnapshot.safeParse(acceptedWithoutCommitment).success, false);
});

test('el resultado laboral es posterior a la finalización y conserva el estado de postulación', () => {
  for (const employmentOutcome of [
    { status: 'HIRED', hiredOn: '2026-11-20', position: 'Puesto de prueba' },
    { status: 'NOT_HIRED' },
  ]) {
    const data = snapshot();
    data.internships[0].employmentOutcome = employmentOutcome;
    assert.equal(academicSnapshot.safeParse(data).success, false);
    data.internships[0].status = 'COMPLETED';
    assert.equal(academicSnapshot.parse(data).applications[0].status, 'ACCEPTED');
  }
  const pending = snapshot();
  pending.internships[0].status = 'COMPLETED';
  assert.equal(academicSnapshot.parse(pending).internships[0].employmentOutcome, null);
});

test('la suspensión conserva expedientes y el compromiso activo exige seguimiento administrativo', () => {
  const data = snapshot();
  data.companies[0].operationalStatus = 'SUSPENDED';
  data.internships[0].status = 'ACTIVE';
  assert.deepEqual(academicSnapshot.parse(data).internships, data.internships);
  assert.ok(internshipPolicy.adminFollowUpStatuses.includes('ACTIVE'));
  addSecondInternship(data);
  assert.equal(academicSnapshot.safeParse(data).success, false);
});

test('la vista académica requiere empresa propia y operativa', () => {
  assert.equal(candidateAcademicView.safeParse(candidateCase()).success, true);
  const foreign = candidateCase();
  foreign.recruiterCompanyId = 'company-b';
  assert.equal(candidateAcademicView.safeParse(foreign).success, false);
  const suspended = candidateCase();
  suspended.snapshot.companies[0].operationalStatus = 'SUSPENDED';
  assert.equal(candidateAcademicView.safeParse(suspended).success, false);
});

test('la vista omite el promedio sin autorización aplicable y excluye atributos sensibles', () => {
  for (const change of [null, { status: 'REVOKED' }, { companyId: 'company-b' },
    { applicationId: 'application-b' }, { enrollmentId: 'enrollment-b' }]) {
    const data = candidateCase();
    data.authorization = change && { ...data.authorization, ...change };
    assert.equal(candidateAcademicView.safeParse(data).success, false);
    delete data.response.verifiedGrade;
    assert.equal(candidateAcademicView.safeParse(data).success, true);
  }

  const missingGrade = candidateCase();
  missingGrade.snapshot.people[0].enrollments[0].verifiedGrade = null;
  assert.equal(candidateAcademicView.safeParse(missingGrade).success, false);

  const differentGrade = candidateCase();
  differentGrade.response.verifiedGrade = { ...differentGrade.response.verifiedGrade, value: '99' };
  assert.equal(candidateAcademicView.safeParse(differentGrade).success, false);

  const privateSource = candidateCase();
  privateSource.response.verifiedGrade.rosterVersionId = 'roster-t01';
  assert.equal(candidateAcademicView.safeParse(privateSource).success, false);

  for (const field of ['cif', 'nationalId', 'passport', 'ethnicity', 'disability', 'maritalStatus']) {
    const data = candidateCase();
    data.response[field] = 'synthetic';
    assert.equal(candidateAcademicView.safeParse(data).success, false);
  }
});

test('el ejemplo heredado mantiene el estado singular, major y el CIF textual', () => {
  const { institutionalCheck, profileFragment } = fixture.legacy;
  assert.deepEqual(Object.keys(institutionalCheck.data), [
    'eligible', 'academicStatus', 'mayRequestAlumniReview',
  ]);
  assert.ok(['STUDENT', 'ALUMNI'].includes(institutionalCheck.data.academicStatus));
  assert.equal(academicStatus.safeParse('STUDENT').success, false);
  assert.equal(applicationStatus.safeParse('ACCEPTED').success, true);
  assert.equal(applicationStatus.safeParse('ACTIVE').success, false);
  assert.equal(profileFragment.cif, fixture.snapshot.people[0].cif);
  assert.equal(profileFragment.currentCvDocumentId, fixture.snapshot.people[0].currentCvDocumentId);
  assert.equal(typeof profileFragment.major, 'string');
});
