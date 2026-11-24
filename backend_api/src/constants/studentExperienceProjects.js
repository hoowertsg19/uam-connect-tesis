'use strict';

const ALLOWED_STUDENT_EXPERIENCE_PROJECT_TYPES = new Set([
  'ACADEMIC_PROJECT',
  'INTERNSHIP',
  'VOLUNTEERING',
  'PRACTICE',
  'RESEARCH',
  'WORK',
  'OTHER',
]);

const STUDENT_EXPERIENCE_PROJECT_ORDER_BY = [
  { sortOrder: 'asc' },
  { startDate: 'desc' },
];

const formatStudentExperienceProject = (item) => ({
  id: item.id,
  type: item.type,
  title: item.title,
  organization: item.organization,
  startDate: item.startDate,
  endDate: item.endDate,
  isCurrent: item.isCurrent,
  description: item.description,
  skills: item.skills || [],
  projectUrl: item.projectUrl,
  location: item.location,
  sortOrder: item.sortOrder,
  createdAt: item.createdAt,
  updatedAt: item.updatedAt,
});

const readText = (payload, field, label, maxLength, required = false) => {
  const value = payload[field];
  if (value === undefined || value === null) {
    if (required) return { error: `${label} es requerido.` };
    return { value: null };
  }

  if (typeof value !== 'string') return { error: `${label} debe ser texto.` };

  const trimmed = value.trim();
  if (!trimmed) {
    if (required) return { error: `${label} es requerido.` };
    return { value: null };
  }

  if (trimmed.length > maxLength) {
    return { error: `${label} no debe superar ${maxLength} caracteres.` };
  }

  return { value: trimmed };
};

const readDate = (payload, field, label, required = false) => {
  const value = payload[field];
  if (value === undefined || value === null || value === '') {
    if (required) return { error: `${label} es requerida.` };
    return { value: null };
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return { error: `${label} no es valida.` };
  return { value: date };
};

const readBoolean = (value) => value === true || value === 'true';

const readSkills = (payload) => {
  const value = payload.skills;
  if (value === undefined || value === null || value === '') return { value: [] };

  let source = value;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return { value: [] };
    try {
      const parsed = JSON.parse(trimmed);
      source = parsed;
    } catch (_) {
      source = trimmed.split(',');
    }
  }

  if (!Array.isArray(source)) return { error: 'Las habilidades deben enviarse como lista.' };

  const seen = new Set();
  const skills = [];
  for (const rawSkill of source) {
    const skill = typeof rawSkill === 'string' ? rawSkill.trim() : String(rawSkill).trim();
    if (!skill) continue;
    if (skill.length > 40) return { error: 'Cada habilidad no debe superar 40 caracteres.' };
    const key = skill.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    skills.push(skill);
  }

  if (skills.length > 12) return { error: 'No puedes agregar mas de 12 habilidades.' };
  return { value: skills };
};

const readProjectUrl = (payload) => {
  const result = readText(payload, 'projectUrl', 'El enlace', 500, false);
  if (result.error || !result.value) return result;

  try {
    const url = new URL(result.value);
    if (!['http:', 'https:'].includes(url.protocol)) {
      return { error: 'El enlace debe iniciar con http:// o https://.' };
    }
  } catch (_) {
    return { error: 'El enlace del proyecto no es valido.' };
  }

  return result;
};

const readSortOrder = (payload) => {
  const value = payload.sortOrder;
  if (value === undefined || value === null || value === '') return { value: undefined };

  const sortOrder = Number(value);
  if (!Number.isInteger(sortOrder)) return { error: 'El orden debe ser un numero entero.' };
  return { value: sortOrder };
};

const validateStudentExperienceProjectPayload = (payload = {}) => {
  const type = readText(payload, 'type', 'El tipo', 40, true);
  if (type.error) return { error: type.error };
  const normalizedType = type.value.toUpperCase();
  if (!ALLOWED_STUDENT_EXPERIENCE_PROJECT_TYPES.has(normalizedType)) {
    return { error: 'El tipo de experiencia o proyecto no es valido.' };
  }

  const title = readText(payload, 'title', 'El titulo', 120, true);
  if (title.error) return { error: title.error };

  const organization = readText(payload, 'organization', 'La organizacion o institucion', 120, true);
  if (organization.error) return { error: organization.error };

  const startDate = readDate(payload, 'startDate', 'La fecha de inicio', true);
  if (startDate.error) return { error: startDate.error };

  const isCurrent = readBoolean(payload.isCurrent);
  const endDate = isCurrent ? { value: null } : readDate(payload, 'endDate', 'La fecha de finalizacion', false);
  if (endDate.error) return { error: endDate.error };

  if (endDate.value && startDate.value > endDate.value) {
    return { error: 'La fecha de inicio no puede ser posterior a la fecha de finalizacion.' };
  }

  const description = readText(payload, 'description', 'La descripcion', 1000, true);
  if (description.error) return { error: description.error };

  const skills = readSkills(payload);
  if (skills.error) return { error: skills.error };

  const projectUrl = readProjectUrl(payload);
  if (projectUrl.error) return { error: projectUrl.error };

  const location = readText(payload, 'location', 'La ubicacion o modalidad', 120, false);
  if (location.error) return { error: location.error };

  const sortOrder = readSortOrder(payload);
  if (sortOrder.error) return { error: sortOrder.error };

  return {
    data: {
      type: normalizedType,
      title: title.value,
      organization: organization.value,
      startDate: startDate.value,
      endDate: endDate.value,
      isCurrent,
      description: description.value,
      skills: skills.value,
      projectUrl: projectUrl.value,
      location: location.value,
      sortOrder: sortOrder.value,
    },
  };
};

module.exports = {
  STUDENT_EXPERIENCE_PROJECT_ORDER_BY,
  formatStudentExperienceProject,
  validateStudentExperienceProjectPayload,
};
