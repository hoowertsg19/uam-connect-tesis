"use strict";
const test = require("node:test"),
  assert = require("node:assert/strict"),
  crypto = require("node:crypto"),
  http = require("node:http");
if (process.env.RUN_DATABASE_TESTS !== "1")
  test(
    "gestión administrativa completa en PostgreSQL",
    { skip: "Requiere base aislada" },
    () => {},
  );
else {
  const target = new URL(process.env.TEST_DATABASE_URL || "invalid:");
  if (
    !["localhost", "127.0.0.1", "[::1]"].includes(target.hostname) ||
    !/^\/uam_test_[a-z0-9_]+$/.test(target.pathname)
  )
    throw Error("Base desechable requerida");
  process.env.DATABASE_URL = target.href;
  process.env.JWT_SECRET = "admin-management-fixture-32-characters-minimum";
  const dotenvPath = require.resolve("dotenv");
  require.cache[dotenvPath] = {
    id: dotenvPath,
    filename: dotenvPath,
    loaded: true,
    exports: { config: () => ({}) },
  };
  const db = require("../src/config/prisma");
  const { fixtureAccess } = require("./fixtures/accessSession.cjs");
  test(
    "bandejas, expedientes, prioridades, actividad y tres herramientas IA sin decisiones automáticas",
    { timeout: 90000 },
    async (t) => {
      const app = require("../src/index");
      const server = await new Promise((resolve) => {
        const v = app.listen(0, "127.0.0.1", () => resolve(v));
      });
      let aiCalls = 0,
        lastPrompt = "",
        providerHook = null;
      const provider = await new Promise((resolve) => {
        const v = http
          .createServer(async (req, res) => {
            let body = "";
            for await (const chunk of req) body += chunk;
            lastPrompt = body;
            aiCalls++;
            if (providerHook) await providerHook();
            res.setHeader("Content-Type", "application/json");
            res.end(
              JSON.stringify({
                response: JSON.stringify({
                  summary: "Revisar el nivel de experiencia.",
                  findings: [
                    {
                      field: "description",
                      quote: "cinco años de experiencia",
                      observation: "Confirma si corresponde a una pasantía.",
                    },
                  ],
                  draft:
                    "Por favor, aclaren el nivel de experiencia requerido para la pasantía.",
                }),
              }),
            );
          })
          .listen(0, "127.0.0.1", () => resolve(v));
      });
      const saved = {
        AI_EXTERNAL_ENABLED: process.env.AI_EXTERNAL_ENABLED,
        AI_PROVIDER: process.env.AI_PROVIDER,
        OLLAMA_ENDPOINT: process.env.OLLAMA_ENDPOINT,
      };
      t.after(async () => {
        for (const [k, v] of Object.entries(saved)) {
          if (v === undefined) delete process.env[k];
          else process.env[k] = v;
        }
        await new Promise((r) => server.close(r));
        await new Promise((r) => provider.close(r));
        await db.$disconnect();
      });
      const suffix = crypto.randomUUID(),
        admin = await db.user.create({
          data: {
            email: "admin-" + suffix + "@example.invalid",
            passwordHash: "fixture",
            role: "ADMIN",
            approvalStatus: "APPROVED",
            adminProfile: {
              create: { firstName: "Equipo", lastName: "Auditoría" },
            },
          },
        }),
        student = await db.user.create({
          data: {
            email: "student-" + suffix + "@example.invalid",
            passwordHash: "fixture",
            role: "STUDENT",
            approvalStatus: "APPROVED",
            verifiedAt: new Date(),
            emailVerifiedAt: new Date(),
          },
        });
      async function api(path, user = admin, method = "GET", body) {
        const response = await fetch(
          "http://127.0.0.1:" + server.address().port + "/api/admin" + path,
          {
            method,
            headers: {
              "Content-Type": "application/json",
              ...(user
                ? {
                    Authorization:
                      "Bearer " +
                      await fixtureAccess(db, user),
                  }
                : {}),
            },
            ...(body ? { body: JSON.stringify(body) } : {}),
          },
        );
        return { status: response.status, body: await response.json() };
      }
      const companies = [];
      for (const [i, status] of ["PENDING", "APPROVED", "REJECTED"].entries()) {
        const user = await db.user.create({
          data: {
            email: "company-" + i + suffix + "@example.invalid",
            passwordHash: "NEVER_EXPOSE_HASH",
            role: "COMPANY",
            approvalStatus: status,
            createdAt: new Date(Date.now() - (i + 5) * 86400000),
            companyProfile: {
              create: {
                companyName: "Empresa " + suffix + " " + i,
                contactName: "Contacto",
                nif: "NIF-" + i + suffix,
                sector: "Tecnología",
                phone: "88888888",
                location: "Managua",
                officeAddress: "Dirección",
                approvalStatus: status,
              },
            },
          },
          include: { companyProfile: true },
        });
        companies.push(user.companyProfile);
      }
      const owner = companies[1],
        jobs = [];
      for (const [i, status] of [
        "DRAFT",
        "PENDING_APPROVAL",
        "OPEN",
        "PAUSED",
        "CLOSED",
        "ARCHIVED",
        "REJECTED",
      ].entries())
        jobs.push(
          await db.job.create({
            data: {
              companyProfileId: owner.id,
              title: "Oferta " + suffix + " " + i,
              description: "Se requieren cinco años de experiencia.",
              status,
              createdAt: new Date(Date.now() - (10 - i) * 86400000),
            },
          }),
        );
      const pending = jobs[1],
        previous = {
          title: pending.title,
          description: "Se requieren cinco años de experiencia.",
          modality: "ON_SITE",
          schedule: "Medio tiempo",
          targetCareers: ["Diseño"],
          benefitsConditions: "Aprendizaje",
          contactDetails: "contacto@example.invalid",
          opportunityType: "INTERNSHIP",
          slotsAvailable: 1,
          applicationLimit: 25,
        };
      const first = await db.jobEvent.create({
        data: {
          jobId: pending.id,
          eventType: "EV_JOB_02",
          actorUserId: admin.id,
          metadata: { submittedSnapshot: previous },
          createdAt: new Date(Date.now() - 5 * 86400000),
        },
      });
      await db.approvalDecision.create({
        data: {
          jobId: pending.id,
          decision: "REJECTED",
          reason: "Aclarar modalidad y experiencia.",
          decidedByUserId: admin.id,
          reviewRequestEventId: first.id,
        },
      });
      const latest = await db.jobEvent.create({
        data: {
          jobId: pending.id,
          eventType: "EV_JOB_02",
          actorUserId: admin.id,
          metadata: { submittedSnapshot: { ...previous, modality: "REMOTE" } },
          createdAt: new Date(Date.now() - 4 * 86400000),
        },
      });
      await db.activityLog.create({
        data: {
          userId: admin.id,
          eventType: "EV_JOB_03",
          actionType: "INTERNAL_ACTION",
          entityName: "Job",
          details: JSON.stringify({
            jobId: pending.id,
            reason: "Aclarar experiencia",
          }),
        },
      });
      for (const path of [
        "/workspace/companies",
        "/workspace/jobs",
        "/workspace/queue",
        "/workspace/operations",
        "/workspace/companies/" + owner.id,
        "/workspace/jobs/" + pending.id,
        "/workspace/participants/" + student.id,
      ]) {
        assert.equal((await api(path, null)).status, 401, path);
        assert.equal((await api(path, student)).status, 403, path);
      }
      let r = await api(
        "/workspace/companies?status=ALL&search=" + suffix + "&limit=1&page=99",
      );
      assert.equal(r.status, 200);
      assert.equal(r.body.data.pagination.total, 3);
      assert.equal(r.body.data.pagination.page, 3);
      assert.equal(r.body.data.rows.length, 1);
      assert.equal(r.body.data.counts.APPROVED, 1);
      assert.doesNotMatch(
        JSON.stringify(r.body),
        /NEVER_EXPOSE_HASH|passwordHash/,
      );
      for (const status of ["PENDING", "APPROVED", "REJECTED"]) {
        r = await api(
          "/workspace/companies?status=" + status + "&search=" + suffix,
        );
        assert.equal(r.body.data.rows.length, 1);
        assert.equal(r.body.data.rows[0].approvalStatus, status);
      }
      for (const status of [
        "DRAFT",
        "PENDING_APPROVAL",
        "OPEN",
        "PAUSED",
        "CLOSED",
        "ARCHIVED",
        "REJECTED",
      ]) {
        r = await api("/workspace/jobs?status=" + status + "&search=" + suffix);
        assert.equal(r.status, 200);
        assert.equal(r.body.data.rows.length, 1);
        assert.equal(r.body.data.rows[0].status, status);
      }
      for (const path of [
        "/workspace/jobs?status=BOGUS",
        "/workspace/companies?status=OPEN",
        "/workspace/jobs?sort=BAD",
      ])
        assert.equal((await api(path)).status, 400);
      r = await api("/workspace/companies/" + owner.userId);
      assert.equal(r.status, 200);
      assert.equal(r.body.data.id, owner.id);
      assert.equal(r.body.data.jobs.length, 7);
      r = await api("/workspace/jobs/" + pending.id);
      assert.equal(r.status, 200);
      assert.equal(r.body.data.modality, "REMOTE");
      assert.equal(r.body.data.reviewRequestEventId, latest.id);
      assert.equal(r.body.data.decisions[0].actor, "Equipo Auditoría");
      assert.equal(r.body.data.changes[0].before, "Presencial");
      assert.equal(r.body.data.changes[0].after, "Remota");
      assert.equal(r.body.data.hasPrevious, true);
      assert.ok(r.body.data.waitingHours >= 95);
      assert.doesNotMatch(JSON.stringify(r.body), /passwordHash/);
      assert.equal((await api("/workspace/jobs/missing")).status, 404);
      assert.equal((await api("/workspace/companies/missing")).status, 404);
      assert.equal(
        (await api("/workspace/participants/" + admin.id)).status,
        404,
      );
      r = await api("/workspace/queue");
      assert.equal(r.status, 200);
      assert.ok(
        r.body.data.some(
          (row) => row.href === "/dashboard/vacantes/" + pending.id,
        ),
      );
      assert.ok(
        r.body.data.every(
          (row, i, rows) =>
            i === 0 || Date.parse(rows[i - 1].since) <= Date.parse(row.since),
        ),
      );
      r = await api("/audit?search=" + encodeURIComponent(suffix));
      assert.equal(r.status, 200);
      assert.ok(
        r.body.data.events.some(
          (e) => e.href === "/dashboard/vacantes/" + pending.id,
        ),
      );
      r = await api("/audit?search=NON_EXISTING_VALUE");
      assert.equal(r.body.data.pagination.total, 0);
      r = await api("/workspace/operations");
      assert.equal(r.status, 200);
      assert.equal(r.body.data.mail.configured, false);
      assert.equal(r.body.data.worker.state, "unknown");
      assert.doesNotMatch(
        JSON.stringify(r.body),
        /SMTP_PASS|NEVER_EXPOSE_HASH|passwordHash/,
      );
      assert.equal(
        (
          await api(
            "/workspace/jobs/" + pending.id + "/assistant",
            student,
            "POST",
            { mode: "analyze", reviewRequestEventId: latest.id },
          )
        ).status,
        403,
      );
      process.env.AI_EXTERNAL_ENABLED = "false";
      const unavailable = await api('/workspace/jobs/' + pending.id, admin);
      assert.equal(unavailable.body.data.assistantAvailability.available, false);
      assert.equal(unavailable.body.data.assistantAvailability.code, 'AI_DISABLED');
      r = await api(
        "/workspace/jobs/" + pending.id + "/assistant",
        admin,
        "POST",
        { mode: "analyze", reviewRequestEventId: latest.id },
      );
      assert.equal(r.status, 503);
      assert.equal(r.body.code, "AI_DISABLED");
      assert.equal(aiCalls, 0);
      process.env.AI_EXTERNAL_ENABLED = "true";
      process.env.AI_PROVIDER = "ollama";
      const available = await api('/workspace/jobs/' + pending.id, admin);
      assert.equal(available.body.data.assistantAvailability.available, true);
      process.env.OLLAMA_ENDPOINT =
        "http://127.0.0.1:" + provider.address().port;
      const before = {
        decisions: await db.approvalDecision.count(),
        notifications: await db.notification.count(),
      };
      for (const mode of ["analyze", "observations", "compare"]) {
        r = await api(
          "/workspace/jobs/" + pending.id + "/assistant",
          admin,
          "POST",
          { mode, reviewRequestEventId: latest.id },
        );
        assert.equal(r.status, 200, JSON.stringify(r.body));
        assert.equal(r.body.data.findings.length, 1);
        if (mode === "compare")
          assert.equal(r.body.data.changes[0].after, "Remota");
        if (mode === "observations")
          assert.match(r.body.data.draft, /Por favor/);
      }
      assert.equal(aiCalls, 3);
      assert.doesNotMatch(lastPrompt, /contacto@example|NEVER_EXPOSE_HASH/);
      assert.equal(await db.approvalDecision.count(), before.decisions);
      assert.equal(await db.notification.count(), before.notifications);
      assert.equal(
        (await db.job.findUnique({ where: { id: pending.id } })).status,
        "PENDING_APPROVAL",
      );
      r = await api(
        "/workspace/jobs/" + pending.id + "/assistant",
        admin,
        "POST",
        { mode: "analyze", reviewRequestEventId: first.id },
      );
      assert.equal(r.status, 409);
      providerHook = () =>
        db.job.update({
          where: { id: pending.id },
          data: { title: pending.title + " actualizado" },
        });
      r = await api(
        "/workspace/jobs/" + pending.id + "/assistant",
        admin,
        "POST",
        { mode: "analyze", reviewRequestEventId: latest.id },
      );
      assert.equal(r.status, 409);
      r = await api(
        "/workspace/jobs/" + pending.id + "/assistant",
        admin,
        "POST",
        { mode: "analyze", reviewRequestEventId: latest.id },
      );
      assert.equal(r.status, 429);
      r = await api("/jobs/" + jobs[2].id + "/status", admin, "PATCH", {
        status: "ARCHIVED",
        reason: "Proceso finalizado",
      });
      assert.equal(r.status, 409);
      r = await api("/jobs/" + jobs[4].id + "/status", admin, "PATCH", {
        status: "ARCHIVED",
        reason: "Proceso finalizado",
      });
      assert.equal(r.status, 200);
      assert.equal(
        (await db.job.findUnique({ where: { id: jobs[4].id } })).status,
        "ARCHIVED",
      );
      r = await api("/jobs/" + pending.id + "/status", admin, "PATCH", {
        status: "OPEN",
        reviewRequestEventId: latest.id,
      });
      assert.equal(r.status, 200, JSON.stringify(r.body));
      r = await api("/workspace/jobs/" + pending.id);
      assert.equal(r.body.data.title, pending.title);
      assert.equal(r.body.data.status, "OPEN");
      const third = await db.jobEvent.create({
        data: {
          jobId: pending.id,
          eventType: "EV_JOB_02",
          actorUserId: admin.id,
          metadata: {
            submittedSnapshot: {
              ...previous,
              title: "Oferta revisada para prueba",
              modality: "HYBRID",
            },
          },
          createdAt: new Date(),
        },
      });
      await db.job.update({
        where: { id: pending.id },
        data: { status: "PENDING_APPROVAL" },
      });
      r = await api("/jobs/" + pending.id + "/status", admin, "PATCH", {
        status: "REJECTED",
        reason: "La modalidad aún necesita aclaración.",
        reviewRequestEventId: third.id,
      });
      assert.equal(r.status, 200);
      r = await api("/workspace/jobs/" + pending.id);
      assert.equal(r.body.data.title, "Oferta revisada para prueba");
      assert.equal(r.body.data.modality, "HYBRID");
      assert.equal(r.body.data.status, "REJECTED");
      assert.equal(r.body.data.hasPrevious, true);
      r = await api("/workspace/companies/" + owner.id);
      assert.equal(
        r.body.data.decisions.length,
        0,
        "Las decisiones de vacante no se confunden con decisiones de empresa",
      );
      await db.job.update({
        where: { id: pending.id },
        data: { status: "DRAFT", title: "Borrador en preparación" },
      });
      r = await api("/workspace/jobs/" + pending.id);
      assert.equal(r.body.data.title, "Borrador en preparación");
    },
  );
}
