'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');

if (process.env.RUN_DATABASE_TESTS !== '1') {
  test('DEF-03 a DEF-05 por HTTP', { skip: 'Requiere PostgreSQL desechable' }, () => {});
} else {
  const database = new URL(process.env.TEST_DATABASE_URL);
  assert.ok(['127.0.0.1', 'localhost'].includes(database.hostname));
  assert.match(database.pathname, /^\/uam_test_[a-z0-9_]+$/);
  process.env.DATABASE_URL = database.href;
  const adminWebUrl = process.env.UAM_DEF_ADMIN_WEB_URL;
  if (adminWebUrl) {
    assert.match(adminWebUrl, /^http:\/\/127\.0\.0\.1:\d+$/);
    process.env.CORS_ORIGIN = adminWebUrl;
  }

  const db = require('../src/config/prisma');
  const { fixtureAccess } = require('./fixtures/accessSession.cjs');
  const ExcelJS = require('exceljs');

  test('DEF-03 a DEF-05 con datos sintéticos, roles y base desechable', async (t) => {
    const server = require('../src/index').listen(0, '127.0.0.1');
    t.after(async () => {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
      await db.$disconnect();
    });
    await require('node:events').once(server, 'listening');
    const origin = `http://127.0.0.1:${server.address().port}/api`;
    const token = (user) => fixtureAccess(db, user);

    async function request(route, actor, status, body) {
      const response = await fetch(origin + route, {
        method: body === undefined ? 'GET' : 'POST',
        headers: {
          ...(actor ? { Authorization: 'Bearer ' + await token(actor) } : {}),
          ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const binary = /pdf|spreadsheet/.test(response.headers.get('content-type') || '');
      const data = binary ? Buffer.from(await response.arrayBuffer()) : await response.json();
      assert.equal(response.status, status, route + ' ' + JSON.stringify(binary ? 'archivo' : data));
      if (binary) {
        const extension = (response.headers.get('content-type') || '').includes('pdf') ? 'pdf' : 'xlsx';
        assert.match(response.headers.get('content-disposition') || '', new RegExp('^attachment;.*\\.' + extension, 'i'));
      }
      return binary ? data : data.data;
    }

    const browserPassword = 'Synthetic_Admin_2026!';
    const adminHash = adminWebUrl ? await require('bcryptjs').hash(browserPassword, 4) : 'synthetic-unused';
    async function user(role, key) {
      return db.user.create({
        data: {
          role, email: key + '@example.invalid', passwordHash: role === 'ADMIN' ? adminHash : 'synthetic-unused',
          approvalStatus: 'APPROVED', createdAt: new Date('2025-01-01T12:00:00Z'),
          ...(role === 'COMPANY' ? { companyProfile: { create: {
            companyName: 'Empresa homónima', contactName: 'QA', nif: key, sector: 'QA',
            phone: '12345678', location: 'Managua', approvalStatus: 'APPROVED',
          } } } : {}),
        },
        include: { companyProfile: true },
      });
    }
    const [admin, companyA, companyB, student, alumni] = await Promise.all([
      user('ADMIN', 'ad'), user('COMPANY', 'a'), user('COMPANY', 'b'),
      user('STUDENT', 'st'), user('ALUMNI', 'al'),
    ]);
    const idA = companyA.companyProfile.id;
    const idB = companyB.companyProfile.id;
    const payload = {
      title: 'Oferta DEF', description: 'Alcance sintético', requirements: 'SQL',
      opportunityType: 'VACANCY', modality: 'REMOTE', targetCareers: ['Sistemas'],
      schedule: 'Diurno', contactDetails: 'qa@example.invalid', benefitsConditions: 'Práctica',
      slotsAvailable: 5, applicationLimit: 6, location: null,
    };

    await t.test('DEF-03 rechaza borrar capacidad y guarda requisitos y ubicación nulos', async () => {
      const draftRoute = '/company/jobs/drafts';
      for (const patch of [{ slotsAvailable: 0 }, { applicationLimit: -1 }, { applicationLimit: 2 }, { slotsAvailable: 2.5 }]) {
        await request(draftRoute, companyA, 400, { ...payload, ...patch });
        await request('/company/jobs', companyA, 400, { ...payload, ...patch });
      }
      assert.equal(await db.job.count(), 0);
      const draft = await request(draftRoute, companyA, 200, { ...payload, location: 'Sede QA' });
      const endpoint = '/company/jobs/' + draft.id + '/submit';
      await request(draftRoute, companyA, 400, { jobId: draft.id, applicationLimit: null });
      assert.equal((await db.job.findUniqueOrThrow({ where: { id: draft.id } })).applicationLimit, 6);
      await request(draftRoute, companyA, 200, { jobId: draft.id, location: null, requirements: null });
      const [stored] = await db.$queryRaw`SELECT "location", "requirements" FROM "Job" WHERE id = ${draft.id}`;
      assert.deepEqual(stored, { location: null, requirements: null });
      await request(endpoint, companyA, 400, {});
      assert.equal(await db.jobEvent.count({ where: { jobId: draft.id, eventType: 'EV_JOB_02' } }), 0);
      await db.job.update({ where: { id: draft.id }, data: { requirements: '' } });
      await request(endpoint, companyA, 400, {});
      await request(endpoint, companyA, 200, { requirements: 'SQL' });
      const event = await db.jobEvent.findFirstOrThrow({ where: { jobId: draft.id, eventType: 'EV_JOB_02' } });
      assert.equal(event.toStatus, 'PENDING_APPROVAL');
      assert.equal(event.metadata.submittedSnapshot.requirements, 'SQL');
      assert.equal(event.metadata.submittedSnapshot.location, null);
    });

    const date = new Date('2025-02-01T06:00:00Z');
    async function job(companyProfileId, title) {
      return db.job.create({ data: { ...payload, title, companyProfileId, status: 'OPEN', createdAt: date } });
    }
    const jobA = await job(idA, 'Oferta Alpha A');
    await job(idA, 'Oferta Alpha 2');
    const jobB = await job(idB, 'Oferta Alpha B');
    const accepted = await db.application.create({ data: {
      userId: student.id, jobId: jobA.id, status: 'ACCEPTED', appliedAt: date,
      events: { create: [
        { eventType: 'EV_APP_02', toStatus: 'REVIEWING', createdAt: new Date(+date + 3_600_000) },
        { eventType: 'EV_APP_02', toStatus: 'ACCEPTED', createdAt: new Date(+date + 7_200_000) },
      ] },
    } });
    await db.application.createMany({ data: [
      { userId: student.id, jobId: jobB.id, status: 'ACCEPTED', appliedAt: date },
      { userId: alumni.id, jobId: jobA.id, status: 'PENDING', appliedAt: date },
    ] });

    await t.test('DEF-04 filtra catálogo y estados antes de paginar con aislamiento por rol', async () => {
      const catalog = '/participants/jobs/catalog';
      const filter = `?search=Alpha&modality=REMOTE&companyProfileId=${idA}&limit=1`;
      const first = await request(catalog + filter, student, 200);
      const second = await request(catalog + filter + '&page=2', alumni, 200);
      assert.equal(first.pagination.total, 2);
      assert.deepEqual(new Set([first.jobs[0].companyProfile.id, second.jobs[0].companyProfile.id]), new Set([idA]));
      assert.notEqual(first.jobs[0].id, second.jobs[0].id);
      assert.equal((await request(catalog + '?companyProfileId=missing', student, 200)).pagination.total, 0);
      await request(catalog + filter + '&companyProfileId=' + idB, student, 400);
      await request(catalog + filter, companyA, 403);
      const applicants = '/company/jobs/' + jobA.id + '/applications';
      const list = await request(applicants + '?status=ACCEPTED', companyA, 200);
      assert.deepEqual(list.applications.map(({ id }) => id), [accepted.id]);
      assert.equal(list.totalApplications, 1);
      assert.equal((await request(applicants + '?status=WITHDRAWN', companyA, 200)).totalApplications, 0);
      await request(applicants + '?status=ACCEPTED', companyB, 403);
      await request(applicants + '?CIF=00001234', companyA, 400);
      const history = '/participants/applications';
      assert.equal((await request(history + '?status=ACCEPTED', student, 200)).length, 2);
      assert.equal((await request(history + '?status=ACCEPTED', alumni, 200)).length, 0);
      await request(history + '?status=PENDING&status=ACCEPTED', alumni, 400);
      await request(history + '?status=INVALID', student, 400);
      await db.user.update({ where: { id: alumni.id }, data: { authVersion: { increment: 1 } } });
      await request(history + '?status=PENDING', alumni, 401);
    });

    await t.test('DEF-05 limita los seis grupos y el contenido de XLSX y PDF a la empresa', async () => {
      const route = '/admin/reports';
      const query = '?companyProfileId=' + idA;
      const report = await request(route + query, admin, 200);
      assert.equal(report.filters.companyProfileId, idA);
      assert.equal(report.publishedOpportunities.totalDistinctJobs, 2);
      assert.equal(report.applications.totalAttempts, 2);
      assert.equal(report.applications.uniqueParticipants, 2);
      assert.equal(report.companyActivity.registered, 1);
      assert.equal(report.companyActivity.withPublishedOpportunities, 1);
      assert.equal(report.selectedParticipants.uniqueSelectedUsers, 1);
      assert.deepEqual(report.responseTimes, {
        medianHoursToFirstReview: 1, medianHoursToDecision: 2, sampleSizeReviews: 1, sampleSizeDecisions: 1,
      });
      assert.deepEqual(report.opportunitiesByCareer, [{ career: 'Sistemas', opportunitiesCount: 2, applicationsCount: 2 }]);
      assert.equal((await request(route + '?companyId=' + idB, admin, 200)).applications.totalAttempts, 1);
      assert.equal((await request(route, admin, 200)).selectedParticipants.uniqueSelectedUsers, 1);
      const missing = await request(route + '?companyProfileId=missing', admin, 200);
      assert.equal(missing.companyActivity.registered, 0);
      assert.deepEqual(missing.opportunitiesByCareer, []);
      const window = await request(route + query + '&startDate=2025-02-01&endDate=2025-02-01&career=Sistemas&modality=REMOTE&opportunityType=VACANCY', admin, 200);
      assert.equal(window.publishedOpportunities.totalDistinctJobs, 2);
      assert.equal(window.applications.totalAttempts, 2);
      assert.equal(window.companyActivity.registered, 0);
      assert.equal((await request(route + query + '&opportunityType=INTERNSHIP', admin, 200)).companyActivity.withPublishedOpportunities, 0);
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(await request(route + '/export' + query + '&format=xlsx', admin, 200));
      const rows = [];
      workbook.worksheets.forEach((sheet) => sheet.eachRow((row) => rows.push(row.values)));
      assert.equal(rows.find((row) => row.includes('Postulaciones totales')).at(-1), 2);
      assert.ok(rows.some((row) => row.some((value) => String(value).includes(idA))));
      assert.ok(!rows.some((row) => row.some((value) => String(value).includes(idB))));
      const pdf = await request(route + '/jobs' + query + '&format=pdf', admin, 200);
      const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
      const loading = getDocument({ data: new Uint8Array(pdf), useSystemFonts: false });
      const document = await loading.promise;
      let text = '';
      for (let page = 1; page <= document.numPages; page++) {
        const content = await (await document.getPage(page)).getTextContent();
        text += content.items.map(({ str }) => str).join(' ') + ' ';
      }
      await loading.destroy();
      assert.ok(text.includes(idA) && !text.includes(idB));
      assert.match(text, /Postulaciones totales\s+2/);
      await request(route + query, null, 401);
      await request(route + '/export' + query, companyA, 403);
      await request(route + '/export' + query + '&companyId=' + idB, admin, 400);
    });

    await t.test('CP-10 coteja 14 vacantes, 11 postulaciones y dos seleccionados distintos en los tres formatos', async () => {
      const period = new Date('2026-03-02T12:00:00Z');
      const jobs = await db.job.createManyAndReturn({ data: Array.from({ length: 14 }, (_, index) => ({
        ...payload, title: 'Prueba CP-10 ' + index, companyProfileId: idA, status: 'OPEN', createdAt: period,
      })) });
      await db.application.createMany({ data: jobs.slice(0, 11).map((job, index) => ({
        userId: index === 2 ? alumni.id : student.id,
        jobId: job.id, status: index < 3 ? 'ACCEPTED' : 'PENDING', appliedAt: period,
      })) });
      const filter = '?startDate=2026-03-02&endDate=2026-03-02&modality=REMOTE&opportunityType=VACANCY&companyProfileId=' + idA;
      const data = await request('/admin/reports' + filter, admin, 200);
      const measures = [
        ['Oportunidades distintas', data.publishedOpportunities.totalDistinctJobs, 14],
        ['Postulaciones totales', data.applications.totalAttempts, 11],
        ['Participantes únicos seleccionados', data.selectedParticipants.uniqueSelectedUsers, 2],
      ];
      assert.equal(data.selectedParticipants.totalAcceptedApplications, 3);
      for (const key of ['publishedOpportunities', 'applications', 'opportunitiesByCareer', 'companyActivity', 'selectedParticipants', 'responseTimes']) assert.ok(key in data);
      const xlsx = new ExcelJS.Workbook();
      await xlsx.xlsx.load(await request('/admin/reports/export' + filter + '&format=xlsx', admin, 200));
      const rows = [];
      xlsx.worksheets.forEach(sheet => sheet.eachRow(row => rows.push(row.values)));
      const binary = await request('/admin/reports/export' + filter + '&format=pdf', admin, 200);
      const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
      const loading = getDocument({ data: new Uint8Array(binary), useSystemFonts: false });
      const pdf = await loading.promise;
      let content = '';
      try {
        for (let p = 1; p <= pdf.numPages; p++) {
          const page = await pdf.getPage(p);
          content += (await page.getTextContent()).items.map(x => x.str).join(' ') + ' ';
        }
      } finally {
        await loading.destroy();
      }
      for (const [label, json, expected] of measures) {
        assert.equal(json, expected);
        assert.ok(rows.some(row => row.includes(label) && row.at(-1) === expected), label);
        assert.ok(content.replace(/\s+/g,' ').includes(label + ' ' + expected), label);
      }
    });


    if (adminWebUrl) {
      await t.test('DEF-05 en navegador: aplica empresa y descarga XLSX y PDF', async (browserTest) => {
        const path = require('node:path');
        const { createRequire } = require('node:module');
        const fromWeb = createRequire(path.resolve(__dirname, '../../app_web/package.json'));
        const { chromium } = fromWeb('playwright-core');
        const browser = await chromium.launch({ channel: 'chrome' });
        browserTest.after(() => browser.close());
        const context = await browser.newContext({ acceptDownloads: true });
        await context.addInitScript((session) => {
          sessionStorage.setItem('uam_admin_token', session.jwt);
          sessionStorage.setItem('uam_admin_user', JSON.stringify(session.user));
        }, { jwt: await token(admin), user: { id: admin.id, role: 'ADMIN', email: admin.email } });
        await context.route('http://127.0.0.1:5059/api/**', async (route) => {
          const url = new URL(route.request().url());
          const response = await route.fetch({ url: origin + url.pathname.slice(4) + url.search });
          await route.fulfill({ response });
        });
        const page = await context.newPage();
        await page.goto(adminWebUrl + '/dashboard/reportes');
        await page.getByLabel('Desde', { exact: true }).fill('2025-01-01');
        await page.getByLabel('Hasta', { exact: true }).fill('2025-12-31');
        const selector = page.locator('#report-company');
        const apply = page.getByRole('button', { name: 'Aplicar filtros' });
        const exportXlsx = page.locator('#btn-exportar-xlsx');
        const select = async (companyProfileId, expectedCount) => {
          await selector.click();
          await page.getByRole('option', {
            name: companyProfileId ? new RegExp(companyProfileId.slice(0, 8)) : 'Todas las empresas',
          }).click();
          assert.equal(await exportXlsx.isDisabled(), true);
          const [report] = await Promise.all([
            page.waitForResponse((response) => {
              const url = new URL(response.url());
              return url.pathname === '/api/admin/reports' &&
                url.searchParams.get('companyProfileId') === companyProfileId;
            }),
            apply.click(),
          ]);
          assert.equal((await report.json()).data.applications.totalAttempts, expectedCount);
        };
        await select(idA, 2);
        for (const [format, control] of [['xlsx', exportXlsx], ['pdf', page.locator('#btn-exportar-pdf')]]) {
          const [download, response] = await Promise.all([
            page.waitForEvent('download'),
            page.waitForResponse((reply) => {
              const url = new URL(reply.url());
              return url.pathname === '/api/admin/reports/export' &&
                url.searchParams.get('companyProfileId') === idA && url.searchParams.get('format') === format;
            }),
            control.click(),
          ]);
          assert.equal(response.status(), 200);
          assert.ok(download.suggestedFilename().endsWith('.' + format));
          assert.equal(await download.failure(), null);
        }
        await select(idB, 1);
        await select(null, 3);
      });

      if (process.env.UAM_DEF_A11Y) {
        await t.test('CP-19: siete rutas administrativas con axe y teclado', async (a11yTest) => {
          const { createRequire } = require('node:module');
          const { resolve } = require('node:path');
          const fromWeb = createRequire(resolve(__dirname, '../../app_web/package.json'));
          const fromAdmin = createRequire(resolve(__dirname, '../../web_admin/package.json'));
          const { chromium } = fromWeb('playwright-core');
          const browser = await chromium.launch({ channel: 'chrome' });
          a11yTest.after(() => browser.close());
          const summary = [];
          for (const width of [1440, 390]) {
            const context = await browser.newContext({ viewport: { width, height: 844 }, bypassCSP: true });
            await context.route('http://127.0.0.1:5059/api/**', async (route) => {
              const url = new URL(route.request().url());
              const response = await route.fetch({ url: origin + url.pathname.slice(4) + url.search });
              await route.fulfill({ response });
            });
            const page = await context.newPage();
            const routes = ['/login', '/dashboard', '/dashboard/usuarios', '/dashboard/empresas',
              '/dashboard/vacantes', '/dashboard/reportes', '/dashboard/actividad'];
            for (const route of routes) {
              if (route === '/dashboard' && process.env.UAM_DEF_A11Y === 'baseline') {
                await context.addInitScript((session) => {
                  sessionStorage.setItem('uam_admin_token', session.jwt);
                  sessionStorage.setItem('uam_admin_user', JSON.stringify(session.user));
                }, { jwt: await token(admin), user: { id: admin.id, role: 'ADMIN', email: admin.email } });
              }
              await page.goto(adminWebUrl + route, { waitUntil: 'networkidle' });
              assert.ok(new URL(page.url()).pathname === route, page.url());
              await page.locator('main').waitFor({ state: 'visible' });
              const verifyInteractions = process.env.UAM_DEF_A11Y !== 'baseline';
              if (verifyInteractions && route === '/login') {
                await page.getByLabel('Correo Electrónico', { exact: true }).fill(admin.email);
                await page.getByLabel('Contraseña', { exact: true }).fill('ContraseñaIncorrecta123!');
                const denied = page.waitForResponse((res) => res.url().endsWith('/api/auth/login') && res.status() === 401);
                await page.getByRole('button', { name: 'Iniciar Sesión' }).click();
                await denied;
                await page.getByText(/credenciales|incorrect|inválid/i).first().waitFor();
              }
              await page.addScriptTag({ path: fromAdmin.resolve('axe-core/axe.min.js') });
              const audit = await page.evaluate(async () => {
                const scan = await window.axe.run({ runOnly: {
                  type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'],
                } });
                return scan.violations.map(({ id, impact, nodes }) => ({
                  id, impact, targets: nodes.map(({ target, failureSummary }) => ({ target, failureSummary })),
                }));
              });
              await page.keyboard.press('Tab');
              const layout = await page.evaluate(() => ({
                overflow: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
                focus: document.activeElement?.matches('a, button, input, select, textarea, [tabindex]'),
              }));
              summary.push({ width, route, ...layout, violations: audit });
              if (verifyInteractions && route === '/login') {
                await page.getByLabel('Contraseña', { exact: true }).fill(browserPassword);
                await page.getByRole('button', { name: 'Iniciar Sesión' }).click();
                await page.waitForURL('**/dashboard');
              }
              if (verifyInteractions && route === '/dashboard/usuarios') {
                await page.locator('[aria-label="Rol académico"]').press('Space');
                const filter = page.waitForResponse((res) => {
                  const url = new URL(res.url());
                  return url.pathname === '/api/admin/participants' && url.searchParams.get('role') === 'ALUMNI' && res.ok();
                });
                await page.getByRole('option', { name: 'Egresados' }).click();
                await filter;
              }
            }
            await context.close();
          }
          console.log('CP19_AXE=' + JSON.stringify(summary));
          if (process.env.UAM_DEF_A11Y !== 'baseline') {
            assert.equal(summary.filter((row) => row.violations.some((item) =>
              ['serious', 'critical'].includes(item.impact))).length, 0);
            assert.ok(summary.every((row) => row.overflow <= 1 && row.focus));
          }
        });
      }
    }
  });
}
