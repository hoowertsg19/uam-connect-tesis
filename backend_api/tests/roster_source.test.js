'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const ExcelJS = require('exceljs');
test('Excel es fuente directa; reemplazo inválido y archivo alterado no habilitan CIF', async (t) => {
  const { createRosterSource } = require('../src/services/institutionalRosterSource');
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'uam-roster-source-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const versions = new Map(); let active = null;
  const db = {
    institutionalRosterVersion: {
      async upsert({ where, create }) { const v = versions.get(where.sha256) || { id: 'version-1', ...create }; versions.set(v.sha256, v); return v; },
      async findUnique({ where }) { return [...versions.values()].find(v => v.id === where.id) || null; },
    },
    systemSetting: {
      async upsert({ create, update }) { active = (active ? update : create).value; return { value: active }; },
      async findUnique() { return active ? { value: active } : null; },
    },
    activityLog: { async create() {} },
    async $transaction(fn) { return fn(this); },
  };
  const service = createRosterSource({ db, rootDir: dir });
  await assert.rejects(() => service.lookupCif('22010713'), e => e.statusCode === 503);
  const buffer = await fs.readFile(path.resolve(__dirname, '../../outputs/padron_pruebas/Padron_UAM_Pruebas.xlsx'));
  const source = await service.activateRoster({ buffer, actorUserId: 'admin', filename: 'padron.xlsx' });
  assert.equal(source.recordCount, 22);
  assert.equal(source.activeStudents, 10);
  assert.equal(source.activeAlumni, 10);
  const found = await service.lookupCif('22010713');
  assert.equal(found.record.institutionalEmail, 'amlopez@uamv.edu.ni');
  assert.equal(found.record.academicStatus, 'STUDENT');
  assert.equal(await service.lookupCif('99999999'), null);
  await assert.rejects(() => service.activateRoster({ buffer: Buffer.from('invalid'), actorUserId: 'admin' }));
  assert.equal((await service.lookupCif('22010713')).source.id, source.sourceVersionId);
  const workbook = new ExcelJS.Workbook(); await workbook.xlsx.load(buffer);
  workbook.getWorksheet('Padron').getCell('A2').value = '23019999';
  await fs.writeFile(path.join(dir, found.source.storageKey), Buffer.from(await workbook.xlsx.writeBuffer()));
  await assert.rejects(() => service.lookupCif('22010713'), e => e.statusCode === 503);
});
