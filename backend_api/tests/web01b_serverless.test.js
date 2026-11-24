'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { randomUUID } = require('node:crypto');
const { S3Client } = require('@aws-sdk/client-s3');
const { createDocumentStore } = require('../src/services/r2Documents');

test('WEB-01B firma tamaño, tipo y precondición del PUT privado de R2', async () => {
  const client = new S3Client({ endpoint: 'https://' + 'a'.repeat(32) + '.r2.cloudflarestorage.com',
    region: 'auto', forcePathStyle: true, requestChecksumCalculation: 'WHEN_REQUIRED',
    credentials: { accessKeyId: 'synthetic', secretAccessKey: 'synthetic' } });
  try {
    const store = createDocumentStore(() => ({ client, bucket: 'private-fixture' }));
    const id = randomUUID();
    const signed = await store.uploadUrl('quarantine/' + id, 5 * 1024 * 1024);
    const url = new URL(signed.url);
    assert.equal(url.pathname, '/private-fixture/quarantine/' + id);
    assert.equal(url.searchParams.get('X-Amz-Expires'), '180');
    assert.deepEqual(url.searchParams.get('X-Amz-SignedHeaders').split(';'), ['content-length','content-type','host','if-none-match']);
    assert.equal(signed.headers['If-None-Match'], '*');
    await assert.rejects(store.uploadUrl('quarantine/' + id, 5 * 1024 * 1024 + 1));
    await assert.rejects(store.uploadUrl('documents/../untrusted.pdf', 1));
    const download = new URL(await store.downloadUrl('documents/' + id + '.pdf'));
    assert.equal(download.searchParams.get('X-Amz-Expires'), '45');
  } finally { client.destroy(); }
});

