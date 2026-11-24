"use strict";
const EVENT_SOURCES = {
  APPLICATION: ["EV_APP_01", "EV_APP_02", "EV_APP_03", "EV_APP_04"],
  JOB: [
    "EV_JOB_01",
    "EV_JOB_02",
    "EV_JOB_03",
    "EV_JOB_04",
    "EV_JOB_05",
    "EV_JOB_06",
    "EV_JOB_07",
    "EV_JOB_08",
  ],
  IDENTITY: ["EV_ID_01", "EV_ID_02"],
  COMPANY: ["EV_CO_01"],
};
const STATE_NAMES = {
  PENDING: "Pendiente",
  PENDING_APPROVAL: "Pendiente de revisión",
  APPROVED: "Aprobada",
  REJECTED: "Rechazada",
  OPEN: "Activa",
  CLOSED: "Cerrada",
  ARCHIVED: "Archivada",
  DRAFT: "Borrador",
  PAUSED: "Pausada",
  REVIEWING: "En revisión",
  ACCEPTED: "Seleccionada",
  WITHDRAWN: "Retirada",
};
const parseDetails = (value) => {
  try {
    const parsed = JSON.parse(value || "{}");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed
      : {};
  } catch {
    return {};
  }
};
const displayUser = (user) =>
  user?.companyProfile?.companyName ||
  [
    user?.adminProfile?.firstName || user?.studentProfile?.firstName,
    user?.adminProfile?.lastName || user?.studentProfile?.lastName,
  ]
    .filter(Boolean)
    .join(" ") ||
  user?.email ||
  "Equipo UAM";
