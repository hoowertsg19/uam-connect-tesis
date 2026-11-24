"use strict";
const test = require("node:test"),
  assert = require("node:assert/strict"),
  ExcelJS = require("exceljs");
test("exporta todas las carreras, filtros y estados sin truncar; XLSX/PDF comparten cifras", async () => {
  const {
    buildPdfReportBuffer,
    buildXlsxReportBuffer,
  } = require("../src/services/operationalReportExport");
  const data = {
    timezone: "America/Managua",
    generatedAt: new Date().toISOString(),
    filters: {
      career: "Ingeniería ".repeat(20) + "ULTIMO_FILTRO",
      modality: "HYBRID",
      companyProfileId: "empresa-sintetica",
    },
    publishedOpportunities: {
      totalDistinctJobs: 12,
      byType: { VACANCY: 10, INTERNSHIP: 2 },
      byStatus: { OPEN: 8, ARCHIVED: 4 },
    },
    applications: {
      totalAttempts: 30,
      uniqueParticipants: 20,
      byStatus: {
        PENDING: 10,
        REVIEWING: 5,
        ACCEPTED: 10,
        REJECTED: 3,
        WITHDRAWN: 2,
      },
    },
    companyActivity: {
      registered: 4,
      approved: 2,
      rejected: 1,
      pending: 1,
      withPublishedOpportunities: 2,
    },
    selectedParticipants: {
      scopeDisclaimer: "RN-14: ACCEPTED en plataforma",
      uniqueSelectedUsers: 9,
      totalAcceptedApplications: 10,
      byOpportunityType: { VACANCY: 8, INTERNSHIP: 1 },
    },
    responseTimes: {
      medianHoursToFirstReview: 2.5,
      medianHoursToDecision: 5,
      sampleSizeReviews: 15,
      sampleSizeDecisions: 13,
    },
    opportunitiesByCareer: Array.from({ length: 12 }, (_, i) => ({
      career: `Carrera_${i}`,
      opportunitiesCount: i,
      applicationsCount: i * 2,
    })),
  };
  const pdf = await buildPdfReportBuffer(data);
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const loading = getDocument({
    data: new Uint8Array(pdf),
    useSystemFonts: false,
  });
  const document = await loading.promise;
  let text = "";
  for (let page = 1; page <= document.numPages; page++) {
    const content = await (await document.getPage(page)).getTextContent();
    text += content.items.map((item) => item.str).join(" ") + "\n";
  }
  assert.ok(text.includes("Carrera_11"));
  assert.ok(text.includes("ULTIMO_FILTRO"));
  assert.ok(text.includes("empresa-sintetica"));
  assert.ok(text.includes("Ingeniería"));
  assert.ok(document.numPages >= 2);
  assert.doesNotMatch(text, /P8|RN-14|ACCEPTED|HYBRID/);
  await loading.destroy();
  const xlsx = new ExcelJS.Workbook();
  await xlsx.xlsx.load(await buildXlsxReportBuffer(data));
  const rows = [];
  xlsx.worksheets.forEach((s) =>
    s.eachRow((r) => rows.push(r.values.slice(1))),
  );
  assert.ok(rows.some((r) => r.includes("Carrera_11")));
  assert.equal(xlsx.worksheets[0].name, "Reporte institucional");
  assert.ok(rows.some((r) => r.includes("Híbrida")));
  assert.ok(rows.some((r) => r.includes("empresa-sintetica")));
  assert.doesNotMatch(JSON.stringify(rows), /P8|RN-14|ACCEPTED|HYBRID/);
  assert.ok(
    rows.some(
      (r) => r.includes("Cantidad de decisiones finales") && r.includes(13),
    ),
  );
  assert.ok(rows.some((r) => r.includes("Archivadas") && r.includes(4)));
  assert.ok(rows.some((r) => r.includes("Rechazadas") && r.includes(1)));
  assert.ok(
    rows.some((r) => r.some((c) => String(c).includes("ULTIMO_FILTRO"))),
  );
});