test('WEB-01B PostgreSQL desechable, HTTP Express y R2 simulado', { skip: !process.env.WEB01B_DATABASE_URL, timeout: 75000 }, async (t) => {
  const target = new URL(process.env.WEB01B_DATABASE_URL);
  assert.equal(target.hostname, '127.0.0.1');
  assert.ok(target.port && target.port !== '5432');
  assert.match(target.pathname, /^\/uam_test_web01b_[a-z0-9_]+$/);
  Object.assign(process.env, {
    DATABASE_URL: target.href, NODE_ENV: 'test', UAM_SERVERLESS: '1',
    JWT_SECRET: 'web01b-synthetic-only-session-fixture-key', OTP_SECRET: 'web01b-distinct-synthetic-otp-fixture',
    UAM_CRON_SECRET: 'web01b-scheduled-secret-for-test-lab-only',
    CV_STORAGE_DRIVER: 'r2', IMAGE_STORAGE_PROVIDER: 'r2', MAIL_MODE: 'disabled', PUSH_ENABLED: 'false',
    PRIVATE_PERSONAL_PROFILE_ENABLED: 'false', PRIVACY_POLICY_APPROVED: 'false',
    CORS_ORIGIN: 'https://web.example.invalid,https://admin.example.invalid',
  });

  const prisma = require('../src/config/prisma');
  const [row] = await prisma.$queryRaw`SELECT current_database() AS name, current_setting('server_version_num')::int AS version`;
  assert.equal(row.name, target.pathname.slice(1));
  assert.equal(Math.trunc(row.version / 10000), 17);
  t.after(() => prisma.$disconnect());
  const { documentStore } = require('../src/services/r2Documents');
  const { fixtureAccess } = require('./fixtures/accessSession.cjs');
  const { createScheduledJobs } = require('../src/services/scheduledJobs');
  const { PostgresRateStore } = require('../src/middlewares/postgresRateStore');
  const { default: sharp } = await import('sharp');
  const { once } = require('node:events');
  const workbook = new (require('exceljs').Workbook)();
  const handler = require('../api/uam-entry.js');
  const server = require('node:http').createServer(handler).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); return new Promise(resolve => server.close(resolve)); });
  const base = 'http://127.0.0.1:' + server.address().port + '/api';
  const objects = new Map();
  t.mock.method(documentStore, 'uploadUrl', async (key) => ({ url: 'https://stage.example.invalid/' + key, headers: {} }));
  t.mock.method(documentStore, 'read', async (key, size) => {
    const bytes = objects.get(key);
    if (!bytes || (size !== undefined && size !== bytes.length)) {
      throw Object.assign(new Error('Objeto incompleto de la simulación.'), { code: 'FILE_SIZE_MISMATCH', statusCode: 409 });
    }
    return Buffer.from(bytes);
  });
  t.mock.method(documentStore, 'write', async (key, data) => {
    if (objects.has(key)) throw Object.assign(new Error('Ya existe'), { code: 'R2_OBJECT_EXISTS', statusCode: 503 });
    objects.set(key, Buffer.from(data));
  });
  t.mock.method(documentStore, 'remove', async (key) => { objects.delete(key); });
  t.mock.method(documentStore, 'downloadUrl', async (key) => 'https://download.example.invalid/' + key);

  const tag = randomUUID();
  const users = {};
  for (const [index, role] of ['STUDENT', 'ALUMNI', 'ADMIN', 'COMPANY'].entries()) {
    const user = await prisma.user.create({ data: {
      email: role.toLowerCase() + '+' + tag + (index < 2 ? '@uamv.edu.ni' : '@example.invalid'),
      role, passwordHash: 'synthetic', approvalStatus: 'APPROVED', verifiedAt: new Date(), emailVerifiedAt: new Date(),
      ...(index < 2 && { studentProfile: { create: { cif: String(index + 700).padStart(8,'0'),
        firstName: 'QA', lastName: role, major: 'Programa sintético', registrationReviewedAt: new Date(), skills: [] } } }),
      ...(role === 'ADMIN' && { adminProfile: { create: { firstName: 'QA', lastName: 'Moderador', isActive: true } } }),
      ...(role === 'COMPANY' && { companyProfile: { create: {
        companyName: 'Empresa sintética', contactName: 'QA', nif: tag, sector: 'Tecnología',
        phone: '00000000', location: 'Managua', approvalStatus: 'APPROVED',
      } } }),
    } });
    const token = await fixtureAccess(prisma, user);
    users[role] = { user, token };
  }
  async function http(path, { method = 'GET', token, body, expected = 200, headers = {} } = {}) {
    const response = await fetch(base + path, { method, headers: {
      ...headers, ...(token && { Authorization: 'Bearer ' + token }), ...(body && { 'Content-Type': 'application/json' }),
    }, ...(body && { body: JSON.stringify(body) }) });
    const value = await response.json();
    assert.equal(response.status, expected, path + ' ' + (value.code || value.message || ''));
    return { value, response };
  }
  async function issue(user, route, buffer, { name = 'sintetico.png', field = 'cv', method = 'POST', mime = 'image/png' } = {}) {
    const {value} = await http('/files/stage', { method:'POST',token:users[user].token,expected:201,
      body:{path:'/api'+route,field,name,method,mime,size:buffer.length} });
    const staged = value.data;
    objects.set(new URL(staged.url).pathname.slice(1), Buffer.from(buffer));
    return staged.ticket;
  }

  await t.test('salud, orígenes exactos y permisos del inicio de carga', async () => {
    await http('/health');
    await http('/uam-entry?__uam_path=profile%2Fstudent', {token:users.STUDENT.token});
    await http('/uam-entry?__uam_path=profile%2Fstudent&__uam_path=auth%2Fme', {token:users.STUDENT.token,expected:404});
    for (const origin of ['https://web.example.invalid','https://admin.example.invalid','https://outside.example.invalid']) {
      const { response } = await http('/health', { headers:{Origin:origin} });
      assert.equal(response.headers.get('Access-Control-Allow-Origin'), origin.includes('outside') ? null : origin);
    }
    const body = { path:'/api/profile/student/cv', field:'cv', method:'POST', name:'fixture.png', size:16, mime:'image/png' };
    await http('/files/stage', { method:'POST',body,expected:401 });
    await http('/files/stage', { method:'POST',token:users.COMPANY.token,body,expected:404 });
    await http('/files/stage', { method:'POST',token:users.STUDENT.token,body:{...body,size:5242881},expected:400 });
  });

  await t.test('cuarentena, acceso cruzado, reutilización y descarga del CV aprobado', async () => {
    const valid = await sharp({ create: { width:16,height:16,channels:3,background:'#fff' } }).png().toBuffer();
    const endpoint = '/profile/student/cv';
    const ticket = await issue('STUDENT', endpoint, valid);
    await http(endpoint,{ method:'POST',token:users.ALUMNI.token,body:{__uamFile:ticket},expected:404 });
    await http(endpoint,{ method:'PATCH',token:users.STUDENT.token,body:{__uamFile:ticket},expected:404 });
    await http(endpoint,{ method:'POST',token:users.STUDENT.token,body:{__uamFile:ticket} });
    await http(endpoint,{ method:'POST',token:users.STUDENT.token,body:{__uamFile:ticket},expected:404 });
    const {value,response} = await http(endpoint+'/download',{token:users.STUDENT.token,headers:{'X-UAM-File-Transfer':'signed'}});
    assert.equal(response.headers.get('cache-control'),'private, no-store');
    assert.equal(value.data.byteSize, valid.length);
    assert.ok(new URL(value.data.url).pathname.startsWith('/documents/'));
    assert.deepEqual(objects.get(new URL(value.data.url).pathname.slice(1)), valid);
    await http(endpoint+'/download',{token:users.ALUMNI.token,expected:404,headers:{'X-UAM-File-Transfer':'signed'}});
    const invalid = Buffer.from('%not a validated document');
    const rejected = await issue('STUDENT', endpoint, invalid, {name:'inválido.pdf',mime:'application/pdf'});
    await http(endpoint,{method:'POST',token:users.STUDENT.token,body:{__uamFile:rejected},expected:400});
    assert.equal(await prisma.cvDocument.count({where:{userId:users.STUDENT.user.id}}),1);
    await prisma.user.update({where:{id:users.STUDENT.user.id},data:{authVersion:{increment:1}}});
    await http(endpoint+'/download',{token:users.STUDENT.token,expected:401,headers:{'X-UAM-File-Transfer':'signed'}});
  });

  await t.test('padrón XLSX almacenado y leído por hash, con permiso administrativo', async () => {
    workbook.addWorksheet('Padron').addRows([
      ['cif','academicStatus','fullName','email','major','active','graduationYear','gender','faculty'],
      ['00000701','ALUMNI','Registro Ficticio',users.ALUMNI.user.email,'Programa sintético',true,2024,'',''],
    ]);
    const bytes = Buffer.from(await workbook.xlsx.writeBuffer());
    const route = '/admin/institutional-records/import';
    const ticket = await issue('ADMIN', route, bytes, {name:'padron-sintetico.xlsx',field:'file',
      mime:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
    await http(route,{method:'POST',token:users.ALUMNI.token,body:{__uamFile:ticket},expected:403});
    await http(route,{method:'POST',token:users.ADMIN.token,body:{__uamFile:ticket}});
    const data = (await http('/admin/institutional-records',{token:users.ADMIN.token})).value.data;
    assert.ok(data.records.some(record => record.cif === '00000701'));
    const ref = await prisma.institutionalRosterVersion.findFirst({ orderBy:{activatedAt:'desc'} });
    assert.match(ref.storageKey,/^r2_roster:[a-f0-9]{64}\.xlsx$/);
  });

  await t.test('límites compartidos y ejecución concurrente de lotes', async () => {
    const first = new PostgresRateStore('integration', prisma);
    const second = new PostgresRateStore('integration', prisma);
    for (const store of [first,second]) store.init({windowMs:60000});
    const hits = await Promise.all(Array.from({length:12}, (_,i) => [first,second][i%2].increment(tag)));
    assert.deepEqual(hits.map(x=>x.totalHits).sort((a,b)=>a-b),Array.from({length:12},(_,i)=>i+1));
    const before = require('../src/services/notificationOutboxService');
    let release;
    const blocked = new Promise(resolve=>{release=resolve;});
    let captured;
    const started = new Promise(resolve=>{captured=resolve;});
    const worker = createScheduledJobs({db:prisma,outbox:{flushPendingEmails:async()=>{captured();await blocked;return [];}},logger:{info(){},error(){}}});
    const processing = worker.run('outbox');
    try {
      await started;
      assert.deepEqual(await worker.run('outbox'),{status:'busy'});
    } finally { release(); }
    assert.equal((await processing).status,'ok');
    assert.equal(typeof before.flushPendingEmails,'function');
    await http('/internal/jobs/outbox',{method:'POST',expected:401});
    const notification = await prisma.notification.create({ data:{
      userId:users.ALUMNI.user.id,eventKey:tag,message:'Fixture',channel:'EMAIL',deliveryStatus:'PENDING',
    } });
    const token = process.env.UAM_CRON_SECRET;
    const firstRun = await http('/internal/jobs/outbox',{method:'POST',token});
    assert.equal(firstRun.value.data.counts.BLOCKED,1);
    const secondRun = await http('/internal/jobs/outbox',{method:'POST',token});
    assert.equal(secondRun.value.data.processed,0);
    assert.equal((await prisma.notification.findUniqueOrThrow({where:{id:notification.id}})).lastError,'MAIL_DISABLED');
    await prisma.fileUploadIntent.updateMany({ where:{storageKey:{startsWith:'r2_stage:'}},
      data:{updatedAt:new Date(Date.now()-7200000)} });
    const cleanup = await http('/internal/jobs/maintenance',{method:'POST',token});
    assert.equal(cleanup.value.data.files.cleaned,2);
    assert.ok([...objects.keys()].some(key=>key.startsWith('documents/')));
    assert.ok([...objects.keys()].some(key=>key.startsWith('rosters/')));
  });
});
