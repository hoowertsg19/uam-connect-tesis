/**
 * Lectura y validación del padrón antes de iniciar cualquier escritura.
 * ExcelJS sólo interpreta el archivo; nunca se usan resultados de fórmulas.
 */
const ExcelJS = require('exceljs');
const { academicStatus: enrollmentStatus } = require('../../contracts/academicIdentity.cjs');
const { decimalText } = require('./academicGradePolicy');
const { normalizeEmail, isValidEmail } = require('../utils/emailValidation');

const MAX_ROSTER_ROWS = 5000;
const MAX_ROSTER_FILE_BYTES = 5 * 1024 * 1024;
const HEADERS = new Set([
  'cif', 'academicStatus', 'firstName', 'lastName', 'fullName', 'email',
  'institutionalEmail', 'major', 'career', 'graduationYear', 'gender', 'active',
  'isActive', 'faculty',
]);
const ENROLLMENT_HEADERS = ['cif', 'programCode', 'programName', 'academicStatus'];
const GRADE_HEADERS = ['gradeValue', 'gradeScaleCode', 'gradeAcademicPeriod'];

class InstitutionalRosterError extends Error {
  constructor(message, rejected = []) {
    super(message);
    this.name = 'InstitutionalRosterError';
    this.rejected = rejected;
  }
}

const optionalText = (value, field) => {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string') throw new InstitutionalRosterError(`"${field}" debe ser texto sin fórmulas.`);
  const text = value.trim();
  if (text.startsWith('=')) throw new InstitutionalRosterError(`"${field}" no admite fórmulas.`);
  return text || null;
};

const parseActive = (value) => {
  if (value === undefined || value === null || value === '') return true;
  if (value === true || value === 1) return true;
  if (value === false || value === 0) return false;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (normalized === 'true' || normalized === '1') return true;
    if (normalized === 'false' || normalized === '0') return false;
  }
  throw new Error('"active" sólo admite true, false, 1 o 0.');
};

const normalizeRow = (item, defaultBatch) => {
  if (!item || typeof item !== 'object' || Array.isArray(item)) {
    throw new Error('El registro debe ser un objeto con datos institucionales.');
  }
  const cif = optionalText(item.cif, 'cif');
  if (!cif || !/^\d{8}$/.test(cif)) {
    throw new Error('El CIF debe ser texto con exactamente 8 dígitos; conserva los ceros iniciales.');
  }
  const academicStatus = optionalText(item.academicStatus, 'academicStatus')?.toUpperCase();
  if (!['STUDENT', 'ALUMNI'].includes(academicStatus)) {
    throw new Error('"academicStatus" sólo admite STUDENT o ALUMNI.');
  }
  const firstName = optionalText(item.firstName, 'firstName');
  const lastName = optionalText(item.lastName, 'lastName');
  const fullName = [firstName, lastName].filter(Boolean).join(' ') || optionalText(item.fullName, 'fullName');
  const institutionalEmail = normalizeEmail(
    optionalText(item.institutionalEmail, 'institutionalEmail')
      || optionalText(item.email, 'email'),
  ) || null;
  if (institutionalEmail && !isValidEmail(institutionalEmail)) {
    throw new Error('El correo registrado en el padrón no tiene un formato válido.');
  }
  const major = optionalText(item.major, 'major') || optionalText(item.career, 'career');
  const active = parseActive(item.active ?? item.isActive);
  const sourceBatch = optionalText(item.sourceBatch, 'sourceBatch') || defaultBatch;

  const gender=optionalText(item.gender,'gender');
  const faculty=optionalText(item.faculty,'faculty');
  const graduationYear=item.graduationYear===undefined||item.graduationYear===null||item.graduationYear===''?null:Number(item.graduationYear);
  if(graduationYear!==null&&(!Number.isInteger(graduationYear)||graduationYear<1980||graduationYear>2100))throw new Error('El año de graduación debe estar entre 1980 y 2100.');
  // Datos de la fuente Excel, no una copia de filas en PostgreSQL. Nunca incluye credenciales.
  return { cif, academicStatus, firstName, lastName, fullName, institutionalEmail, major, gender, graduationYear, faculty, active, sourceBatch };
};

