'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
const { performance } = require('node:perf_hooks');
if (process.env.RUN_DATABASE_TESTS !== '1' || process.env.RUN_CATALOG_BENCHMARK !== '1') {
  test('benchmark catálogo PostgreSQL opt-in', { skip: 'Requiere base temporal y RUN_CATALOG_BENCHMARK=1' }, () => {});
} else {
  const target = new URL(process.env.TEST_DATABASE_URL || 'invalid:');
  if (!['localhost', '127.0.0.1', '[::1]'].includes(target.hostname) || !/^\/uam_test_[a-z0-9_]+$/.test(target.pathname)) throw Error('Base desechable requerida');
  const { PrismaClient } = require('@prisma/client'), { PrismaPg } = require('@prisma/adapter-pg');
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: target.href }), log: [{ emit: 'event', level: 'query' }] });
  const { createCatalogHandler } = require('../src/services/jobCatalogService');
  let queries = 0, sqlMs = 0;
  db.$on('query', event => { queries++; sqlMs += event.duration; });
  test('catálogo sintético: latencia, consultas y memoria con paginación estable', { timeout: 120000 }, async () => {
    const reports = [];
    try {
      const suffix = crypto.randomUUID();
      const owner = await db.user.create({ data: { email: `bench-co-${suffix}@example.invalid`, role: 'COMPANY', passwordHash: 'fixture', companyProfile: { create: { companyName: 'Empresa sintética rendimiento', contactName: 'Prueba', nif: suffix, sector: 'Tecnología', phone: '00000000', location: 'Managua' } } }, include: { companyProfile: true } });
      const student = await db.user.create({ data: { email: `bench-user-${suffix}@example.invalid`, role: 'STUDENT', passwordHash: 'fixture', studentProfile: { create: { cif: String(crypto.randomInt(10000000, 99999999)), firstName: 'Prueba', lastName: 'Sintética', major: 'Sistemas', skills: ['Dart', 'SQL'], preferredModalities: ['REMOTE'] } } } });
      const handler = createCatalogHandler(db);
      const invoke = async query => {
        const res = { code: 200, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
        await handler({ user: { userId: student.id }, query }, res);
        assert.equal(res.code, 200); assert.equal(res.body.success, true);
        return res.body.data;
      };
      let seeded = 0;
      for (const size of [250, 1000, 3000]) {
        const jobs = [], versions = [];
        for (let index = seeded; index < size; index++) {
          const id = crypto.randomUUID();
          const published = { title: `Desarrollo ${index}`, description: 'Oportunidad ficticia de programación y aprendizaje. '.repeat(15), requirements: 'Dart SQL trabajo en equipo. '.repeat(8), sector: index % 2 ? 'Tecnología' : 'Servicios', opportunityType: 'INTERNSHIP', targetCareers: ['Sistemas'], location: index % 2 ? 'Managua' : 'Masaya', modality: index % 2 ? 'REMOTE' : 'ON_SITE', slotsAvailable: 2, applicationLimit: 25, schedule: 'Prueba', contactDetails: 'example.invalid', benefitsConditions: 'Ficticias' };
          jobs.push({ id, companyProfileId: owner.companyProfile.id, status: 'OPEN', publishedAt: new Date('2026-10-01'), ...published });
          versions.push({ id: crypto.randomUUID(), jobId: id, versionNumber: 1, ...published });
        }
        await db.job.createMany({ data: jobs }); await db.jobVersion.createMany({ data: versions });
        await db.$executeRaw`UPDATE "Job" j SET "currentVersionId"=v.id FROM "JobVersion" v WHERE v."jobId"=j.id AND j."companyProfileId"=${owner.companyProfile.id}`;
        if (!seeded) await db.savedJob.createMany({ data: jobs.slice(0, 30).map(job => ({ userId: student.id, jobId: job.id })) });
        seeded = size;
        for (const query of [{ view: 'explore' }, { view: 'recommended' }, { view: 'explore', modality: 'REMOTE', search: 'programación' }, { view: 'saved' }]) {
          await invoke(query); // calentamiento excluido de mediciones
          const samples = [];
          for (let run = 0; run < 3; run++) {
            global.gc?.(); // normaliza basura de la siembra; no mide memoria pico.
            queries = 0; sqlMs = 0;
            const before = process.memoryUsage(), started = performance.now();
            const data = await invoke(query);
            const elapsedMs = performance.now() - started, after = process.memoryUsage();
            assert.ok(data.jobs.length <= 20);
            samples.push({ elapsedMs: +elapsedMs.toFixed(2), queries, sqlMs, heapDeltaMiB: +((after.heapUsed - before.heapUsed) / 1048576).toFixed(2), rssMiB: +(after.rss / 1048576).toFixed(2) });
          }
          const first = await invoke(query), second = await invoke({ ...query, page: '2' });
          assert.deepEqual((await invoke(query)).jobs.map(j => j.id), first.jobs.map(j => j.id));
          assert.equal(new Set([...first.jobs, ...second.jobs].map(j => j.id)).size, first.jobs.length + second.jobs.length);
          const times = samples.map(s => s.elapsedMs).sort((a, b) => a - b);
          reports.push({ seededJobs: size, query, medianMs: times[1], maxMs: times[2], samples });
        }
      }
      console.log('CATALOG_BENCHMARK=' + JSON.stringify(reports));
    } finally { await db.$disconnect(); }
  });
}
