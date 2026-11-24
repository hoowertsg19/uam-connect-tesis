"use strict";
const D = require("./reportDesign");
async function buildCompanyReportBuffer(
  company,
  data,
  generatedAt = new Date(),
) {
  const book = D.workbook(),
    summary = D.baseSheet(book, "Resumen", [32, 32, 32]);
  D.title(
    summary,
    book,
    "Reporte de reclutamiento",
    `${company.companyName} · ${D.localDate(generatedAt)}`,
  );
  const total = data.groups.reduce((sum, row) => sum + row._count._all, 0),
    count = (status) =>
      data.groups
        .filter((row) => row.status === status)
        .reduce((sum, row) => sum + row._count._all, 0);
  D.metrics(summary, [
    { label: "Vacantes", value: data.jobs.length },
    { label: "Postulaciones", value: total },
    { label: "En revisión", value: count("REVIEWING") },
    { label: "Seleccionadas", value: count("ACCEPTED") },
    { label: "Recibidas", value: count("PENDING") },
    { label: "Retiradas", value: count("WITHDRAWN") },
  ]);
  D.note(
    summary,
    16,
    "Este reporte incluye todas las vacantes de tu empresa. Cada postulación se cuenta una vez según su estado actual.",
  );
  D.note(
    summary,
    18,
    "Una selección en UAM Connect no confirma una contratación formal.",
  );
  summary.pageSetup.printArea = "A1:C18";
  const statuses = [
    "PENDING",
    "REVIEWING",
    "ACCEPTED",
    "REJECTED",
    "WITHDRAWN",
  ];
  const labels = {
    OPEN: "Activa",
    PAUSED: "Pausada",
    CLOSED: "Cerrada",
    ARCHIVED: "Archivada",
    DRAFT: "Borrador",
    PENDING_APPROVAL: "En revisión",
    REJECTED: "Rechazada",
  };
  const sheet = D.baseSheet(book, "Vacantes", [48, 22, 17, 17, 18, 20, 17]);
  D.title(
    sheet,
    book,
    "Tus vacantes, en detalle",
    `${company.companyName} · Estado actual de cada proceso`,
    7,
  );
  D.table(
    sheet,
    [
      "Vacante",
      "Estado",
      "Recibidas",
      "En revisión",
      "Seleccionadas",
      "No seleccionadas",
      "Retiradas",
    ],
    data.jobs.map((job) => {
      const counts = Object.fromEntries(
        data.groups
          .filter((row) => row.jobId === job.id)
          .map((row) => [row.status, row._count._all]),
      );
      return [
        job.currentVersion?.title || job.title,
        labels[job.status] || "Estado no disponible",
        ...statuses.map((status) => counts[status] || 0),
      ];
    }),
    { numericColumns: [3, 4, 5, 6, 7] },
  );
  if (!data.jobs.length)
    D.note(sheet, 9, "Todavía no hay vacantes para mostrar.", 7);
  return Buffer.from(await book.xlsx.writeBuffer());
}
function createCompanyReportExport(db) {
  return async (req, res) => {
    try {
      const company = await db.companyProfile.findUnique({
        where: { userId: req.user.userId || req.user.id },
      });
      if (!company)
        return res
          .status(404)
          .json({
            success: false,
            message: "No encontramos el perfil de empresa.",
          });
      const data = await db.$transaction(
        async (tx) => {
          const where = { companyProfileId: company.id };
          const [jobs, groups] = await Promise.all([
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
            }),
            tx.application.groupBy({
              by: ["jobId", "status"],
              where: { job: where },
              _count: { _all: true },
            }),
          ]);
          return { jobs, groups };
        },
        { isolationLevel: "RepeatableRead" },
      );
      const buffer = await buildCompanyReportBuffer(company, data);
      res.setHeader(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      );
      res.setHeader(
        "Content-Disposition",
        'attachment; filename="UAM-Connect-reporte.xlsx"',
      );
      return res.send(buffer);
    } catch (error) {
      console.error("[company report export]", error.code || error.name);
      return res
        .status(500)
        .json({
          success: false,
          message:
            "No pudimos preparar el Excel. Intenta descargarlo nuevamente.",
        });
    }
  };
}
module.exports = { createCompanyReportExport, buildCompanyReportBuffer };
