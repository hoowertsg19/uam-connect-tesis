'use strict';

const { z } = require('zod');

const decimalText = z.string().regex(/^-?[0-9]{1,8}(?:\.[0-9]{1,4})?$/);
const scaleCode = z.string().trim().min(1).max(80);
const academicGradesEnabled = () =>
  process.env.ACADEMIC_ENROLLMENTS_ENABLED === 'true' && process.env.ACADEMIC_GRADES_ENABLED === 'true';

const scales = z.record(scaleCode, z.strictObject({ min: decimalText, max: decimalText }));

function configuredGradeScales() {
  try {
    const result = scales.parse(JSON.parse(process.env.ACADEMIC_GRADE_SCALES || '{}'));
    if (Object.values(result).some(({ min, max }) => Number(min) >= Number(max))) return {};
    return result;
  } catch {
    return {};
  }
}

function inApprovedScale(code, value, approved = configuredGradeScales()) {
  if (!Object.hasOwn(approved, code)) return false;
  const { min, max } = approved[code];
  return Number(value) >= Number(min) && Number(value) <= Number(max);
}

function verifiedGrade(row) {
  if (!row || row.gradeValue == null) return null;
  return { value: String(row.gradeValue), scaleCode: row.gradeScaleCode, academicPeriod: row.gradeAcademicPeriod };
}

const gradeFields = {
  gradeValue: true,
  gradeScaleCode: true,
  gradeAcademicPeriod: true,
};

module.exports = { academicGradesEnabled, configuredGradeScales, decimalText, scaleCode, inApprovedScale, verifiedGrade, gradeFields };
