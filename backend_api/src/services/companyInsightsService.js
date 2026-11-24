"use strict";
const problem = (code, message) =>
  Object.assign(new Error(message), { statusCode: code });
function createCompanyInsights(db) {
  const company = async (req) => {
    const row = await db.companyProfile.findUnique({
      where: { userId: req.user.userId || req.user.id },
    });
    if (!row) throw problem(404, "Perfil de empresa no encontrado.");
    return row;
  };
  const wrap = (fn) => async (req, res) => {
    try {
      return res.json({
        success: true,
        data: await fn(req),
        message: "Consulta completada.",
      });
    } catch (e) {
      return res
        .status(e.statusCode || 500)
        .json({
          success: false,
          data: null,
          message: e.statusCode
            ? e.message
            : "No se pudo completar la consulta.",
        });
    }
  };
  const preferences = (c) => ({
    newApplicants: c.notifyNewApplicants,
    jobApproval: c.notifyJobApproval,
  });
  return {
    preferences: wrap(async (req) => preferences(await company(req))),
    updatePreferences: wrap(async (req) => {
      const body = req.body || {};
      if (
        !Object.keys(body).length ||
        Object.keys(body).some(
          (k) =>
            !["newApplicants", "jobApproval"].includes(k) ||
            typeof body[k] !== "boolean",
        )
      )
        throw problem(400, "Envía únicamente preferencias booleanas válidas.");
      const c = await company(req);
      const data = {};
      if ("newApplicants" in body)
        data.notifyNewApplicants = body.newApplicants;
      if ("jobApproval" in body) data.notifyJobApproval = body.jobApproval;
      return preferences(
        await db.companyProfile.update({ where: { id: c.id }, data }),
      );
    }),
    reports: wrap(async (req) => {
      const c = await company(req);
      const raw = req.query?.page ?? "1";
      if (
        typeof raw !== "string" ||
        !/^\d+$/.test(raw) ||
        Number(raw) < 1 ||
        Number(raw) > 1000000
      )
        throw problem(400, "Página inválida.");
      const page = Number(raw),
        limit = 20;
      const where = { companyProfileId: c.id };
      const appWhere = { job: where };
      return db.$transaction(
        async (tx) => {
          const [total, jobCounts, appCounts, jobs] = await Promise.all([
            tx.job.count({ where }),
            tx.job.groupBy({ by: ["status"], where, _count: { _all: true } }),
            tx.application.groupBy({
              by: ["status"],
              where: appWhere,
              _count: { _all: true },
            }),
            tx.job.findMany({
              where,
              select: {
                id: true,
                title: true,
                status: true,
                createdAt: true,
                currentVersion: { select: { title: true } },
              },
              orderBy: [{ createdAt: "desc" }, { id: "asc" }],
              skip: (page - 1) * limit,
              take: limit,
            }),
          ]);
          const rows = jobs.length
            ? await tx.application.groupBy({
                by: ["jobId", "status"],
                where: { ...appWhere, jobId: { in: jobs.map((j) => j.id) } },
                _count: { _all: true },
              })
            : [];
          const counts = (rows) =>
            Object.fromEntries(rows.map((r) => [r.status, r._count._all]));
          return {
            generatedAt: new Date().toISOString(),
            summary: {
              jobsByStatus: counts(jobCounts),
              applicationsByStatus: counts(appCounts),
            },
            jobs: jobs.map(({ currentVersion, ...j }) => ({
              ...j,
              title: currentVersion?.title || j.title,
              applicationsByStatus: counts(
                rows.filter((r) => r.jobId === j.id),
              ),
            })),
            pagination: {
              total,
              page,
              limit,
              totalPages: Math.ceil(total / limit),
            },
          };
        },
        { isolationLevel: "RepeatableRead" },
      );
    }),
  };
}
module.exports = { createCompanyInsights };
