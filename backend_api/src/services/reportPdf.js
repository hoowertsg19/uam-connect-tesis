"use strict";
const PDFDocument = require("pdfkit");
const path = require("node:path");
const { ASSETS, COLORS: C, logo, localDate } = require("../utils/brand");
function wrapText(doc, value, width) {
  const lines = [];
  for (const paragraph of String(value ?? "").split("\n")) {
    let line = "";
    for (const word of paragraph.split(/\s+/)) {
      if (doc.widthOfString(word) > width) {
        if (line) {
          lines.push(line);
          line = "";
        }
        for (const letter of word) {
          if (line && doc.widthOfString(line + letter) > width) {
            lines.push(line);
            line = "";
          }
          line += letter;
        }
      } else if (line && doc.widthOfString(line + " " + word) > width) {
        lines.push(line);
        line = word;
      } else line += (line ? " " : "") + word;
    }
    lines.push(line);
  }
  return lines;
}
async function buildReportPdf(data, rows, {
  title = "Reporte institucional",
  subtitle = "Oportunidades, participación y seguimiento",
  summary,
} = {}) {
  const regularFont = path.join(ASSETS, "fonts/Poppins-Regular.ttf");
  const doc = new PDFDocument({
    font: regularFont,
    size: "A4",
    margins: { top: 42, left: 42, right: 42, bottom: 42 },
    bufferPages: true,
    info: {
      Title: `${title} · UAM Connect`,
      Author: "Universidad Americana",
      Subject: summary ? subtitle : "Indicadores de oportunidades y postulaciones",
    },
  });
  const chunks = [];
  const result = new Promise((resolve, reject) => {
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
  doc.registerFont("Poppins", regularFont);
  doc.registerFont(
    "Poppins-SemiBold",
    path.join(ASSETS, "fonts/Poppins-SemiBold.ttf"),
  );
  doc.registerFont("Poppins-Bold", path.join(ASSETS, "fonts/Poppins-Bold.ttf"));
  const left = 42,
    width = doc.page.width - 84,
    bottom = doc.page.height - 60;
  let y = 0;
  function text(value, x, at, w, size = 9, font = "Poppins", color = C.ink) {
    doc
      .font(font)
      .fontSize(size)
      .fillColor(color)
      .text(String(value ?? ""), x, at, { width: w, lineGap: 3 });
  }
  function pageHeader(first = false) {
    doc.rect(0, 0, doc.page.width, 6).fill(C.primary);
    doc.image(logo(), left, 28, { width: 31, height: 31 });
    text("UAM Connect", left + 40, 31, 260, 14, "Poppins-Bold", C.dark);
    text(
      "UNIVERSIDAD AMERICANA",
      left + 40,
      50,
      260,
      6.5,
      "Poppins-SemiBold",
      C.muted,
    );
    if (first) {
      text(
        title,
        left,
        89,
        width,
        27,
        "Poppins-Bold",
        C.dark,
      );
      text(
        subtitle,
        left,
        129,
        width,
        10,
        "Poppins",
        C.muted,
      );
      text(
        `Generado el ${localDate(data.generatedAt)} · Hora de Nicaragua`,
        left,
        153,
        width,
        8,
        "Poppins",
        C.muted,
      );
      y = 184;
      const items = summary ?? [
        ["Oportunidades", data.publishedOpportunities.totalDistinctJobs],
        ["Postulaciones", data.applications.totalAttempts],
        ["Participantes", data.applications.uniqueParticipants],
      ];
      const gap = 10,
        w = (width - gap * 2) / 3;
      items.forEach(([label, value], i) => {
        const x = left + i * (w + gap);
        doc.roundedRect(x, y, w, 72, 10).fill(C.pale);
        text(label, x + 13, y + 12, w - 26, 8, "Poppins-SemiBold", C.muted);
        text(value, x + 13, y + 30, w - 26, 23, "Poppins-Bold", C.dark);
      });
      y += 93;
    } else {
      text(
        `${title} · Continuación`,
        left,
        78,
        width,
        12,
        "Poppins-SemiBold",
        C.dark,
      );
      y = 108;
    }
  }
  function nextPage() {
    doc.addPage();
    pageHeader();
  }
  function sectionHeading(label, continued = false) {
    if (y + 86 > bottom) nextPage();
    text(
      label + (continued ? " · Continuación" : ""),
      left,
      y,
      width,
      11,
      "Poppins-SemiBold",
      C.dark,
    );
    y += 27;
  }
  function tableHeader() {
    doc.roundedRect(left, y, width, 25, 4).fill(C.dark);
    text(
      "Indicador / filtro",
      left + 10,
      y + 6,
      270,
      8,
      "Poppins-SemiBold",
      C.white,
    );
    text(
      "Valor",
      left + 295,
      y + 6,
      width - 305,
      8,
      "Poppins-SemiBold",
      C.white,
    );
    y += 25;
  }
  pageHeader(true);
  let group = null,
    index = 0;
  for (const row of rows) {
    if (row.group !== group) {
      if (group !== null) y += 22;
      group = row.group;
      sectionHeading(group);
      tableHeader();
      index = 0;
    }
    doc.font("Poppins").fontSize(8.5);
    const a = wrapText(doc, row.metric, 265),
      b = wrapText(doc, row.value, width - 309),
      count = Math.max(a.length, b.length);
    let line = 0;
    while (line < count) {
      if (bottom - y < 31) {
        nextPage();
        sectionHeading(group, true);
        tableHeader();
      }
      const take = Math.min(
          count - line,
          Math.max(1, Math.floor((bottom - y - 14) / 13)),
        ),
        height = take * 13 + 14;
      doc
        .rect(left, y, width, height)
        .fill(index % 2 === 0 ? C.background : C.white);
      for (let i = 0; i < take; i++) {
        if (a[line + i]) text(a[line + i], left + 10, y + 7 + i * 13, 268, 8.5);
        if (b[line + i])
          text(
            b[line + i],
            left + 295,
            y + 7 + i * 13,
            width - 305,
            8.5,
            typeof row.value === "number" ? "Poppins-SemiBold" : "Poppins",
          );
      }
      doc
        .moveTo(left, y + height)
        .lineTo(left + width, y + height)
        .strokeColor(C.border)
        .lineWidth(0.4)
        .stroke();
      y += height;
      line += take;
    }
    index++;
  }
  const pages = doc.bufferedPageRange();
  for (let i = 0; i < pages.count; i++) {
    doc.switchToPage(i);
    doc.page.margins.bottom = 0;
    doc
      .moveTo(left, doc.page.height - 43)
      .lineTo(left + width, doc.page.height - 43)
      .strokeColor(C.border)
      .stroke();
    text(
      "UAM Connect · Uso institucional",
      left,
      doc.page.height - 32,
      350,
      7,
      "Poppins",
      C.muted,
    );
    text(
      `${i + 1} / ${pages.count}`,
      doc.page.width - 90,
      doc.page.height - 32,
      50,
      7,
      "Poppins",
      C.muted,
    );
  }
  doc.end();
  return result;
}
module.exports = { buildReportPdf };
