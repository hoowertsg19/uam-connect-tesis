"use strict";
const ExcelJS = require("exceljs");

async function buildSyntheticRosterFixture() {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Padron");
  sheet.addRow(["cif", "academicStatus", "firstName", "lastName", "email", "major",
    "graduationYear", "gender", "faculty", "active"]);
  for (let index = 0; index < 22; index++) {
    const letter = String.fromCharCode(97 + index);
    sheet.addRow([
      index === 0 ? "22010713" : String(25090000 + index),
      index < 10 ? "STUDENT" : "ALUMNI",
      "Persona", "Sintética",
      index === 0 ? "amlopez@uamv.edu.ni" : `pruebasintetica${letter}@uamv.edu.ni`,
      "Ingeniería en Sistemas", 2026, "", "Ingeniería", index < 20,
    ]);
  }
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

module.exports = { buildSyntheticRosterFixture };