const userSelect = {
  id: true,
  email: true,
  adminProfile: { select: { firstName: true, lastName: true } },
  studentProfile: { select: { firstName: true, lastName: true } },
  companyProfile: { select: { companyName: true } },
};
function dateBound(value, end = false) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return null;
  const date = new Date(value + "T00:00:00-06:00");
  if (
    Number.isNaN(+date) ||
    new Date(+date - 6 * 3600000).toISOString().slice(0, 10) !== value
  )
    return null;
  return end ? new Date(+date + 86400000 - 1) : date;
}
function createAdminActivity(db) {
  return async (req, res) => {
    const query = req.query || {},
      page = Math.max(1, Number.parseInt(query.page, 10) || 1),
      limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || 20));
    const source = query.source || "ALL",
      type = query.type || "ALL";
    if (
      (source !== "ALL" && !EVENT_SOURCES[source]) ||
      (type !== "ALL" && !Object.values(EVENT_SOURCES).flat().includes(type))
    )
      return res
        .status(400)
        .json({
          success: false,
          message: "Elige un filtro de actividad válido.",
        });
    const from = query.from ? dateBound(query.from) : null,
      to = query.to ? dateBound(query.to, true) : null;
    if ((query.from && !from) || (query.to && !to) || (from && to && from > to))
      return res
        .status(400)
        .json({
          success: false,
          message: "Revisa el período de la actividad.",
        });
    const search =
      typeof query.search === "string" ? query.search.trim().slice(0, 120) : "";
    const where = {
      ...(source !== "ALL" ? { eventType: { in: EVENT_SOURCES[source] } } : {}),
      ...(type !== "ALL" ? { AND: [{ eventType: type }] } : {}),
      ...(from || to
        ? {
            createdAt: {
              ...(from ? { gte: from } : {}),
              ...(to ? { lte: to } : {}),
            },
          }
        : {}),
    };
    try {
      const data = await db.$transaction(
        async (tx) => {
          if (search) {
            const text = { contains: search, mode: "insensitive" };
            const [matchedJobs, matchedCompanies, matchedUsers] =
              await Promise.all([
                tx.job.findMany({
                  where: { title: text },
                  select: { id: true },
                }),
                tx.companyProfile.findMany({
                  where: { companyName: text },
                  select: { id: true, userId: true },
                }),
                tx.user.findMany({
                  where: {
                    OR: [
                      { email: text },
                      { studentProfile: { firstName: text } },
                      { studentProfile: { lastName: text } },
                      { adminProfile: { firstName: text } },
                      { adminProfile: { lastName: text } },
                    ],
                  },
                  select: { id: true },
                }),
              ]);
            where.OR = [
              { user: { email: text } },
              { details: text },
              ...[
                ...matchedJobs.map((v) => v.id),
                ...matchedCompanies.map((v) => v.id),
              ].map((id) => ({ details: { contains: id } })),
              ...[
                ...matchedUsers.map((v) => v.id),
                ...matchedCompanies.map((v) => v.userId),
              ].flatMap((id) => [{ userId: id }, { subjectUserId: id }]),
            ];
          }
          const total = await tx.activityLog.count({ where }),
            totalPages = Math.max(1, Math.ceil(total / limit)),
            currentPage = Math.min(page, totalPages);
          const rows = await tx.activityLog.findMany({
            where,
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            skip: (currentPage - 1) * limit,
            take: limit,
            include: { user: { select: userSelect } },
          });
          const details = rows.map((row) => parseDetails(row.details)),
            jobIds = [
              ...new Set(
                details
                  .map((d) => d.jobId)
                  .filter((v) => typeof v === "string"),
              ),
            ],
            companyIds = [
              ...new Set(
                details
                  .map((d) => d.companyProfileId)
                  .filter((v) => typeof v === "string"),
              ),
            ],
            userIds = [
              ...new Set(
                rows
                  .map(
                    (r, i) =>
                      r.subjectUserId ||
                      details[i].subjectUserId ||
                      details[i].alumniUserId,
                  )
                  .filter((v) => typeof v === "string"),
              ),
            ];
          const [jobs, companies, users] = await Promise.all([
            jobIds.length
              ? tx.job.findMany({
                  where: { id: { in: jobIds } },
                  select: { id: true, title: true },
                })
              : [],
            companyIds.length
              ? tx.companyProfile.findMany({
                  where: { id: { in: companyIds } },
                  select: { id: true, companyName: true },
                })
              : [],
            userIds.length
              ? tx.user.findMany({
                  where: { id: { in: userIds } },
                  select: userSelect,
                })
              : [],
          ]);
          const jobMap = new Map(jobs.map((j) => [j.id, j.title])),
            companyMap = new Map(companies.map((c) => [c.id, c.companyName])),
            userMap = new Map(users.map((u) => [u.id, displayUser(u)]));
          const events = rows.map((row, i) => {
            const d = details[i],
              eventType = row.eventType || "ACTIVITY",
              source =
                Object.keys(EVENT_SOURCES).find((key) =>
                  EVENT_SOURCES[key].includes(eventType),
                ) || "SYSTEM";
            const subject =
              jobMap.get(d.jobId) ||
              companyMap.get(d.companyProfileId) ||
              userMap.get(
                row.subjectUserId || d.subjectUserId || d.alumniUserId,
              ) ||
              {
                APPLICATION: "Postulación",
                JOB: "Vacante",
                IDENTITY: "Cuenta de participante",
                COMPANY: "Empresa",
                SYSTEM: "Gestión institucional",
              }[source];
            let summary =
              d.fromStatus && d.toStatus
                ? `De «${STATE_NAMES[d.fromStatus] || "Estado anterior"}» a «${STATE_NAMES[d.toStatus] || "Estado actualizado"}».`
                : d.decision
                  ? `Solicitud ${d.decision === "APPROVED" ? "aprobada" : "rechazada"}.`
                  : row.verificationResult === "VERIFIED"
                    ? "Identidad verificada con el padrón institucional."
                    : "Acción registrada en la plataforma.";
            if (typeof d.reason === "string" && d.reason.trim())
              summary += ` Motivo: ${d.reason.trim().slice(0, 500)}`;
            const subjectId =
              row.subjectUserId || d.subjectUserId || d.alumniUserId;
            const href = jobMap.has(d.jobId)
              ? `/dashboard/vacantes/${encodeURIComponent(d.jobId)}`
              : companyMap.has(d.companyProfileId)
                ? `/dashboard/empresas/${encodeURIComponent(d.companyProfileId)}`
                : userMap.has(subjectId)
                  ? `/dashboard/usuarios/${encodeURIComponent(subjectId)}`
                  : null;
            return {
              id: row.id,
              eventType,
              source,
              actor: displayUser(row.user),
              subject,
              summary,
              createdAt: row.createdAt,
              href,
            };
          });
          return {
            events,
            pagination: { total, page: currentPage, limit, totalPages },
          };
        },
        { isolationLevel: "RepeatableRead" },
      );
      return res.json({ success: true, data });
    } catch {
      return res
        .status(503)
        .json({
          success: false,
          message: "No pudimos consultar la actividad. Vuelve a intentarlo.",
        });
    }
  };
}
module.exports = { createAdminActivity, displayUser };
