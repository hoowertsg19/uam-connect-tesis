'use strict';

// Los códigos son identificadores públicos de UAM Connect, independientes de las etiquetas.
const entries = [
  ['tecnologia', 'Tecnología'],
  ['finanzas', 'Finanzas'],
  ['salud', 'Salud'],
  ['marketing', 'Marketing'],
  ['consumo-masivo', 'Consumo Masivo'],
  ['industria', 'Industria'],
  ['educacion', 'Educación'],
  ['otros', 'Otros'],
  ['tecnologia-y-software', 'Tecnología y Software'],
  ['comercio-y-retail', 'Comercio y Retail'],
  ['salud-y-medicina', 'Salud y Medicina'],
  ['finanzas-y-seguros', 'Finanzas y Seguros'],
  ['manufactura-y-produccion', 'Manufactura y Producción'],
  ['servicios-profesionales', 'Servicios Profesionales'],
  ['construccion-e-ingenieria', 'Construcción e Ingeniería'],
  ['administracion-publica', 'Administración pública'],
  ['comercio', 'Comercio'],
  ['construccion', 'Construcción'],
  ['ensenanza', 'Enseñanza'],
  ['intermediacion-financiera', 'Intermediación financiera'],
  ['otros-servicios', 'Otros servicios'],
  ['transporte-y-almacenamiento', 'Transporte y almacenamiento'],
  // Etiquetas históricas que solo se ofrecían al clasificar vacantes.
  ['diseno', 'Diseno', 'vacancy'],
  ['ventas', 'Ventas', 'vacancy'],
  ['operaciones', 'Operaciones', 'vacancy'],
];

const tidy = (value) => value.normalize('NFC').trim().replace(/\s+/gu, ' ');
const sectorKey = (value) => typeof value === 'string' ? tidy(value).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase() : '';
const sectors = Object.freeze(entries.map(([id, label, scope = 'company']) => Object.freeze({ id, label, scope })));
const byKey = new Map(sectors.map((sector) => [sectorKey(sector.label), sector]));
const cleanSector = (value) => typeof value === 'string' && !/[\p{Cc}\p{Cf}]/u.test(value) ? tidy(value) : '';
const reservedSector = (value) => sectorKey(value) === 'no labora';

function isSectorInput(value, min = 1) {
  const label = cleanSector(value);
  return label.length >= min && label.length <= 80 && /[\p{L}\p{N}]/u.test(label) && !reservedSector(label);
}

function companySectorLabel(value) {
  const label = cleanSector(value);
  const known = byKey.get(sectorKey(label));
  return known?.scope === 'company' ? known.label : label;
}

function sectorFacet(value) {
  const label = cleanSector(value);
  const key = sectorKey(label);
  return key && !reservedSector(label) ? { key, label: byKey.get(key)?.label ?? label } : null;
}

const isKnownSector = (value) => byKey.has(sectorKey(value));

function listCompanySectors(_req, res) {
  return res.json({ success: true, data: { version: 1, sectors } });
}

module.exports = { sectors, sectorKey, isSectorInput, companySectorLabel, sectorFacet, isKnownSector, reservedSector, listCompanySectors };