const readPadron = async (buffer) => {
  if (!Buffer.isBuffer(buffer) || !buffer.length || buffer.length > MAX_ROSTER_FILE_BYTES) {
    throw new InstitutionalRosterError('El archivo XLSX debe tener contenido y no superar 5 MB.');
  }
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer);
  } catch {
    throw new InstitutionalRosterError('No se pudo leer el archivo. Selecciona un XLSX válido.');
  }
  const sheet = workbook.getWorksheet('Padron');
  if (!sheet) throw new InstitutionalRosterError('El XLSX debe contener una hoja llamada "Padron".');
  const enrollmentSheet = workbook.getWorksheet('Matriculas');
  return {
    people: readRows(sheet, HEADERS, validateLegacyHeaders),
    enrollments: enrollmentSheet ? readRows(enrollmentSheet, new Set([...ENROLLMENT_HEADERS, ...GRADE_HEADERS]), (present, errors) => {
      for (const header of ENROLLMENT_HEADERS) {
        if (!present.has(header)) errors.push({ row: 1, message: `Matriculas: falta el encabezado "${header}".` });
      }
    }) : [],
  };
};

function validateLegacyHeaders(present, headerErrors) {
  const required = ['cif', 'academicStatus', 'graduationYear', 'gender', 'faculty'];
  for (const header of required) {
    if (!present.has(header)) headerErrors.push({ row: 1, message: `Falta el encabezado "${header}".` });
  }
  for (const alternatives of [['email', 'institutionalEmail'], ['major', 'career'], ['active', 'isActive']]) {
    if (!alternatives.some((header) => present.has(header))) {
      headerErrors.push({ row: 1, message: `Falta el encabezado "${alternatives[0]}".` });
    }
  }
  if (!present.has('fullName') && !(present.has('firstName') && present.has('lastName'))) {
    headerErrors.push({ row: 1, message: 'Faltan los encabezados "firstName" y "lastName" (o "fullName").' });
  }
}

function readRows(sheet, headers, validateHeaders) {
  if (sheet.rowCount > MAX_ROSTER_ROWS + 1) {
    throw new InstitutionalRosterError(`El padrón no puede superar ${MAX_ROSTER_ROWS} filas de datos.`);
  }
  const columns = new Map();
  const headerErrors = [];
  sheet.getRow(1).eachCell((cell, index) => {
    if (typeof cell.value !== 'string') {
      headerErrors.push({ row: 1, message: 'Los encabezados deben ser texto sin fórmulas.' });
      return;
    }
    const header = cell.value.trim();
    if (!headers.has(header)) return;
    if ([...columns.values()].includes(header)) {
      headerErrors.push({ row: 1, message: `Encabezado duplicado: ${header}.` });
    }
    columns.set(index, header);
  });
  validateHeaders(new Set(columns.values()), headerErrors);
  if (headerErrors.length) {
    throw new InstitutionalRosterError('Los encabezados del padrón no son válidos.',
      headerErrors.map((error) => ({ ...error, sheet: sheet.name })));
  }

  const records = [];
  for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber += 1) {
    const row = sheet.getRow(rowNumber);
    const record = {};
    let hasValue = false;
    let invalidCell = false;
    for (const [index, header] of columns) {
      const value = row.getCell(index).value;
      if (value !== null && value !== undefined && value !== '') hasValue = true;
      if (value !== null && typeof value === 'object') invalidCell = true;
      record[header] = value;
    }
    if (!hasValue) continue;
    records.push({ item: record, row: rowNumber, invalidCell });
  }
  return records;
}

function normalizeGrade(item) {
  const gradeValue = optionalText(typeof item.gradeValue === 'number' ? String(item.gradeValue) : item.gradeValue, 'gradeValue');
  const gradeScaleCode = optionalText(item.gradeScaleCode, 'gradeScaleCode');
  const gradeAcademicPeriod = optionalText(item.gradeAcademicPeriod, 'gradeAcademicPeriod');
  if (gradeValue === null && gradeScaleCode === null && gradeAcademicPeriod === null) return {};
  if (!decimalText.safeParse(gradeValue).success || !gradeScaleCode || gradeScaleCode.length > 80 ||
      !gradeAcademicPeriod || gradeAcademicPeriod.length > 80) {
    throw new Error('El promedio requiere un decimal válido, código de escala y período académico.');
  }
  return { gradeValue, gradeScaleCode, gradeAcademicPeriod };
}

