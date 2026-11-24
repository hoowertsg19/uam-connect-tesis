'use strict';

const LANGUAGE_LABELS = Object.freeze({
  SPANISH: 'Español',
  ENGLISH: 'Inglés',
  FRENCH: 'Francés',
  PORTUGUESE: 'Portugués',
  MANDARIN: 'Mandarín',
});

const LEVEL_LABELS = Object.freeze({
  BASIC: 'Básico',
  INTERMEDIATE: 'Intermedio',
  ADVANCED: 'Avanzado',
  NATIVE: 'Nativo',
});

const LANGUAGE_KEYWORDS = Object.freeze({
  SPANISH: [
    'idioma espanol',
    'espanol requerido',
    'dominio de espanol',
    'espanol avanzado',
    'espanol nativo',
    'spanish',
  ],
  ENGLISH: ['ingles', 'english'],
  FRENCH: ['frances', 'french'],
  PORTUGUESE: ['portugues', 'portuguese'],
  MANDARIN: ['mandarin', 'chino mandarin'],
});

const MAX_STUDENT_LANGUAGES = 5;

const getAllowedLanguageCodes = () => Object.keys(LANGUAGE_LABELS);
const getAllowedLanguageLevels = () => Object.keys(LEVEL_LABELS);

const validationError = (message) => {
  const error = new Error(message);
  error.statusCode = 400;
  return error;
};

const readCode = (value) => {
  if (typeof value !== 'string') return '';
  return value.trim().toUpperCase();
};

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const hasKeyword = (normalizedText, keyword) => {
  const pattern = new RegExp(`(^|[^a-z0-9])${escapeRegExp(keyword)}($|[^a-z0-9])`, 'u');
  return pattern.test(normalizedText);
};

const extractValidLanguageCodes = (languages) => {
  if (!Array.isArray(languages)) return [];

  const seen = new Set();
  const codes = [];

  for (const item of languages) {
    const code = typeof item === 'string'
      ? readCode(item)
      : item && typeof item === 'object' && !Array.isArray(item)
        ? readCode(item.language)
        : '';

    if (!LANGUAGE_LABELS[code] || seen.has(code)) continue;
    seen.add(code);
    codes.push(code);
  }

  return codes;
};

const getLanguageKeywords = (languageCode) => {
  const code = readCode(languageCode);
  return LANGUAGE_KEYWORDS[code] ? [...LANGUAGE_KEYWORDS[code]] : [];
};

const languageMatchesJobText = (languageCode, normalizedJobText) => {
  if (typeof normalizedJobText !== 'string' || !normalizedJobText.trim()) {
    return false;
  }

  return getLanguageKeywords(languageCode).some((keyword) => (
    hasKeyword(normalizedJobText, keyword)
  ));
};

const findMatchedStudentLanguages = (studentLanguages, normalizedJobText) => (
  extractValidLanguageCodes(studentLanguages).filter((languageCode) => (
    languageMatchesJobText(languageCode, normalizedJobText)
  ))
);

const normalizeStudentLanguages = (input) => {
  if (!Array.isArray(input)) {
    throw validationError('El formato de idiomas no es válido.');
  }

  if (input.length > MAX_STUDENT_LANGUAGES) {
    throw validationError('Solo puedes seleccionar hasta 5 idiomas.');
  }

  const seen = new Set();
  const normalized = [];

  for (const item of input) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw validationError('El formato de idiomas no es válido.');
    }

    const language = readCode(item.language);
    const level = readCode(item.level);

    if (!language || !level) {
      throw validationError('El formato de idiomas no es válido.');
    }
    if (!LANGUAGE_LABELS[language]) {
      throw validationError('Idioma no válido.');
    }
    if (!LEVEL_LABELS[level]) {
      throw validationError('Nivel de idioma no válido.');
    }
    if (seen.has(language)) continue;

    seen.add(language);
    normalized.push({ language, level });
  }

  return normalized;
};

const formatStudentLanguages = (value) => {
  if (!Array.isArray(value)) return [];

  const seen = new Set();
  const formatted = [];

  for (const item of value) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;

    const language = readCode(item.language);
    const level = readCode(item.level);

    if (!LANGUAGE_LABELS[language] || !LEVEL_LABELS[level] || seen.has(language)) {
      continue;
    }

    seen.add(language);
    formatted.push({
      language,
      label: LANGUAGE_LABELS[language],
      level,
      levelLabel: LEVEL_LABELS[level],
    });
  }

  return formatted;
};

module.exports = {
  extractValidLanguageCodes,
  findMatchedStudentLanguages,
  formatStudentLanguages,
  getAllowedLanguageCodes,
  getAllowedLanguageLevels,
  getLanguageKeywords,
  languageMatchesJobText,
  normalizeStudentLanguages,
};
