'use strict';

const bcrypt = require('bcryptjs');
const ExcelJS = require('exceljs');

const operator = 'operador-campus@example.test';
const company = { role: 'COMPANY', email: 'demo-uam-campus-company@example.test', nif: 'DEMO-UAM-CAMPUS', shared: true };
const registrationCompany = { role: 'COMPANY', email: 'demo-uam-company-b@example.test', nif: 'J0000000000000' };
const students = [
  { role: 'STUDENT', email: 'demo-uam-campus-student@uamv.edu.ni', cif: '00996101', label: 'Multicarrera', shared: true },
  { role: 'STUDENT', email: 'demo-uam-campus-revoke@uamv.edu.ni', cif: '00996102', label: 'Revocable' },
  { role: 'STUDENT', email: 'demo-uam-campus-register@uamv.edu.ni', cif: '00996103', label: 'Alta' },
  { role: 'STUDENT', email: 'demo-uam-campus-revoke-next@uamv.edu.ni', cif: '00996104', label: 'Revocable de práctica' },
  { role: 'STUDENT', email: 'revisor.local@uamv.edu.ni', cif: '00996105', label: 'Revisor Directo' },
  { role: 'STUDENT', email: 'demo-uam-campus-compartida@uamv.edu.ni', cif: '00996106', label: 'Compartida Sin Buzon', shared: true, mailEnabled: false },
];
const outsider = 'fuera-piloto-campus@example.test';
const identities = [company, registrationCompany, ...students].map(({ label, mailEnabled, ...identity }) => ({
  ...identity,
  ...(mailEnabled === false ? { mailEnabled: false } : { recipient: identity.email }),
}));

