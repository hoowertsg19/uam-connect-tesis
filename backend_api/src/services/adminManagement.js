"use strict";
const fs = require("node:fs/promises");
const {
  snapshot,
  changesBetween,
  generateReviewJson,
  reviewAssistantAvailability,
} = require("./adminReviewAssistant");
const { displayUser } = require("./adminWorkspace");
const jobStates = [
  "DRAFT",
  "PENDING_APPROVAL",
  "OPEN",
  "PAUSED",
  "CLOSED",
  "ARCHIVED",
  "REJECTED",
];
const companyStates = ["PENDING", "APPROVED", "REJECTED"];
const fail = (message, statusCode = 400) =>
  Object.assign(new Error(message), { statusCode });
const userSelect = { id: true, email: true, createdAt: true };
const pagination = (total, page, limit) => ({
  total,
  page: Math.min(page, Math.max(1, Math.ceil(total / limit))),
  limit,
  totalPages: Math.max(1, Math.ceil(total / limit)),
});
const age = (date) =>
  date ? Math.max(0, Math.floor((Date.now() - +new Date(date)) / 3600000)) : 0;
const decisionSelect = {
  decision: true,
  reason: true,
  decidedAt: true,
  decidedByUserId: true,
};
function createAdminManagement(
  db,
  {
    generate = generateReviewJson,
    env = process.env,
    readFile = fs.readFile,
  } = {},
) {
  const wrap = (handler) => async (req, res) => {
    try {
      return res.json({ success: true, data: await handler(req) });
    } catch (e) {
      return res.status(e.statusCode || 503).json({
        success: false,
        ...(typeof e.code === "string" &&
        Object.hasOwn(require("./aiErrors").MESSAGES, e.code)
          ? { code: e.code }
          : {}),
        message: e.statusCode
          ? e.message
          : "No pudimos consultar esta sección. Vuelve a intentarlo.",
      });
    }
  };
  async function history(tx, where) {
    const rows = await tx.approvalDecision.findMany({
      where,
      select: decisionSelect,
      orderBy: [{ decidedAt: "desc" }, { id: "desc" }],
    });
    const users = await tx.user.findMany({
      where: { id: { in: [...new Set(rows.map((r) => r.decidedByUserId))] } },
      select: {
        id: true,
        email: true,
        adminProfile: { select: { firstName: true, lastName: true } },
      },
    });
    const names = new Map(users.map((u) => [u.id, displayUser(u)]));
    return rows.map((r) => ({
      decision: r.decision,
      reason: r.reason,
      createdAt: r.decidedAt,
      actor: names.get(r.decidedByUserId) || "Equipo UAM",
    }));
  }
  async function jobDetail(tx, id) {
    const job = await tx.job.findUnique({
      where: { id },
      include: {
        companyProfile: {
          select: {
            id: true,
            companyName: true,
            sector: true,
            location: true,
            approvalStatus: true,
          },
        },
        _count: { select: { applications: true } },
        currentVersion: true,
      },
    });
    if (!job) throw fail("No encontramos esta vacante.", 404);
    const submissions = await tx.jobEvent.findMany({
      where: { jobId: id, eventType: "EV_JOB_02" },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 2,
      select: { id: true, createdAt: true, metadata: true },
    });
    const latest = submissions[0],
      submitted = latest?.metadata?.submittedSnapshot;
    const reviewCopy =
      ["PENDING_APPROVAL", "REJECTED"].includes(job.status) && submitted;
    const current = reviewCopy
      ? submitted
      : job.status === "DRAFT"
        ? job
        : job.currentVersion || job;
    const previous = reviewCopy
      ? submissions[1]?.metadata?.submittedSnapshot || job.currentVersion
      : job.status === "DRAFT"
        ? job.currentVersion || submitted || null
        : job.currentVersion
          ? await tx.jobVersion.findFirst({
              where: {
                jobId: id,
                versionNumber: { lt: job.currentVersion.versionNumber },
              },
              orderBy: { versionNumber: "desc" },
            })
          : null;
    const decisions = await history(tx, { jobId: id });
    const events = await tx.jobEvent.findMany({
      where: { jobId: id },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: {
        eventType: true,
        fromStatus: true,
        toStatus: true,
        createdAt: true,
      },
    });
    const { currentVersion, ...safeJob } = job;
    return {
      ...safeJob,
      ...current,
      id: job.id,
      companyProfileId: job.companyProfileId,
      createdAt: job.createdAt,
      updatedAt: job.updatedAt,
      status: job.status,
      companyProfile: job.companyProfile,
      reviewRequestEventId: latest?.id || null,
      submittedAt: latest?.createdAt || job.createdAt,
      waitingHours:
        job.status === "PENDING_APPROVAL"
          ? age(latest?.createdAt || job.createdAt)
          : 0,
      decisions,
      events,
      changes: changesBetween(previous, current),
      hasPrevious: Boolean(previous),
      assistantAvailability: reviewAssistantAvailability(env),
      analysisSnapshot: snapshot(current),
      previousSnapshot: previous ? snapshot(previous) : null,
    };
  }
  return {
    list: (kind) =>
      wrap((req) =>
        db.$transaction(
          async (tx) => {
            const q = req.query,
              status = typeof q.status === "string" ? q.status : "ALL",
              search =
                typeof q.search === "string"
                  ? q.search.trim().slice(0, 120)
                  : "",
              sort = q.sort || "oldest",
              page = Math.max(1, parseInt(q.page, 10) || 1),
              limit = Math.min(50, Math.max(1, parseInt(q.limit, 10) || 12));
            if (
              ![
                "ALL",
                ...(kind === "jobs" ? jobStates : companyStates),
              ].includes(status) ||
              !["oldest", "newest", "name"].includes(sort)
            )
              throw fail("Revisa los filtros seleccionados.");
            const companies = kind === "companies",
              model = companies ? tx.companyProfile : tx.job;
            const searchWhere = search
              ? {
                  OR: companies
                    ? ["companyName", "sector", "contactName", "nif"].map(
                        (field) => ({
                          [field]: { contains: search, mode: "insensitive" },
                        }),
                      )
                    : [
                        { title: { contains: search, mode: "insensitive" } },
                        {
                          companyProfile: {
                            companyName: {
                              contains: search,
                              mode: "insensitive",
                            },
                          },
                        },
                      ],
                }
              : {};
            const where = {
              ...searchWhere,
              ...(status !== "ALL"
                ? { [companies ? "approvalStatus" : "status"]: status }
                : {}),
            };
            const total = await model.count({ where }),
              paging = pagination(total, page, limit);
            let orderedIds = null;
            if (
              !companies &&
              status === "PENDING_APPROVAL" &&
              sort !== "name"
            ) {
              const pending = await tx.job.findMany({
                where,
                select: {
                  id: true,
                  createdAt: true,
                  events: {
                    where: { eventType: "EV_JOB_02" },
                    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
                    take: 1,
                    select: { createdAt: true },
                  },
                },
              });
              pending.sort((a, b) => {
                const delta =
                  +new Date(a.events[0]?.createdAt || a.createdAt) -
                  +new Date(b.events[0]?.createdAt || b.createdAt);
                return (
                  (sort === "newest" ? -delta : delta) ||
                  a.id.localeCompare(b.id)
                );
              });
              orderedIds = pending
                .slice((paging.page - 1) * limit, paging.page * limit)
                .map((j) => j.id);
            }
            const rows = await model.findMany({
              where: orderedIds ? { id: { in: orderedIds } } : where,
              ...(orderedIds
                ? {}
                : { skip: (paging.page - 1) * limit, take: limit }),
              include: companies
                ? {
                    user: { select: userSelect },
                    _count: { select: { jobs: true } },
                  }
                : {
                    companyProfile: {
                      select: {
                        companyName: true,
                        location: true,
                        sector: true,
                      },
                    },
                    _count: { select: { applications: true } },
                    events: {
                      where: { eventType: "EV_JOB_02" },
                      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
                      take: 1,
                      select: { createdAt: true },
                    },
                  },
              orderBy:
                sort === "name"
                  ? [
                      { [companies ? "companyName" : "title"]: "asc" },
                      { id: "asc" },
                    ]
                  : companies
                    ? [
                        {
                          user: {
                            createdAt: sort === "newest" ? "desc" : "asc",
                          },
                        },
                        { id: "asc" },
                      ]
                    : [
                        { createdAt: sort === "newest" ? "desc" : "asc" },
                        { id: "asc" },
                      ],
            });
            if (orderedIds)
              rows.sort(
                (a, b) => orderedIds.indexOf(a.id) - orderedIds.indexOf(b.id),
              );
            const groups = await model.groupBy({
              by: [companies ? "approvalStatus" : "status"],
              where: searchWhere,
              _count: { _all: true },
            });
            const counts = Object.fromEntries(
              groups.map((g) => [
                g[companies ? "approvalStatus" : "status"],
                g._count._all,
              ]),
            );
            return {
              rows: rows.map((r) => {
                const { events, ...rest } = r;
                const date = companies
                  ? r.user.createdAt
                  : events[0]?.createdAt || r.createdAt;
                return {
                  ...rest,
                  submittedAt: date,
                  waitingHours: (
                    companies
                      ? r.approvalStatus === "PENDING"
                      : r.status === "PENDING_APPROVAL"
                  )
                    ? age(date)
                    : 0,
                };
              }),
              pagination: paging,
              counts,
            };
          },
          { isolationLevel: "RepeatableRead" },
        ),
      ),
    company: wrap((req) =>
      db.$transaction(
        async (tx) => {
          const row = await tx.companyProfile.findFirst({
            where: { OR: [{ id: req.params.id }, { userId: req.params.id }] },
            include: {
              user: { select: userSelect },
              _count: { select: { jobs: true, followers: true } },
            },
          });
          if (!row) throw fail("No encontramos esta empresa.", 404);
          const jobs = await tx.job.findMany({
            where: { companyProfileId: row.id },
            select: { id: true, title: true, status: true, publishedAt: true },
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          });
          return {
            ...row,
            decisions: await history(tx, {
              companyProfileId: row.id,
              jobId: null,
              alumniUserId: null,
            }),
            jobs,
          };
        },
        { isolationLevel: "RepeatableRead" },
      ),
    ),
    job: wrap((req) =>
      db.$transaction((tx) => jobDetail(tx, req.params.id), {
        isolationLevel: "RepeatableRead",
      }),
    ),
    participant: wrap(async (req) => {
      const user = await db.user.findFirst({
        where: { id: req.params.id, role: { in: ["STUDENT", "ALUMNI"] } },
        select: {
          id: true,
          email: true,
          role: true,
          approvalStatus: true,
          deactivatedAt: true,
          emailVerifiedAt: true,
          studentProfile: {
            select: { firstName: true, lastName: true, cif: true, major: true },
          },
        },
      });
      if (!user) throw fail("No encontramos esta cuenta de participante.", 404);
      return user;
    }),
    assistant: wrap(async (req) => {
      const mode = req.body?.mode;
      if (!["analyze", "observations", "compare"].includes(mode))
        throw fail("Elige una herramienta de revisión.");
      const detail = await db.$transaction(
        (tx) => jobDetail(tx, req.params.id),
        { isolationLevel: "RepeatableRead" },
      );
      if (req.body.reviewRequestEventId !== detail.reviewRequestEventId)
        throw fail(
          "El envío cambió. Recarga el expediente antes de consultar la IA.",
          409,
        );
      if (mode === "compare" && !detail.hasPrevious)
        throw fail(
          "Esta oferta todavía no tiene una copia anterior para comparar.",
          409,
        );
      const result = await generate(
        {
          mode,
          current: detail.analysisSnapshot,
          previous: detail.previousSnapshot,
          observations: detail.decisions
            .filter((d) => d.decision === "REJECTED")
            .map((d) => d.reason),
        },
        { env },
      );
      const latest = await db.jobEvent.findFirst({
        where: { jobId: detail.id, eventType: "EV_JOB_02" },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: { id: true },
      });
      const currentJob = await db.job.findUnique({
        where: { id: detail.id },
        select: { updatedAt: true },
      });
      if (
        (latest?.id || null) !== detail.reviewRequestEventId ||
        !currentJob ||
        +currentJob.updatedAt !== +new Date(detail.updatedAt)
      )
        throw fail(
          "La oferta cambió durante el análisis. Recarga el expediente.",
          409,
        );
      return {
        ...result,
        mode,
        changes: mode === "compare" ? detail.changes : [],
        reviewRequestEventId: detail.reviewRequestEventId,
        generatedAt: new Date(),
        notice:
          "Sugerencias de IA para revisión humana. No se ha enviado ninguna observación ni aplicado una decisión.",
      };
    }),
    operations: wrap(async () => {
      const groups = await db.notification.groupBy({
        by: ["deliveryStatus"],
        where: { channel: "EMAIL" },
        _count: { _all: true },
      });
      const last = await db.notification.findFirst({
        where: {
          channel: "EMAIL",
          deliveryStatus: "SENT",
          sentAt: { not: null },
        },
        orderBy: { sentAt: "desc" },
        select: { sentAt: true },
      });
      let worker = { state: "unknown", checkedAt: null, components: null };
      try {
        const row = JSON.parse(
          await readFile(
            env.WORKER_HEARTBEAT_PATH ||
              "/data/journal/notification-worker.json",
            "utf8",
          ),
        );
        const elapsed = Date.now() - Date.parse(row.checkedAt);
        if (row.schemaVersion === 1 && Number.isFinite(elapsed))
          worker = {
            state:
              elapsed < -5000 || elapsed > 90000
                ? "stale"
                : row.healthy &&
                    ["outbox", "alerts", "cleanup"].every(
                      (k) => row.components?.[k] === "OK",
                    )
                  ? "healthy"
                  : "failed",
            checkedAt: row.checkedAt,
            components: Object.fromEntries(
              ["outbox", "alerts", "cleanup"].map((k) => [
                k,
                row.components?.[k] === "OK"
                  ? "healthy"
                  : row.components?.[k] === "FAILED"
                    ? "failed"
                    : "unknown",
              ]),
            ),
          };
      } catch {
        /* La ausencia de señal no significa que el proceso esté sano. */
      }
      const mail = require("../utils/mailer").getMailer();
      return {
        checkedAt: new Date(),
        mail: {
          configured: mail.ready,
          mode: mail.mode,
          lastSentAt: last?.sentAt || null,
          counts: Object.fromEntries(
            groups.map((g) => [g.deliveryStatus, g._count._all]),
          ),
        },
        worker,
        ai: {
          enabled: reviewAssistantAvailability(env).available,
          provider: ["ollama", "gemini"].includes(env.AI_PROVIDER || "ollama")
            ? env.AI_PROVIDER || "ollama"
            : "unknown",
        },
      };
    }),
    queue: wrap(async () => {
      const rows = await db.$transaction(
        async (tx) => {
          const [companies, jobs, alumni] = await Promise.all([
            tx.companyProfile.findMany({
              where: { approvalStatus: "PENDING" },
              select: {
                id: true,
                companyName: true,
                user: { select: { createdAt: true } },
              },
              orderBy: { user: { createdAt: "asc" } },
              take: 8,
            }),
            tx.job.findMany({
              where: { status: "PENDING_APPROVAL" },
              select: {
                id: true,
                title: true,
                createdAt: true,
                events: {
                  where: { eventType: "EV_JOB_02" },
                  select: { createdAt: true },
                  orderBy: [{ createdAt: "desc" }, { id: "desc" }],
                  take: 1,
                },
              },
              orderBy: { createdAt: "asc" },
            }),
            tx.user.findMany({
              where: { role: "ALUMNI", approvalStatus: "PENDING" },
              select: {
                id: true,
                createdAt: true,
                studentProfile: { select: { firstName: true, lastName: true } },
              },
              orderBy: { createdAt: "asc" },
              take: 8,
            }),
          ]);
          return [
            ...companies.map((c) => ({
              title: c.companyName,
              kind: "Empresa",
              since: c.user.createdAt,
              href: `/dashboard/empresas/${encodeURIComponent(c.id)}`,
            })),
            ...jobs.map((j) => ({
              title: j.title,
              kind: "Vacante",
              since: j.events[0]?.createdAt || j.createdAt,
              href: `/dashboard/vacantes/${encodeURIComponent(j.id)}`,
            })),
            ...alumni.map((u) => ({
              title:
                [u.studentProfile?.firstName, u.studentProfile?.lastName]
                  .filter(Boolean)
                  .join(" ") || "Cuenta de egresado",
              kind: "Egresado",
              since: u.createdAt,
              href: `/dashboard/usuarios/${encodeURIComponent(u.id)}`,
            })),
          ];
        },
        { isolationLevel: "RepeatableRead" },
      );
      return rows
        .sort((a, b) => +new Date(a.since) - +new Date(b.since))
        .slice(0, 8)
        .map((r) => ({ ...r, waitingHours: age(r.since) }));
    }),
  };
}
module.exports = { createAdminManagement };
