"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
if (process.env.RUN_DATABASE_TESTS !== "1") {
  test(
    "catálogo e insights PostgreSQL requieren runner aislado",
    { skip: true },
    () => {},
  );
} else {
  const target = new URL(process.env.TEST_DATABASE_URL || "invalid:");
  if (
    !["localhost", "127.0.0.1"].includes(target.hostname) ||
    !/^\/uam_test_[a-z0-9_]+$/.test(target.pathname)
  )
    throw Error("Base no aislada");
  process.env.DATABASE_URL = target.href;
  const db = require("../src/config/prisma");
  const { createCatalogHandler } = require("../src/services/jobCatalogService");
  const {
    createCompanyInsights,
  } = require("../src/services/companyInsightsService");
  const {
    createNotificationOutboxService,
  } = require("../src/services/notificationOutboxService");
  const invoke = async (fn, userId, query = {}, body = {}) => {
    const res = {
      code: 200,
      status(v) {
        this.code = v;
        return this;
      },
      json(v) {
        this.body = v;
        return this;
      },
    };
    await fn({ user: { userId }, query, body }, res);
    return res;
  };
  test("catálogo publicado, paginación real, aislamiento empresarial y preferencias migradas", async (t) => {
    t.after(() => db.$disconnect());
    const suffix = crypto.randomUUID();
    async function user(role) {
      return db.user.create({
        data: {
          email: role + crypto.randomUUID() + "@example.invalid",
          passwordHash: "fixture",
          role,
          approvalStatus: "APPROVED",
        },
      });
    }
    async function company() {
      const u = await user("COMPANY");
      const c = await db.companyProfile.create({
        data: {
          userId: u.id,
          companyName: "Empresa " + suffix,
          contactName: "Prueba",
          nif: crypto.randomUUID(),
          sector: "Tecnología",
          phone: "00000000",
          location: "Managua",
        },
      });
      return { u, c };
    }
    const a = await company(),
      b = await company(),
      student = await user("STUDENT");
    const admin = await user("ADMIN");
    await db.studentProfile.create({
      data: {
        userId: student.id,
        registrationReviewedAt: new Date(),
        cif: "26" + String(crypto.randomInt(0, 1000000)).padStart(6, "0"),
        firstName: "Ana",
        lastName: "López",
        major: "Ingeniería en Sistemas",
        skills: ["Dart"],
      },
    });
    const jobs = [];
    for (let i = 0; i < 55; i++) {
      const j = await db.job.create({
        data: {
          companyProfileId: a.c.id,
          title: "Publicado " + i,
          description: suffix,
          requirements: "Dart",
          schedule: "Lunes a viernes",
          contactDetails: "demo@example.invalid",
          benefitsConditions: "Aprendizaje",
          status: "OPEN",
          modality: "REMOTE",
          opportunityType: "INTERNSHIP",
          slotsAvailable: 2,
          applicationLimit: 30,
          targetCareers: ["Ingeniería en Sistemas"],
          publishedAt: new Date(),
        },
      });
      const {
        id,
        companyProfileId,
        status,
        createdAt,
        updatedAt,
        currentVersionId,
        publishedAt,
        archivedAt,
        reactivationReviewRequired,
        ...snapshot
      } = j;
      const v = await db.jobVersion.create({
        data: {
          ...snapshot,
          jobId: id,
          versionNumber: 1,
          approvedByUserId: admin.id,
        },
      });
      await db.job.update({
        where: { id },
        data: {
          currentVersionId: v.id,
          title: "SECRETO BORRADOR",
          description: "no publicado",
          modality: "ON_SITE",
        },
      });
      jobs.push({ ...j, versionId: v.id });
    }
    const catalog = createCatalogHandler(db);
    const pages = [];
    for (let page = 1; page <= 3; page++) {
      const r = await invoke(catalog, student.id, {
        search: suffix,
        modality: "REMOTE",
        page: String(page),
      });
      assert.equal(r.code, 200, JSON.stringify(r.body));
      assert.equal(r.body.data.pagination.total, 55);
      pages.push(...r.body.data.jobs);
    }
    assert.equal(new Set(pages.map((j) => j.id)).size, 55);
    assert.equal(JSON.stringify(pages).includes("SECRETO BORRADOR"), false);
    assert.equal(
      (await invoke(catalog, student.id, { search: "SECRETO BORRADOR" })).body
        .data.pagination.total,
      0,
    );
    assert.equal((await invoke(catalog, student.id, { page: "-1" })).code, 400);
    const rec = await invoke(catalog, student.id, {
      view: "recommended",
      search: suffix,
    });
    assert.equal(rec.body.data.jobs.length, 20);
    assert.equal("matchPercentage" in rec.body.data.jobs[0], false);
    await db.savedJob.create({
      data: { userId: student.id, jobId: jobs[0].id },
    });
    await db.job.update({
      where: { id: jobs[0].id },
      data: { status: "CLOSED" },
    });
    const saved = await invoke(catalog, student.id, { view: "saved" });
    assert.equal(
      saved.body.data.jobs.find((j) => j.id === jobs[0].id).capacity
        .isAcceptingApplications,
      false,
    );
    // Recorrido real: buscar/filtrar → consultar dos snapshots → guardar → detalle → postular.
    const fs = require("node:fs/promises"),
      os = require("node:os"),
      path = require("node:path");
    const directory = await fs.mkdtemp(
      path.join(os.tmpdir(), "uam-catalog-test-"),
    );
    process.env.INSTITUTIONAL_ROSTER_DIR = path.join(directory, "rosters");
    t.after(async () => {
      if (
        path.dirname(directory) !== path.resolve(os.tmpdir()) ||
        !path.basename(directory).startsWith("uam-catalog-test-")
      )
        throw Error("Ruta temporal inesperada");
      await fs.rm(directory, { recursive: true, force: true });
    });
    const learner = await db.user.update({
      where: { id: student.id },
      data: {
        email: "catalog" + student.id.replaceAll("-", "") + "@uamv.edu.ni",
        emailVerifiedAt: new Date(),
        verifiedAt: new Date(),
      },
    });
    const profile = await db.studentProfile.findUnique({
      where: { userId: student.id },
    });
    const ExcelJS = require("exceljs");
    const book = new ExcelJS.Workbook();
    const sheet = book.addWorksheet("Padron");
    sheet.addRow([
      "cif",
      "academicStatus",
      "firstName",
      "lastName",
      "email",
      "major",
      "active",
      "graduationYear",
      "gender",
      "faculty",
    ]);
    sheet.addRow([
      profile.cif,
      "STUDENT",
      profile.firstName,
      profile.lastName,
      learner.email,
      profile.major,
      true,
      2027,
      "Femenino",
      "Ingeniería",
    ]);
    await require("../src/services/institutionalRosterSource").activateRoster({
      buffer: Buffer.from(await book.xlsx.writeBuffer()),
      actorUserId: admin.id,
    });
    const participant = require("../src/controllers/participantController");
    const call = async (handler, job, body = {}) => {
      const response = {
        code: 200,
        status(v) {
          this.code = v;
          return this;
        },
        json(v) {
          this.body = v;
          return this;
        },
      };
      await handler(
        {
          user: { userId: student.id },
          params: { jobId: job.id },
          body,
          headers: {},
        },
        response,
      );
      return response;
    };
    const chosen = jobs[1];
    const compared = await Promise.all(
      [chosen, jobs[2]].map((j) => call(participant.getJobById, j)),
    );
    assert.ok(compared.every((r) => r.code === 200));
    assert.equal(compared[0].body.data.title, chosen.title);
    assert.equal((await call(participant.toggleSavedJob, chosen)).code, 201);
    const detail = await call(participant.getJobById, chosen);
    assert.equal(detail.body.data.saved, true);
    assert.equal(detail.body.data.jobVersionId, chosen.versionId);
    const bytes = require("./corePdfFixture")();
    const cv = await db.cvDocument.create({
      data: {
        userId: student.id,
        storageKey: "local_cv:" + crypto.randomUUID() + ".pdf",
        sha256: crypto.createHash("sha256").update(bytes).digest("hex"),
        byteSize: bytes.length,
        originalName: "CV.pdf",
      },
    });
    await db.job.update({
      where: { id: chosen.id },
      data: { applicationDeadline: new Date("2020-01-01") },
    });
    const submitted = await call(participant.applyToJob, chosen, {
      jobVersionId: chosen.versionId,
      cvDocumentId: cv.id,
      idempotencyId: crypto.randomUUID(),
    });
    assert.equal(submitted.code, 201, JSON.stringify(submitted.body));
    const refreshed = await invoke(catalog, student.id, {
      search: suffix,
      acceptingOnly: "false",
    });
    const own = await db.application.findUnique({
      where: { userId_jobId: { userId: student.id, jobId: chosen.id } },
    });
    assert.equal(own.jobVersionId, chosen.versionId);
    assert.equal(own.cvDocumentId, cv.id);
    const afterDetail = await call(participant.getJobById, chosen);
    assert.equal(afterDetail.body.data.hasApplied, true);
    assert.ok(refreshed.body.success);
    const insights = createCompanyInsights(db);
    const reportA = await invoke(insights.reports, a.u.id);
    const reportB = await invoke(insights.reports, b.u.id);
    assert.equal(reportA.body.data.pagination.total, 55);
    assert.equal(reportB.body.data.pagination.total, 0);
    assert.equal(reportA.body.data.jobs.length, 20);
    assert.equal(
      (await invoke(insights.preferences, a.u.id)).body.data.newApplicants,
      true,
    );
    assert.equal(
      (
        await invoke(
          insights.updatePreferences,
          a.u.id,
          {},
          { newApplicants: false, jobApproval: false },
        )
      ).code,
      200,
    );
    assert.equal(
      (await invoke(insights.preferences, a.u.id)).body.data.newApplicants,
      false,
    );
    assert.equal(
      (await invoke(insights.preferences, b.u.id)).body.data.newApplicants,
      true,
    );
    const outbox = createNotificationOutboxService({ db });
    const key = crypto.randomUUID();
    await outbox.enqueueNotification(db, {
      eventKey: key,
      userId: a.u.id,
      type: "NEW_APPLICANT",
      message: "No debe aparecer",
    });
    assert.equal(await db.notification.count({ where: { eventKey: key } }), 0);
    await outbox.enqueueNotification(db, {
      eventKey: key + "reject",
      userId: a.u.id,
      type: "VACANCY_STATUS",
      metadata: { status: "REJECTED" },
      message: "Motivo real",
    });
    assert.equal(
      await db.notification.count({ where: { eventKey: key + "reject" } }),
      1,
    );
  });
}