async function seed(db, password) {
  const passwordHash = await bcrypt.hash(password, 10);
  const now = new Date();
  const verified = { passwordHash, verifiedAt: now, emailVerifiedAt: now, approvalStatus: 'APPROVED' };
  const admin = await db.user.upsert({
    where: { email: operator }, update: {},
    create: { email: operator, role: 'ADMIN', ...verified, adminProfile: { create: { firstName: 'Operador', lastName: 'Demo' } } },
  });
  const employer = await db.user.upsert({
    where: { email: company.email }, update: {},
    create: {
      email: company.email, role: company.role, ...verified,
      companyProfile: { create: {
        companyName: 'Laboratorio Campus Demo', contactName: 'Reclutador Demo', nif: company.nif,
        sector: 'Tecnología y Software', phone: '80000001', corporatePhone: '80000002',
        phoneExtension: '0042', location: 'Managua', approvalStatus: 'APPROVED',
      } },
    },
    include: { companyProfile: true },
  });

  const workbook = new ExcelJS.Workbook();
  workbook.addWorksheet('Padron').addRows([
    ['cif', 'academicStatus', 'firstName', 'lastName', 'email', 'major', 'active', 'graduationYear', 'gender', 'faculty'],
    ...students.map(({ cif, email, label }) => [cif, 'STUDENT', 'Estudiante', label, email, 'Sistemas Demo', true, null, null, 'Facultad Demo']),
  ]);
  workbook.addWorksheet('Matriculas').addRows([
    ['cif', 'programCode', 'programName', 'academicStatus'],
    ...students.map(({ cif }) => [cif, 'DEMO-UAM-SIS', 'Sistemas Demo', 'ACTIVE']),
    [students[0].cif, 'DEMO-UAM-DIS', 'Diseño Demo', 'ACTIVE'],
  ]);
  if (!await db.institutionalRecord.findUnique({ where: { cif: students[3].cif } })) {
    await require('../src/services/institutionalRosterSource').activateRoster({
      buffer: Buffer.from(await workbook.xlsx.writeBuffer()), actorUserId: admin.id,
    });
  }

  async function participant({ email, cif, label }) {
    const institutionalRecord = await db.institutionalRecord.findUnique({ where: { cif } });
    return db.user.upsert({
      where: { email }, update: {},
      create: {
        email, role: 'STUDENT', ...verified,
        studentProfile: { create: {
          cif, firstName: 'Estudiante', lastName: label, major: 'Sistemas Demo',
          institutionalRecordId: institutionalRecord?.id, registrationReviewedAt: now,
        } },
      },
    });
  }
  const student = await participant(students[0]);
  await participant(students[1]);
  await participant(students[3]);
  await participant(students[4]);
  await participant(students[5]);
  await participant({ email: outsider, cif: '00996109', label: 'Fuera del piloto' });
  const institutionalRecord = await db.institutionalRecord.findUniqueOrThrow({ where: { cif: students[0].cif } });

  await db.$transaction(async tx => {
    async function opening(title, opportunityType = 'INTERNSHIP', kind = 'CURRICULAR') {
      const terms = {
        title, opportunityType, description: 'Oportunidad sintética para el piloto local.',
        modality: 'HYBRID', location: 'Managua', targetCareers: [], slotsAvailable: 4, applicationLimit: 20,
        schedule: 'Flexible', contactDetails: 'Contacto sintético', benefitsConditions: 'Condiciones de la demo',
      };
      const job = await tx.job.create({
        data: { ...terms, companyProfileId: employer.companyProfile.id, status: 'OPEN', publishedAt: now },
      });
      const version = await tx.jobVersion.create({ data: { ...terms, jobId: job.id, versionNumber: 1 } });
      await tx.job.update({ where: { id: job.id }, data: { currentVersionId: version.id } });
      if (opportunityType === 'INTERNSHIP') {
        await tx.internshipClassification.create({ data: { jobVersionId: version.id, kind } });
      }
      return { jobId: job.id, jobVersionId: version.id };
    }
    const daysAgo = days => new Date(now.getTime() - days * 86400000);
    async function placement(title, status, programCode, kind = 'CURRICULAR') {
      const application = await tx.application.create({
        data: { ...await opening(title, 'INTERNSHIP', kind), userId: student.id, status: 'ACCEPTED', appliedAt: daysAgo(6) },
      });
      await tx.internshipPlacement.create({ data: {
        applicationId: application.id, userId: student.id, institutionalRecordId: institutionalRecord.id,
        programCode, kind, status, reservedAt: daysAgo(5),
        ...(status === 'COMPLETED' && { startedAt: daysAgo(4), endedAt: daysAgo(2) }),
      } });
    }
    const first = 'uam_campus_fixtures_v1';
    const additional = 'uam_campus_fixtures_v2';
    const replay = 'uam_campus_fixtures_v3';
    if (!await tx.systemSetting.findUnique({ where: { key: first } })) {
      await placement('Pasantía demo reservada', 'ACCEPTED_PENDING_START', 'DEMO-UAM-SIS');
      await placement('Pasantía demo finalizada', 'COMPLETED', 'DEMO-UAM-DIS');
      await opening('Segunda pasantía demo');
      await opening('Oportunidad de empleo demo', 'VACANCY');
      await tx.systemSetting.create({ data: { key: first, value: '1' } });
    }
    if (!await tx.systemSetting.findUnique({ where: { key: additional } })) {
      await placement('Pasantía finalizada para practicar', 'COMPLETED', 'DEMO-UAM-DIS', 'NON_CURRICULAR');
      await opening('Empleo demo para postular', 'VACANCY');
      await tx.systemSetting.create({ data: { key: additional, value: '1' } });
    }
    if (!await tx.systemSetting.findUnique({ where: { key: replay } })) {
      await placement('Pasantía finalizada · resultado pendiente', 'COMPLETED', 'DEMO-UAM-DIS', 'NON_CURRICULAR');
      await tx.systemSetting.create({ data: { key: replay, value: '1' } });
    }
  });
}

module.exports = { identities, operator, seed };
