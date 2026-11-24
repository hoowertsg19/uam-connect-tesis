"use strict";
const ExcelJS = require("exceljs");
const { COLORS, logo, localDate } = require("../utils/brand");
const color = (value) => value.replace("#", "FF");
const fill = (value) => ({
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: color(value) },
});
function workbook() {
  const book = new ExcelJS.Workbook();
  book.creator = "UAM Connect · Universidad Americana";
  book.created = new Date();
  book.modified = new Date();
  book.calcProperties.fullCalcOnLoad = true;
  return book;
}
function baseSheet(book, name, widths) {
  const sheet = book.addWorksheet(name, {
    properties: { tabColor: { argb: color(COLORS.primary) } },
    pageSetup: {
      paperSize: 9,
      orientation: widths.length > 4 ? "landscape" : "portrait",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: {
        left: 0.3,
        right: 0.3,
        top: 0.4,
        bottom: 0.4,
        header: 0.15,
        footer: 0.15,
      },
    },
  });
  sheet.columns = widths.map((width) => ({ width }));
  sheet.views = [{ showGridLines: false }];
  sheet.headerFooter.oddFooter =
    '&L&"Poppins,Regular"&9UAM Connect · Universidad Americana&R&P / &N';
  return sheet;
}
function title(sheet, book, heading, subtitle, columnCount = 3) {
  const end = sheet.getColumn(columnCount).letter;
  sheet.mergeCells(`A1:${end}2`);
  const cell = sheet.getCell("A1");
  cell.value = heading;
  cell.font = {
    name: "Poppins",
    size: 22,
    bold: true,
    color: { argb: color(COLORS.dark) },
  };
  cell.fill = fill(COLORS.pale);
  cell.alignment = { vertical: "middle", wrapText: true, indent: 1 };
  sheet.getRow(1).height = 25;
  sheet.getRow(2).height = 25;
  sheet.mergeCells(`A3:${end}3`);
  sheet.getCell("A3").value = subtitle;
  sheet.getCell("A3").font = {
    name: "Poppins",
    size: 10,
    color: { argb: color(COLORS.muted) },
  };
  sheet.getRow(3).height = 28;
  sheet.mergeCells(`A4:${sheet.getColumn(columnCount - 1).letter}4`);
  sheet.getCell("A4").value = "UAM Connect  /  Universidad Americana";
  sheet.getCell("A4").font = {
    name: "Poppins",
    size: 10,
    bold: true,
    color: { argb: color(COLORS.dark) },
  };
  sheet.getCell("A4").alignment = { vertical: "middle" };
  sheet.getRow(4).height = 24;
  const image = book.addImage({ buffer: logo(), extension: "png" });
  sheet.addImage(image, {
    tl: { col: columnCount - 1 + 0.2, row: 3.05 },
    ext: { width: 22, height: 22 },
  });
  sheet.getRow(5).height = 12;
}
function textRowHeight(values, widths, min = 27) {
  const lines = values.map((v, i) =>
    String(v ?? "")
      .split("\n")
      .reduce(
        (sum, line) =>
          sum +
          Math.max(1, Math.ceil(line.length / Math.max(12, widths[i] - 4))),
        0,
      ),
  );
  return Math.max(min, Math.max(...lines) * 15 + 12);
}
function table(
  sheet,
  headers,
  rows,
  {
    start = 7,
    widths = sheet.columns.map((c) => c.width),
    numericColumns = [],
  } = {},
) {
  const header = sheet.getRow(start);
  header.values = headers;
  header.height = 34;
  header.eachCell((cell) => {
    cell.fill = fill(COLORS.dark);
    cell.font = {
      name: "Poppins",
      size: 10,
      bold: true,
      color: { argb: "FFFFFFFF" },
    };
    cell.alignment = { vertical: "middle", wrapText: true, indent: 1 };
  });
  for (let i = 0; i < rows.length; i++) {
    const values = rows[i],
      row = sheet.getRow(start + 1 + i);
    row.values = values;
    row.height = textRowHeight(values, widths);
    row.eachCell({ includeEmpty: true }, (cell, column) => {
      cell.font = {
        name: "Poppins",
        size: 10,
        color: { argb: color(COLORS.ink) },
      };
      cell.fill = fill(i % 2 === 0 ? "#F1F8F9" : "#FFFFFF");
      cell.alignment = {
        vertical: "middle",
        wrapText: true,
        indent: 1,
        horizontal:
          numericColumns.includes(column) && typeof cell.value === "number"
            ? "right"
            : "left",
      };
      cell.border = {
        bottom: { style: "hair", color: { argb: color(COLORS.border) } },
      };
      if (numericColumns.includes(column) && typeof cell.value === "number")
        cell.numFmt = Number.isInteger(cell.value) ? "#,##0" : "#,##0.00";
    });
  }
  sheet.views = [{ state: "frozen", ySplit: start, showGridLines: false }];
  sheet.autoFilter = {
    from: { row: start, column: 1 },
    to: { row: Math.max(start, start + rows.length), column: headers.length },
  };
  sheet.pageSetup.printTitlesRow = `${start}:${start}`;
  sheet.pageSetup.printArea = `A1:${sheet.getColumn(headers.length).letter}${Math.max(start + 1, start + rows.length)}`;
}
function note(sheet, row, text, columns = 3) {
  sheet.mergeCells(row, 1, row, columns);
  const cell = sheet.getCell(row, 1);
  cell.value = text;
  cell.font = {
    name: "Poppins",
    size: 10,
    color: { argb: color(COLORS.muted) },
  };
  cell.fill = fill(COLORS.background);
  cell.alignment = { wrapText: true, vertical: "middle", indent: 1 };
  sheet.getRow(row).height = Math.max(
    36,
    Math.ceil(
      String(text).length /
        (sheet.columns.reduce((n, c) => n + c.width, 0) - 8),
    ) *
      15 +
      16,
  );
}
function metrics(sheet, items, start = 7) {
  items.forEach((item, index) => {
    const col = (index % 3) + 1,
      row = start + Math.floor(index / 3) * 4;
    const label = sheet.getCell(row, col),
      value = sheet.getCell(row + 1, col);
    label.value = item.label;
    label.font = {
      name: "Poppins",
      size: 10,
      bold: true,
      color: { argb: color(COLORS.muted) },
    };
    label.fill = fill(COLORS.pale);
    label.alignment = { indent: 1, vertical: "middle", wrapText: true };
    sheet.getRow(row).height = 30;
    sheet.mergeCells(row + 1, col, row + 2, col);
    value.value = item.value;
    value.font = {
      name: "Poppins",
      size: 26,
      bold: true,
      color: { argb: color(COLORS.dark) },
    };
    value.fill = fill(COLORS.pale);
    value.alignment = { indent: 1, vertical: "middle", horizontal: "left" };
    if (typeof item.value === "number")
      value.numFmt = Number.isInteger(item.value) ? "#,##0" : "#,##0.00";
    sheet.getRow(row + 1).height = 26;
    sheet.getRow(row + 2).height = 20;
  });
}
module.exports = {
  workbook,
  baseSheet,
  title,
  table,
  note,
  metrics,
  localDate,
};