function normalizeEnrollments(entries, people, rejected) {
  const cifs = new Set(people.map(({ cif }) => cif));
  const programs = new Map();
  const pairs = new Map();
  const enrollments = [];
  for (const { item, row, invalidCell } of entries) {
    try {
      if (invalidCell) throw new Error('Las matrículas no admiten fórmulas ni valores complejos.');
      const cif = optionalText(item.cif, 'cif');
      const programCode = optionalText(item.programCode, 'programCode');
      const programName = optionalText(item.programName, 'programName');
      const academicStatus = optionalText(item.academicStatus, 'academicStatus');
      if (!cif || !/^[0-9]{8}$/.test(cif)) throw new Error('El CIF de la matrícula debe ser texto de ocho dígitos.');
      if (!cifs.has(cif)) throw new Error('La matrícula requiere su fila de identidad y proyección en Padron.');
      if (!programCode || programCode.length > 80) throw new Error('Se requiere un código institucional de hasta 80 caracteres.');
      if (!programName || programName.length > 200) throw new Error('Se requiere un nombre de carrera de hasta 200 caracteres.');
      if (!enrollmentStatus.safeParse(academicStatus).success) {
        throw new Error('El estado de matrícula debe ser ACTIVE, ALUMNI, GRADUATED o INACTIVE.');
      }
      const pair = JSON.stringify([cif, programCode]);
      const previous = pairs.get(pair);
      if (previous) {
        const same = previous.academicStatus === academicStatus && previous.programName === programName;
        throw new Error(same ? 'Matrícula duplicada para el CIF y código de carrera.'
          : 'Matrículas contradictorias para el CIF y código de carrera.');
      }
      if (programs.has(programCode) && programs.get(programCode) !== programName) {
        throw new Error('El código de carrera tiene nombres contradictorios en esta versión.');
      }
      const enrollment = { cif, programCode, programName, academicStatus, sourceRow: row, ...normalizeGrade(item) };
      programs.set(programCode, programName);
      pairs.set(pair, enrollment);
      enrollments.push(enrollment);
    } catch (error) {
      rejected.push({ sheet: 'Matriculas', row, message: error.message });
    }
  }
  return enrollments;
}

async function prepareInstitutionalRoster({ buffer, records, sourceBatch, batchName, filename }) {
  const defaultBatch = optionalText(sourceBatch, 'sourceBatch')
    || optionalText(batchName, 'batchName')
    || optionalText(filename, 'filename')
    || `BATCH_${new Date().toISOString().slice(0, 10)}`;
  const input = buffer !== undefined
    ? await readPadron(buffer)
    : { people: Array.isArray(records) ? records.map((item, index) => ({ item, row: index + 2 })) : [], enrollments: [] };
  const entries = input.people;
  if (!entries.length) throw new InstitutionalRosterError('Debes enviar al menos un registro institucional.');
  if (entries.length > MAX_ROSTER_ROWS) {
    throw new InstitutionalRosterError(`El padrón no puede superar ${MAX_ROSTER_ROWS} filas de datos.`);
  }
  const normalized = [];
  const rejected = [];
  const seen = new Set();
  for (const entry of entries) {
    try {
      if (entry.invalidCell) throw new Error('Las celdas del padrón no admiten fórmulas ni valores complejos.');
      const record = normalizeRow(entry.item, defaultBatch);
      if (seen.has(record.cif)) throw new Error(`CIF duplicado dentro del lote: ${record.cif}.`);
      seen.add(record.cif);
      normalized.push(record);
    } catch (error) {
      rejected.push({ row: entry.row, message: error.message });
    }
  }
  const enrollments = normalizeEnrollments(input.enrollments, normalized, rejected);
  if (rejected.length) {
    throw new InstitutionalRosterError('El padrón contiene errores. Corrígelos antes de importar; no se guardó ningún registro.', rejected);
  }
  return { records: normalized, enrollments, sourceBatch: defaultBatch };
}

module.exports = { prepareInstitutionalRoster, InstitutionalRosterError, MAX_ROSTER_FILE_BYTES };
