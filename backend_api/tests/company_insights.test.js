const test = require("node:test");
const assert = require("node:assert/strict");
const {
  createCompanyInsights,
} = require("../src/services/companyInsightsService");
const {
  createNotificationOutboxService,
} = require("../src/services/notificationOutboxService");
function res() {
  return {
    code: 200,
    status(n) {
      this.code = n;
      return this;
    },
    json(v) {
      this.body = v;
      return this;
    },
  };
}
test("reportes propios y preferencias estrictas", async () => {
  const calls = [];
  const db = {
    companyProfile: {
      findUnique: async ({ where }) => {
        assert.equal(where.userId, "own");
        return {
          id: "company",
          notifyNewApplicants: false,
          notifyJobApproval: true,
        };
      },
      update: async (q) => {
        calls.push(q);
        return {
          notifyNewApplicants: q.data.notifyNewApplicants,
          notifyJobApproval: true,
        };
      },
    },
    job: {
      count: async (q) => {
        assert.equal(q.where.companyProfileId, "company");
        return 1;
      },
      groupBy: async () => [{ status: "OPEN", _count: { _all: 1 } }],
      findMany: async (q) => {
        assert.equal(q.where.companyProfileId, "company");
        return [{ id: "j", title: "Oferta", status: "OPEN" }];
      },
    },
    application: {
      groupBy: async (q) => {
        assert.equal(q.where.job.companyProfileId, "company");
        return q.by.includes("jobId")
          ? [{ jobId: "j", status: "PENDING", _count: { _all: 2 } }]
          : [{ status: "PENDING", _count: { _all: 2 } }];
      },
    },
  };
  db.$transaction = async (fn) => fn(db);
  const api = createCompanyInsights(db);
  let out = res();
  await api.reports({ user: { userId: "own" }, query: {} }, out);
  assert.equal(out.body.data.summary.applicationsByStatus.PENDING, 2);
  assert.equal(out.body.data.jobs[0].applicationsByStatus.PENDING, 2);
  out = res();
  await api.updatePreferences(
    { user: { userId: "own" }, body: { newApplicants: false } },
    out,
  );
  assert.equal(out.body.data.newApplicants, false);
  out = res();
  await api.updatePreferences(
    { user: { userId: "own" }, body: { newApplicants: "false" } },
    out,
  );
  assert.equal(out.code, 400);
  assert.equal(calls.length, 1);
});
test("preferencias sólo suprimen avisos opcionales IN_APP y preservan correo/seguridad/rechazo", async () => {
  const records = [];
  const tx = {
    companyProfile: {
      findUnique: async () => ({
        notifyNewApplicants: false,
        notifyJobApproval: false,
      }),
    },
    notification: {
      upsert: async ({ create }) => {
        records.push(create);
        return create;
      },
    },
  };
  const api = createNotificationOutboxService({ db: tx });
  for (const [type, metadata] of [
    ["NEW_APPLICANT", {}],
    ["VACANCY_STATUS", { status: "OPEN" }],
    ["SECURITY", {}],
    ["VACANCY_STATUS", { status: "REJECTED" }],
  ])
    await api.enqueueNotification(tx, {
      eventKey: type + JSON.stringify(metadata),
      userId: "own",
      type,
      metadata,
      message: "Original",
      sendEmail: true,
    });
  assert.equal(records.filter((r) => r.channel === "EMAIL").length, 4);
  assert.deepEqual(
    records.filter((r) => r.channel === "IN_APP").map((r) => r.type),
    ["SECURITY", "VACANCY_STATUS"],
  );
});
