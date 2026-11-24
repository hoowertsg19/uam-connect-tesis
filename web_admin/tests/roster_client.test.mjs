import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
import vm from 'node:vm';
import ts from 'typescript';

function clientWith(payload, capture = () => {}, hosted = false, customFetch) {
  const filename = path.join(__dirname, '../lib/apiClient.ts');
  const js = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const sandbox = {
    exports: {}, process: { env: { NEXT_PUBLIC_API_URL: 'https://test.invalid/api', NEXT_PUBLIC_UAM_R2_FILES: hosted ? 'true' : 'false' } },
    FormData, Blob, File, URL, URLSearchParams, DOMException, Headers,
    window: {}, localStorage: { getItem: () => null },
    sessionStorage: { getItem: () => 'synthetic-admin-token' },
    fetch: async (url, options) => {
      capture(url, options);
      return customFetch ? customFetch(url) : { ok: true, status: 200, json: async () => ({ success: true, data: payload }) };
    },
  };
  vm.runInNewContext(js, sandbox, { filename });
  return sandbox.exports;
}

test('normaliza participantes anidados para buscar CIF sin perder ceros', async () => {
  const client = clientWith([{ id: 'user', email: 'prueba@uamv.edu.ni', role: 'ALUMNI',
    approvalStatus: 'PENDING', createdAt: '2026-10-24', studentProfile: {
      cif: '00000011', firstName: 'Ana', lastName: 'Prueba', major: 'Arquitectura',
      institutionalRecordId: 'record', institutionalRecord: { active: true, academicStatus: 'ALUMNI' },
    } }]);
  const [participant] = await client.getParticipants();
  assert.equal(participant.cif, '00000011');
  assert.equal(participant.firstName, 'Ana');
  assert.equal(participant.institutionalMatch, true);
  assert.equal(participant.cif.toLowerCase().includes('00000011'), true);
});

test('envía Excel como multipart con token y permite que el navegador fije boundary', async () => {
  let request;
  const client = clientWith({ importedCount: 22, inserted: 22, updated: 0, rejected: [] },
    (url, options) => { request = { url, ...options }; });
  const file = new Blob(['synthetic workbook'], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const result = await client.importInstitutionalRecordsFile(file, 'Pruebas-2026');
  assert.equal(result.importedCount, 22);
  assert.equal(request.body.get('sourceBatch'), 'Pruebas-2026');
  assert.ok(request.body.get('file'));
  assert.equal(new Headers(request.headers).get('Authorization'), 'Bearer synthetic-admin-token');
  assert.equal(new Headers(request.headers).get('Content-Type'), null);
});

test('en Vercel envía Excel al bucket privado sin reenviar el JWT', async () => {
  const sent = [];
  const address = 'https://' + 'a'.repeat(32) + '.r2.cloudflarestorage.com/private-test/quarantine/fixture?X-Amz-Signature=example';
  const client = clientWith(null, (url, options) => sent.push({ url: String(url), ...options }), true, async (url) => {
    if (String(url).endsWith('/files/stage')) return new Response(JSON.stringify({ success:true,data:{url:address,ticket:'fixture'} }), { status:201 });
    if (String(url) === address) return new Response(null, {status:200});
    return new Response(JSON.stringify({success:true,data:{importedCount:1}}), {status:200});
  });
  const file = new File(['synthetic workbook'], 'padron.xlsx', { type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  assert.equal((await client.importInstitutionalRecordsFile(file, 'QA')).importedCount, 1);
  assert.equal(JSON.parse(sent[0].body).path, '/api/admin/institutional-records/import');
  assert.equal(new Headers(sent[0].headers).get('Authorization'), 'Bearer synthetic-admin-token');
  assert.equal(sent[1].url, address);
  assert.equal(sent[1].credentials, 'omit');
  assert.equal(new Headers(sent[1].headers).get('Authorization'), null);
  assert.deepEqual(JSON.parse(sent[2].body), { sourceBatch:'QA', __uamFile:'fixture' });
  assert.equal(new Headers(sent[2].headers).get('Authorization'), 'Bearer synthetic-admin-token');
});

test('preserva CIF con ceros iniciales, correos externos, matrículas y no eleva coincidencia sin institutionalMatch', async () => {
  const client = clientWith([
    {
      id: 'stu-uamv',
      email: 'ana.uam+2026@uamv.edu.ni',
      role: 'STUDENT',
      approvalStatus: 'APPROVED',
      emailVerified: true,
      institutionalMatch: true,
      createdAt: '2026-11-21',
      studentProfile: {
        cif: '00123456',
        firstName: 'Ana',
        lastName: 'Pérez',
        major: 'Ingeniería Industrial',
        institutionalRecordId: 'rec-00123456',
        institutionalRecord: { active: true, academicStatus: 'STUDENT' },
      },
    },
    {
      id: 'stu-unmatched',
      email: 'ajeno@outlook.com',
      role: 'STUDENT',
      approvalStatus: 'PENDING',
      emailVerified: false,
      institutionalMatch: false,
      createdAt: '2026-11-21',
      studentProfile: {
        cif: '00123457',
        firstName: 'Luis',
        lastName: 'Gómez',
        major: 'Arquitectura',
        institutionalRecordId: null,
        institutionalRecord: { active: true, academicStatus: 'STUDENT' },
      },
    },
  ]);

  const participants = await client.getParticipants();
  assert.equal(participants[0].cif, '00123456');
  assert.equal(participants[0].email, 'ana.uam+2026@uamv.edu.ni');
  assert.equal(participants[0].institutionalMatch, true);
  assert.equal(participants[1].cif, '00123457');
  assert.equal(participants[1].institutionalMatch, false);

  const rosterClient = clientWith({
    records: [
      {
        id: 'ver:00123456',
        cif: '00123456',
        academicStatus: 'STUDENT',
        institutionalEmail: 'ana.uam+2026@uamv.edu.ni',
        major: 'Ingeniería Industrial',
        enrollments: [
          { programCode: 'IND-01', programName: 'Ingeniería Industrial', academicStatus: 'ACTIVE' },
          { programCode: 'ADM-02', programName: 'Administración de Empresas', academicStatus: 'ALUMNI' },
        ],
      },
    ],
    pagination: { page: 1, limit: 200, total: 1, pages: 1 },
    source: { id: 'ver', filename: 'padron.xlsx', activatedAt: '2026-11-21T00:00:00Z' },
  });
  const roster = await rosterClient.getInstitutionalRecords('00123456', true);
  assert.equal(roster.records[0].cif, '00123456');
  assert.equal(roster.records[0].institutionalEmail, 'ana.uam+2026@uamv.edu.ni');
  assert.equal(roster.records[0].enrollments.length, 2);
});
