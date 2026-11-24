"use strict";
const { overlayCurrentVersion } = require("./publishedJob");
const { calculateJobCompatibility } = require("./aiService");
const { extractValidLanguageCodes } = require("../constants/studentLanguages");
const { readCompanyProfileId } = require("../utils/queryFilters");
const { sectorKey, sectorFacet, isKnownSector, reservedSector } = require("../constants/companySectors");
const { publicJobWhere, isPublicJob } = require('./companyOperationPolicy');
const invalid = () =>
  Object.assign(new Error("Parámetros de catálogo inválidos."), {
    statusCode: 400,
  });
function parseCatalogQuery(raw = {}) {
  const q = {};
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v !== "string") throw invalid();
    q[k] = v.trim();
  }
  const pick = (key, values, fallback) => {
    const v = q[key] || fallback;
    if (!values.includes(v)) throw invalid();
    return v;
  };
  const integer = (key, fallback, max) => {
    if (q[key] === undefined) return fallback;
    if (!/^\d+$/.test(q[key])) throw invalid();
    const v = Number(q[key]);
    if (!Number.isSafeInteger(v) || v < 1 || v > max) throw invalid();
    return v;
  };
  const view = pick("view", ["explore", "recommended", "saved"], "explore");
  const result = {
    view,
    companyProfileId: readCompanyProfileId(q.companyProfileId),
    page: integer("page", 1, 1000000),
    limit: integer("limit", 20, 50),
    sort: pick(
      "sort",
      [
        "recent",
        "closing",
        ...(view === "recommended" ? ["relevance"] : []),
        ...(view === "saved" ? ["saved"] : []),
      ],
      view === "recommended"
        ? "relevance"
        : view === "saved"
          ? "saved"
          : "recent",
    ),
  };
  for (const k of ["search", "location", "career", "sector"]) {
    if ((q[k] || "").length > 200) throw invalid();
    result[k] = q[k] || "";
  }
  if (reservedSector(result.sector) || /[\p{Cc}\p{Cf}]/u.test(result.sector)) throw invalid();
  result.modality = pick("modality", ["", "ON_SITE", "REMOTE", "HYBRID"], "");
  result.opportunityType = pick(
    "opportunityType",
    ["", "VACANCY", "INTERNSHIP"],
    "",
  );
  result.publishedWithinDays = Number(
    pick("publishedWithinDays", ["0", "1", "7", "30"], "0"),
  );
  result.acceptingOnly =
    pick(
      "acceptingOnly",
      ["true", "false"],
      view === "saved" ? "false" : "true",
    ) === "true";
  return result;
}
const fold = (v) =>
  String(v || "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
function publicJob(
  raw,
  { saved = false, hasApplied = false, now = new Date() } = {},
) {
  const j = overlayCurrentVersion(raw);
  const c = raw.applicationCounts || {};
  const slots = j.slotsAvailable || 1,
    limit = j.applicationLimit || 25;
  const accepted = c.ACCEPTED || 0,
    total = Object.entries(c).reduce(
      (n, [status, count]) => n + (status === "WITHDRAWN" ? 0 : count),
      0,
    );
  const available = Math.max(0, slots - accepted),
    remaining = Math.max(0, limit - total);
  const reason = !available
    ? "FILLED"
    : !remaining
      ? "APPLICATION_LIMIT_REACHED"
      : j.applicationDeadline && new Date(j.applicationDeadline) <= now
        ? "DEADLINE_EXPIRED"
        : "ACCEPTING";
  const dto = {};
  for (const key of [
    "id",
    "title",
    "description",
    "requirements",
    "sector",
    "opportunityType",
    "modality",
    "targetCareers",
    "location",
    "offersSalary",
    "salaryMin",
    "salaryMax",
    "salaryRange",
    "schedule",
    "benefitsConditions",
    "applicationDeadline",
    "status",
    "publishedAt",
    "createdAt",
    "jobVersionId",
    "versionNumber",
    "slotsAvailable",
    "applicationLimit",
  ])
    dto[key] = j[key] ?? null;
  dto.companyProfile = {
    id: j.companyProfile?.id,
    companyName: j.companyProfile?.companyName || "Empresa",
    sector: j.companyProfile?.sector || "",
    location: j.companyProfile?.location || "",
    user: {
      profilePictureUrl: j.companyProfile?.user?.profilePictureUrl || null,
    },
  };
  return {
    ...dto,
    saved,
    hasApplied,
    capacity: {
      slotsAvailable: slots,
      applicationLimit: limit,
      acceptedApplications: accepted,
      availableSlots: available,
      remainingApplicationSlots: remaining,
      capacityStatus: reason,
      isAcceptingApplications: isPublicJob(j) && reason === "ACCEPTING",
    },
  };
}
async function buildCatalog({
  jobs,
  query: q,
  profile = {},
  saved = new Map(),
  appliedIds = new Set(),
  now = new Date(),
  score = calculateJobCompatibility,
}) {
  const sectors = new Map(),
    careers = new Set();
  const requestedSector = sectorKey(q.sector);
  const exactSector = isKnownSector(q.sector);
  const items = [];
  for (const raw of jobs) {
    const isSaved = saved.has(raw.id);
    if (q.view === "saved" && !isSaved) continue;
    const published = !!raw.currentVersion || raw.status === "OPEN";
    if (!published) {
      if (q.view === "saved")
        items.push({
          id: raw.id,
          title: "Oportunidad no disponible",
          saved: true,
          unavailable: true,
          hasApplied: appliedIds.has(raw.id),
          capacity: { isAcceptingApplications: false },
          _savedAt: saved.get(raw.id),
        });
      continue;
    }
    if (q.view !== "saved" && !isPublicJob(raw)) continue;
    const j = publicJob(raw, {
      saved: isSaved,
      hasApplied: appliedIds.has(raw.id),
      now,
    });
    if (q.view === "saved" && (raw.reactivationReviewRequired || raw.companyProfile?.operationStatus === 'SUSPENDED')) j.unavailable = true;
    const facet = sectorFacet(j.sector || j.companyProfile.sector);
    if (facet && !sectors.has(facet.key)) sectors.set(facet.key, facet.label);
    for (const c of j.targetCareers || []) careers.add(c);
    if (q.acceptingOnly && !j.capacity.isAcceptingApplications) continue;
    if (
      (q.modality && j.modality !== q.modality) ||
      (q.opportunityType && j.opportunityType !== q.opportunityType)
    )
      continue;
    if (
      q.career &&
      !(j.targetCareers || []).some((c) => fold(c) === fold(q.career))
    )
      continue;
    if (
      requestedSector && (!facet || (exactSector
        ? facet.key !== requestedSector
        : !facet.key.includes(requestedSector)))
    )
      continue;
    if (q.location && !fold(j.location).includes(fold(q.location))) continue;
    if (
      q.search &&
      !fold(
        [
          j.title,
          j.description,
          j.requirements,
          j.companyProfile.companyName,
        ].join(" "),
      ).includes(fold(q.search))
    )
      continue;
    if (
      q.publishedWithinDays &&
      new Date(j.publishedAt || j.createdAt) <
        new Date(+now - q.publishedWithinDays * 86400000)
    )
      continue;
    let compatibility = {
      score: 0,
      reasons: [],
      matchedSkills: [],
      missingSkills: [],
    };
    const hasProfile = !!profile.major || (profile.skills || []).length > 0;
    if (q.view === "recommended" && hasProfile)
      compatibility = await score({
        jobTitle: j.title,
        jobLocation: j.location,
        jobRequirementsText: j.requirements,
        jobText: [j.title, j.description, j.requirements].join("\n"),
        studentSkills: profile.skills || [],
        studentMajor: profile.major || "",
        jobTargetCareers: j.targetCareers || [],
        jobModality: j.modality,
        preferredModalities: profile.preferredModalities || [],
        preferredTracks: profile.preferredTracks || [],
        preferredCity: profile.preferredCity || "",
        studentLanguages: extractValidLanguageCodes(profile.languages),
        allowAi: false,
      });
    items.push({
      ...j,
      matchReasons: (compatibility.reasons || []).filter(
        (reason) => fold(reason) !== fold("Oferta disponible para explorar"),
      ),
      matchedSkills: compatibility.matchedSkills,
      missingSkills: compatibility.missingSkills,
      _score: compatibility.score,
      _savedAt: saved.get(j.id),
    });
  }
  // Un tombstone sólo aparece en Guardadas sin filtros que exijan campos que ya no están disponibles.
  const filtered = items.filter(
    (j) =>
      !j.unavailable ||
      (!q.acceptingOnly &&
        !q.search &&
        !q.location &&
        !q.career &&
        !q.sector &&
        !q.modality &&
        !q.opportunityType &&
        !q.companyProfileId &&
        !q.publishedWithinDays),
  );
  const date = (j) => +new Date(j.publishedAt || j.createdAt || 0);
  filtered.sort((a, b) => {
    let difference = 0;
    if (q.sort === "relevance") difference = (b._score || 0) - (a._score || 0);
    else if (q.sort === "closing")
      difference =
        (a.applicationDeadline ? +new Date(a.applicationDeadline) : Infinity) -
        (b.applicationDeadline ? +new Date(b.applicationDeadline) : Infinity);
    else if (q.sort === "saved")
      difference = +new Date(b._savedAt) - +new Date(a._savedAt);
    else difference = date(b) - date(a);
    return (
      (Number.isNaN(difference) ? 0 : difference) || a.id.localeCompare(b.id)
    );
  });
  return {
    jobs: filtered
      .slice((q.page - 1) * q.limit, q.page * q.limit)
      .map(({ _score, _savedAt, ...j }) => j),
    pagination: {
      total: filtered.length,
      page: q.page,
      limit: q.limit,
      totalPages: Math.ceil(filtered.length / q.limit),
    },
    filters: { sectors: [...sectors.values()].sort((a, b) => a.localeCompare(b, "es")), careers: [...careers].sort() },
    profile: {
      major: profile.major || "",
      hasRecommendationData:
        !!profile.major || (profile.skills || []).length > 0,
    },
  };
}
function createCatalogHandler(db) {
  return async (req, res) => {
    try {
      const query = parseCatalogQuery(req.query);
      const userId = req.user.userId || req.user.id;
      const jobWhere = {
        ...(query.view === "saved"
          ? { savedBy: { some: { userId } } }
          : publicJobWhere),
        ...(query.companyProfileId ? { companyProfileId: query.companyProfileId } : {}),
      };
      const [jobs, counts, bookmarks, applications, user] = await Promise.all([
        db.job.findMany({
          where: jobWhere,
          include: {
            currentVersion: true,
            companyProfile: {
              select: {
                id: true,
                companyName: true,
                operationStatus: true,
                sector: true,
                location: true,
                user: { select: { profilePictureUrl: true } },
              },
            },
          },
        }),
        db.application.groupBy({
          by: ["jobId", "status"],
          where: { job: jobWhere },
          _count: { _all: true },
        }),
        db.savedJob.findMany({
          where: { userId },
          select: { jobId: true, createdAt: true },
        }),
        db.application.findMany({ where: { userId }, select: { jobId: true } }),
        db.user.findUnique({
          where: { id: userId },
          select: {
            studentProfile: {
              select: {
                major: true,
                skills: true,
                preferredModalities: true,
                preferredTracks: true,
                preferredCity: true,
                languages: true,
              },
            },
          },
        }),
      ]);
      const totals = new Map();
      for (const row of counts) {
        if (!totals.has(row.jobId)) totals.set(row.jobId, {});
        totals.get(row.jobId)[row.status] = row._count._all;
      }
      const data = await buildCatalog({
        jobs: jobs.map((j) => ({ ...j, applicationCounts: totals.get(j.id) })),
        query,
        profile: user?.studentProfile || {},
        saved: new Map(bookmarks.map((s) => [s.jobId, s.createdAt])),
        appliedIds: new Set(applications.map((a) => a.jobId)),
      });
      return res.json({
        success: true,
        data,
        message: "Catálogo de oportunidades.",
      });
    } catch (e) {
      return res.status(e.statusCode || 500).json({
        success: false,
        data: null,
        message: e.statusCode ? e.message : "No se pudo consultar el catálogo.",
      });
    }
  };
}
module.exports = {
  parseCatalogQuery,
  buildCatalog,
  publicJob,
  createCatalogHandler,
};
