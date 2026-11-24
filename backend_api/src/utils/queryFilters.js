'use strict';

function invalidFilter(message) {
  return Object.assign(new Error(message), { statusCode: 400 });
}

function readCompanyProfileId(value) {
  if (value === undefined) return null;
  if (typeof value !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(value)) {
    throw invalidFilter('El identificador de empresa no es válido.');
  }
  return value;
}

const applicationStatuses = new Set(['PENDING', 'REVIEWING', 'ACCEPTED', 'REJECTED', 'WITHDRAWN']);

function readApplicationFilters(query = {}) {
  if (Object.keys(query).some((key) => key.toLowerCase() === 'cif')) {
    throw invalidFilter('El filtro CIF no está disponible para este listado.');
  }
  const { status } = query;
  if (status === undefined) return {};
  if (!applicationStatuses.has(status)) {
    throw invalidFilter('El estado de postulación no es válido.');
  }
  return { status };
}

module.exports = { invalidFilter, readCompanyProfileId, readApplicationFilters };
