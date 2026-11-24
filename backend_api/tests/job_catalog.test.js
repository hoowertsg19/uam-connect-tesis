const test = require("node:test");
const assert = require("node:assert/strict");
const {
  parseCatalogQuery,
  buildCatalog,
} = require("../src/services/jobCatalogService");
const now = new Date("2026-10-25T12:00:00Z");
function job(i, extra = {}) {
  return {
    id: String(i).padStart(3, "0"),
    title: "Borrador secreto",
    status: "OPEN",
    createdAt: now,
    publishedAt: now,
    companyProfile: {
      companyName: "Empresa López",
      sector: "Tecnología",
      user: { profilePictureUrl: null },
    },
    currentVersion: {
      id: "v" + i,
      versionNumber: 1,
      title: "Desarrollo " + i,
      description: "Flutter",
      requirements: "Dart",
      modality: "REMOTE",
      opportunityType: "INTERNSHIP",
      location: "Managua",
      targetCareers: ["Sistemas"],
      slotsAvailable: 2,
      applicationLimit: 30,
    },
    ...extra,
  };
}
test("valida query estrictamente y defaults por vista", () => {
  for (const q of [
    { page: "0" },
    { page: "1x" },
    { limit: "51" },
    { view: "admin" },
    { modality: "foo" },
    { acceptingOnly: "yes" },
    { publishedWithinDays: "2" },
    { search: ["x"] },
    { search: "x".repeat(201) },
  ])
    assert.throws(
      () => parseCatalogQuery(q),
      (e) => e.statusCode === 400,
    );
  assert.equal(parseCatalogQuery({ view: "saved" }).sort, "saved");
  assert.equal(parseCatalogQuery({}).limit, 20);
});
test("filtra versión publicada y empresa antes de paginar más de 50 ofertas, con orden estable", async () => {
  const jobs = Array.from({ length: 61 }, (_, i) => job(i));
  const q = parseCatalogQuery({ search: "López", limit: "20" });
  const pages = [];
  for (let page = 1; page <= 4; page++) {
    const r = await buildCatalog({ jobs, query: { ...q, page }, now });
    assert.equal(r.pagination.total, 61);
    pages.push(...r.jobs);
  }
  assert.equal(new Set(pages.map((x) => x.id)).size, 61);
  assert.equal(
    (
      await buildCatalog({
        jobs,
        query: parseCatalogQuery({ search: "secreto" }),
        now,
      })
    ).pagination.total,
    0,
  );
  assert.equal(pages[0].title, "Desarrollo 0");
  assert.equal("currentVersion" in pages[0], false);
});
test("recomendaciones sin porcentaje, capacidad y sólo datos propios", async () => {
  const r = await buildCatalog({
    jobs: [
      job(1, { applicationCounts: { PENDING: 30 }, contactDetails: "privado" }),
    ],
    query: parseCatalogQuery({ view: "recommended", acceptingOnly: "false" }),
    profile: { major: "Sistemas", skills: ["Dart"] },
    appliedIds: new Set(["001"]),
    now,
  });
  assert.equal(r.jobs.length, 1);
  assert.equal(r.jobs[0].hasApplied, true);
  assert.equal(r.jobs[0].capacity.isAcceptingApplications, false);
  assert.equal("matchPercentage" in r.jobs[0], false);
  assert.equal("contactDetails" in r.jobs[0], false);
  assert.equal("applications" in r.jobs[0], false);
  assert.ok(r.jobs[0].matchReasons.length);
});
test("guardadas cerradas y tombstones no revelan borradores; cierre nulo queda último", async () => {
  const jobs = [
    job(1, { status: "CLOSED" }),
    job(2, { status: "DRAFT", currentVersion: null }),
    job(3),
  ];
  const saved = new Map(jobs.map((j) => [j.id, now]));
  const r = await buildCatalog({
    jobs,
    saved,
    query: parseCatalogQuery({ view: "saved" }),
    now,
  });
  assert.equal(r.jobs.length, 3);
  assert.equal(r.jobs.find((j) => j.id === "002").unavailable, true);
  assert.equal(JSON.stringify(r.jobs).includes("Borrador secreto"), false);
  assert.equal(
    r.jobs.find((j) => j.id === "001").capacity.isAcceptingApplications,
    false,
  );
  jobs[2].currentVersion.applicationDeadline = new Date(+now + 3600000);
  const sorted = await buildCatalog({
    jobs: jobs.filter((j) => j.status === "OPEN"),
    query: parseCatalogQuery({ sort: "closing" }),
    now,
  });
  assert.equal(sorted.jobs[0].id, "003");
});

test("motivos no confunden ciudades mencionadas ni metadatos con habilidades", async () => {
  const raw = job(1);
  Object.assign(raw.currentVersion, {
    title: "Soporte",
    location: "León",
    description: "Atender clientes de Managua",
    requirements: "Excel",
    targetCareers: [],
  });
  const result = await buildCatalog({
    jobs: [raw],
    query: parseCatalogQuery({ view: "recommended" }),
    profile: { preferredCity: "Managua", skills: ["León"] },
    now,
  });
  assert.equal(
    result.jobs[0].matchReasons.some((r) => r.includes("ciudad")),
    false,
  );
  assert.deepEqual(result.jobs[0].matchedSkills, []);
});
