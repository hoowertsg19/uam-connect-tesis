"use strict";
const fs = require("node:fs/promises");
const path = require("node:path");
const { renderEmail, escapeHtml } = require("../src/utils/emailTemplates");
const { catalog } = require("../src/utils/emailPreviewCatalog");
const { logo } = require("../src/utils/brand");
async function previewCommunications({
  directory = path.resolve(__dirname, "../../outputs/communications-preview"),
} = {}) {
  await fs.mkdir(directory, { recursive: true });
  const logoSrc = "data:image/png;base64," + logo().toString("base64");
  for (const item of catalog) {
    const content = renderEmail({ ...item, preview: true, logoSrc });
    await fs.writeFile(path.join(directory, item.id + ".html"), content.html);
  }
  const fixture = require("../../web_admin/tests/fixtures/admin-report.json");
  const data = {
    ...fixture,
    generatedAt: new Date().toISOString(),
    filters: {
      startDate: "2026-10-01",
      endDate: "2026-10-31",
      career: "Todas las carreras",
      modality: null,
      opportunityType: null,
    },
  };
  const {
    buildXlsxReportBuffer,
    buildPdfReportBuffer,
  } = require("../src/services/operationalReportExport");
  await fs.writeFile(
    path.join(directory, "reporte-institucional.xlsx"),
    await buildXlsxReportBuffer(data),
  );
  await fs.writeFile(
    path.join(directory, "reporte-institucional.pdf"),
    await buildPdfReportBuffer(data),
  );
  const {
    buildCompanyReportBuffer,
  } = require("../src/services/companyReportExport");
  const jobs = [
    {
      id: "1",
      title: "Pasantía de diseño y comunicación digital",
      status: "OPEN",
    },
    {
      id: "2",
      title: "Analista de datos e inteligencia de negocios",
      status: "PAUSED",
    },
    {
      id: "3",
      title: "Asistente de mercadeo y comunicación",
      status: "CLOSED",
    },
    { id: "4", title: "Pasantía en administración", status: "ARCHIVED" },
  ];
  const groups = [
    { jobId: "1", status: "PENDING", _count: { _all: 8 } },
    { jobId: "1", status: "REVIEWING", _count: { _all: 5 } },
    { jobId: "2", status: "ACCEPTED", _count: { _all: 2 } },
    { jobId: "3", status: "REJECTED", _count: { _all: 3 } },
    { jobId: "4", status: "WITHDRAWN", _count: { _all: 1 } },
  ];
  await fs.writeFile(
    path.join(directory, "reporte-empresa.xlsx"),
    await buildCompanyReportBuffer(
      { companyName: "Horizonte Creativo · Ejemplo" },
      { jobs, groups },
    ),
  );
  const gallery = `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Correos de prueba · UAM Connect</title><style>@import url('https://fonts.googleapis.com/css2?family=Poppins:wght@400;600;700&display=swap');body{font-family:Poppins,Arial,sans-serif;background:#f3f8fa;color:#203642;max-width:1120px;margin:auto;padding:40px 20px}h1{color:#006b76}a{color:#006b76}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr));gap:24px}article{background:white;border:1px solid #dde9ed;border-radius:18px;padding:20px}iframe{width:100%;height:900px;border:0;border-radius:12px}p{line-height:1.8}</style><h1>Una misma identidad, en cada mensaje.</h1><p>Vista de prueba de UAM Connect · Datos ficticios. El envío de estos ejemplos no modifica cuentas ni procesos.</p><section>${catalog.map((item) => `<article><h2>${escapeHtml(item.label)}</h2><p><a href="${item.id}.html">Abrir correo</a></p><iframe title="${escapeHtml(item.label)}" src="${item.id}.html"></iframe></article>`).join("")}</section></html>`;
  await fs.writeFile(path.join(directory, "index.html"), gallery);
  return { directory, emailCount: catalog.length };
}
if (require.main === module)
  previewCommunications()
    .then((result) => console.log(JSON.stringify(result)))
    .catch((error) => {
      console.error(error.code || error.name);
      process.exitCode = 1;
    });
module.exports = { previewCommunications };
