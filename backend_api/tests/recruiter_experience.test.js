const test = require('node:test');
const assert = require('node:assert/strict');
const ExcelJS = require('exceljs');
const { createParticipantNotificationPreferences } = require('../src/services/participantNotificationPreferences');
const { createNotificationOutboxService } = require('../src/services/notificationOutboxService');
const { createCompanyReportExport } = require('../src/services/companyReportExport');
const response = () => ({ code: 200, headers: {}, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; }, setHeader(key, value) { this.headers[key] = value; }, send(body) { this.body = body; return this; } });

test('preferencias del participante: titularidad, validación estricta y lectura posterior al guardado', async () => {
  let values = {};
  const db = { user: { findUnique: async ({ where }) => { assert.equal(where.id, 'owner'); return { notificationPreferences: values }; } },
    $executeRaw: async (_, body, userId) => { assert.equal(userId, 'owner'); values = { ...values, ...JSON.parse(body) }; } };
  const controller = createParticipantNotificationPreferences(db);
  const req = { user: { userId: 'owner', role: 'ALUMNI' } };
  let res = response(); await controller.get(req, res);
  assert.deepEqual(res.body.data, { applicationUpdates: true, applicationEmail: true });
  res = response(); await controller.update({ ...req, body: { applicationUpdates: false } }, res);
  assert.equal(res.body.data.applicationUpdates, false);
  res = response(); await controller.get(req, res); assert.equal(res.body.data.applicationUpdates, false);
  for (const body of [{ other: false }, { applicationEmail: 'false' }, { toString: true }]) {
    res = response(); await controller.update({ ...req, body }, res); assert.equal(res.code, 400);
  }
  res = response(); await controller.get({ user: { role: 'COMPANY' } }, res); assert.equal(res.code, 403);
});

test('avisos de seguimiento respetan preferencias sin silenciar seguridad', async () => {
  const records = [];
  const db = { user: { findUnique: async () => ({ notificationPreferences: { applicationUpdates: false, applicationEmail: false } }) },
    notification: { upsert: async (query) => { records.push(query.create); return query.create; } } };
  const service = createNotificationOutboxService({ db });
  const result = await service.enqueueNotification(null, { eventKey: 'status', userId: 'owner', type: 'APPLICATION_STATUS', message: 'En revisión', sendEmail: true });
  assert.equal(result.inAppRecord, null); assert.equal(result.emailRecord, null); assert.equal(records.length, 0);
  await service.enqueueNotification(null, { eventKey: 'security', userId: 'owner', type: 'SYSTEM', message: 'Protección de cuenta', sendEmail: true });
  assert.deepEqual(records.map(row => row.channel), ['IN_APP', 'EMAIL']);
});

test('Excel incluye todas las vacantes propias y los estados, sin datos de otras empresas', async () => {
  const jobs = Array.from({ length: 25 }, (_, i) => ({ id: `job-${i}`, title: `Vacante ${i}`, status: 'OPEN' }));
  const db = { companyProfile: { findUnique: async ({ where }) => { assert.equal(where.userId, 'own'); return { id: 'company', companyName: 'Empresa' }; } },
    $transaction: async fn => fn({ job: { findMany: async ({ where }) => { assert.equal(where.companyProfileId, 'company'); return jobs; } },
      application: { groupBy: async ({ where }) => { assert.equal(where.job.companyProfileId, 'company'); return [{ jobId: 'job-24', status: 'ACCEPTED', _count: { _all: 2 } }]; } } }) };
  const res = response(); await createCompanyReportExport(db)({ user: { userId: 'own' } }, res);
  assert.equal(res.code, 200); assert.ok(Buffer.isBuffer(res.body));
  const workbook = new ExcelJS.Workbook(); await workbook.xlsx.load(res.body);
  const sheet=workbook.getWorksheet('Vacantes');
  const dataRows=[];sheet.eachRow(row=>{if(String(row.getCell('A').value).startsWith('Vacante '))dataRows.push(row);});
  assert.equal(dataRows.length,25);
  assert.equal(dataRows.find(row=>row.getCell('A').value==='Vacante 24').getCell('E').value,2);
  assert.equal(sheet.views[0].state,'frozen');assert.equal(sheet.getRow(7).getCell('A').font.name,'Poppins');
  assert.match(res.headers['Content-Type'], /spreadsheetml/);
});
