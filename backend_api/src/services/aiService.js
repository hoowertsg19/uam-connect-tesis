'use strict';

const { findMatchedStudentLanguages } = require('../constants/studentLanguages');

class AiServiceError extends Error {
  constructor(message, statusCode = 502) {
    super(message);
    this.name = 'AiServiceError';
    this.statusCode = statusCode;
  }
}

const DEFAULT_PROVIDER = 'ollama';
const DEFAULT_OLLAMA_ENDPOINT = 'http://localhost:11434/api/generate';
const DEFAULT_OLLAMA_MODEL = 'deepseek-v3.1:671b-cloud';
const DEFAULT_GEMINI_MODEL = 'gemini-3.8-flash';
const LANGUAGE_MATCH_BOOST = 8;
const LANGUAGE_MATCH_REASON = 'Coincide con tus idiomas';

const ENHANCEMENT_SYSTEM_INSTRUCTION = [
  'Eres un asistente senior de reclutamiento para UAM Connect.',
  'Redacta solo el contenido solicitado, sin introducciones, saludos ni explicaciones.',
  'Cuando mejores una descripcion, responde unicamente en Markdown limpio y profesional.',
  'No uses bloques de codigo ni texto conversacional.',
].join(' ');

const TAG_SYSTEM_INSTRUCTION = [
  'Eres un extractor de etiquetas tecnicas para vacantes de UAM Connect.',
  'Devuelve solo una lista simple separada por comas.',
  'No agregues numeracion, viñetas, explicaciones ni texto extra.',
].join(' ');

const PRESENTATION_SYSTEM_INSTRUCTION = [
  'Eres un editor profesional de vacantes.',
  'Reorganiza y da formato visual al texto sin cambiar la idea principal.',
  'Responde unicamente en Markdown limpio y conserva la estructura existente cuando ya sea clara.',
  'Si el texto ya tiene secciones o viñetas, no dupliques ni multipliques viñetas.',
  'Usa negritas solo en puntos estrategicos y frases cortas; evita negritas repetitivas o extensas.',
  'No uses cursivas ni combinaciones de asteriscos malformadas como ***texto*** o ****texto****.',
  'No agregues emojis salvo que ya existan en el texto original, y en ese caso mantenlos minimos.',
  'No agregues un titulo principal de la vacante ni encabezados de titulo al inicio.',
  'No inventes requisitos, beneficios ni condiciones que no aparezcan en el texto original.',
  'No uses bloques de codigo ni texto conversacional.',
].join(' ');

let cachedGeminiModule = null;

const GEMINI_MAX_ATTEMPTS = 3;
const GEMINI_TRANSIENT_STATUS_CODES = new Set([429, 500, 502, 503, 504]);

const sanitizeInputText = (text) => {
  if (typeof text !== 'string') return '';
  return text.trim();
};

const buildEnhancementPrompt = (text) => {
  return [
    'Mejora la siguiente descripcion de vacante para una publicacion profesional.',
    'Mantén el contenido en espanol, usa Markdown limpio y conserva solo la informacion presente o claramente deducible.',
    'Puedes reorganizar en secciones como resumen, responsabilidades, requisitos y beneficios, pero no inventes datos.',
    '',
    'Texto original:',
    text,
  ].join('\n');
};

const buildTagExtractionPrompt = (text) => {
  return [
    'Extrae de la siguiente descripcion todos los requisitos tecnicos, funcionales y de perfil que sean claramente identificables para una vacante.',
    'Usa solo etiquetas breves y concretas, separadas por comas.',
    'No limites artificialmente la cantidad de etiquetas; incluye todas las relevantes sin repetir.',
    'Si detectas 16 requisitos distintos, devuelve los 16; no fusiones requisitos diferentes en una sola etiqueta.',
    'No incluyas explicaciones ni frases adicionales.',
    '',
    'Descripcion:',
    text,
  ].join('\n');
};

const buildPresentationPrompt = (text) => {
  return [
    'Mejora la presentacion visual de la siguiente descripcion de vacante sin cambiar su fondo o intencion.',
    'Mantén el contenido en espanol y usa Markdown con estructura legible.',
    'Prioriza secciones claras como Perfil del puesto, Responsabilidades y Requisitos.',
    'No agregues titulo de vacante al inicio (el titulo se gestiona fuera de este campo).',
    'Si el texto original ya viene organizado con secciones o viñetas, solo refina legibilidad sin añadir listas extras.',
    'Evita el exceso de viñetas y no agregues emojis innecesarios.',
    'Aplica negrita solo en puntos estrategicos y frases cortas (maximo una por viñeta o parrafo breve).',
    'No uses cursiva ni patrones de asteriscos malformados (*** o ****).',
    'No inventes datos nuevos.',
    '',
    'Texto original:',
    text,
  ].join('\n');
};

const buildCompatibilityPrompt = ({ jobText, studentSkills, studentMajor }) => {
  return [
    'Evalua compatibilidad laboral para UAM Connect.',
    'Responde solo JSON valido con esta forma exacta:',
    '{"score":85,"reasons":["motivo breve"],"matchedSkills":["skill"],"missingSkills":["skill"]}',
    'score debe ser un entero entre 1 y 100.',
    'No inventes datos fuera del texto y las habilidades dadas.',
    '',
    `Carrera del estudiante: ${studentMajor || 'No especificada'}`,
    `Habilidades del estudiante: ${(studentSkills || []).join(', ') || 'No especificadas'}`,
    '',
    'Texto de la vacante:',
    jobText,
  ].join('\n');
};

const postJson = async (url, payload, timeoutMs = 30000, extraHeaders = {}) => {
  if (typeof fetch !== 'function') {
    throw new AiServiceError('Fetch no esta disponible en este runtime de Node.js.', 500);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...extraHeaders,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    if (!response.ok) {
      await response.body?.cancel();
      throw new AiServiceError(
        `El proveedor de IA respondio con estado ${response.status}.`,
        502,
      );
    }

    return await response.json();
  } catch (error) {
    if (error.name === 'AbortError') {
      throw new AiServiceError('Timeout al consultar el proveedor de IA.', 504);
    }
    if (error instanceof AiServiceError) {
      throw error;
    }
    throw new AiServiceError('No se pudo completar la conexión con el proveedor de IA.', 502);
  } finally {
    clearTimeout(timer);
  }
};

const cleanEnhancedText = (text) => {
  if (typeof text !== 'string') return '';
  const trimmed = text.trim();

  if (!trimmed) {
    return '';
  }

  const fencedMatch = trimmed.match(/^```(?:md|markdown)?\s*\n([\s\S]*?)\n```$/i);
  if (fencedMatch) {
    return stripAssistantPreamble(fencedMatch[1].trim());
  }

  return stripAssistantPreamble(
    trimmed
      .replace(/^```(?:md|markdown)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim(),
  );
};

const sanitizePresentationMarkdown = (text) => {
  if (typeof text !== 'string') return '';

  return text
    .split(/\r?\n/)
    .map((rawLine) => {
      let line = rawLine;

      // Collapse malformed emphasis markers like ****texto**** to **texto**.
      line = line.replace(/\*{4,}/g, '**');

      // Remove orphan emphasis markers that break list items.
      line = line.replace(/(^|\s)\*{3,}\s+/g, '$1');
      line = line.replace(/\s+\*{3,}(\s|$)/g, '$1');

      // Normalize bullets without introducing additional list items.
      line = line.replace(/^\s*[•*]\s+/, '- ');

      return line.trimEnd();
    })
    .join('\n')
    .trim();
};

const normalizeForPreambleDetection = (value) => {
  if (typeof value !== 'string') return '';
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
};

const looksLikeAssistantPreamble = (value) => {
  const normalized = normalizeForPreambleDetection(value);
  if (!normalized) return false;

  const startsLikePreamble =
    normalized.startsWith('aqui tienes') ||
    normalized.startsWith('a continuacion') ||
    normalized.startsWith('te comparto') ||
    normalized.startsWith('te presento') ||
    normalized.startsWith('esta es') ||
    normalized.startsWith('he mejorado') ||
    normalized.startsWith('claro') ||
    normalized.startsWith('version optimizada');

  if (!startsLikePreamble) return false;

  return (
    normalized.includes('version optimizada') ||
    normalized.includes('publicacion profesional') ||
    normalized.includes('sin anadir informacion') ||
    normalized.includes('sin agregar informacion') ||
    normalized.includes('mejorando la redaccion') ||
    normalized.includes('estructura')
  );
};

const stripAssistantPreamble = (text) => {
  if (typeof text !== 'string' || text.trim().length === 0) {
    return typeof text === 'string' ? text.trim() : '';
  }

  const lines = text.split(/\r?\n/);
  let cursor = 0;

  while (cursor < lines.length && lines[cursor].trim().length === 0) {
    cursor += 1;
  }

  const paragraphStart = cursor;
  while (cursor < lines.length && lines[cursor].trim().length > 0) {
    cursor += 1;
  }

  const firstParagraph = lines.slice(paragraphStart, cursor).join(' ').trim();
  if (!looksLikeAssistantPreamble(firstParagraph)) {
    return text.trim();
  }

  while (cursor < lines.length && lines[cursor].trim().length === 0) {
    cursor += 1;
  }

  while (cursor < lines.length && /^[-*_]{3,}$/.test(lines[cursor].trim())) {
    cursor += 1;
  }

  while (cursor < lines.length && lines[cursor].trim().length === 0) {
    cursor += 1;
  }

  const cleaned = lines.slice(cursor).join('\n').trim();
  return cleaned || text.trim();
};

const normalizeForSemanticComparison = (text) => {
  if (typeof text !== 'string') return '';

  return text
    .replace(/[`*_>#~\-|\[\]()]/g, ' ')
    .replace(/\p{Extended_Pictographic}/gu, ' ')
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

const preservesOriginalContent = (original, formatted) => {
  const base = normalizeForSemanticComparison(original);
  const candidate = normalizeForSemanticComparison(formatted);

  if (!base || !candidate) {
    return false;
  }

  return base === candidate;
};

const applySafeVisualFormatting = (text) => {
  const cleaned = sanitizeInputText(text);
  if (!cleaned) return '';

  const baseLines = cleaned
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  const formatted = baseLines.map((line) => {
    const normalizedLine = line.replace(/^\s*[•*]\s+/, '- ').trim();

    if (!normalizedLine) {
      return '';
    }

    if (
      normalizedLine.startsWith('- ') ||
      normalizedLine.startsWith('#') ||
      (/^\*\*[^*].*[^*]\*\*$/.test(normalizedLine))
    ) {
      return normalizedLine;
    }

    const headingCandidate = normalizedLine.replace(/[:.]$/, '');
    const headingWords = headingCandidate.split(/\s+/).filter(Boolean).length;
    const looksLikeHeading =
      headingWords > 0 &&
      headingWords <= 6 &&
      !/[.!?]/.test(headingCandidate);

    if (looksLikeHeading) {
      return `**${headingCandidate}**`;
    }

    return normalizedLine;
  }).filter(Boolean).join('\n');

  return sanitizePresentationMarkdown(formatted);
};

const cleanTagValue = (value) => {
  if (typeof value !== 'string') {
    return '';
  }

  return value
    .trim()
    .replace(/\*{1,}/g, '')
    .replace(/^#+\s*/, '')
    .replace(/^[-*•\d.\s]+/, '')
    .replace(/^perfil del puesto:?$/i, '')
    .replace(/^sobre el puesto:?$/i, '')
    .replace(/^resumen:?$/i, '')
    .replace(/^responsabilidades:?$/i, '')
    .replace(/^requisitos:?$/i, '')
    .replace(/^educaci[oó]n:?$/i, '')
    .replace(/^habilidades t[eé]cnicas:?$/i, '')
    .replace(/[;]+$/g, '')
    .trim();
};

const extractTagsFromResponse = (text) => {
  if (typeof text !== 'string') {
    return [];
  }

  const normalizedText = text
    .replace(/\r/g, '\n')
    .replace(/[\n|]/g, ',')
    .replace(/\s{2,}/g, ' ');

  const tags = normalizedText
    .split(',')
    .map((tag) => cleanTagValue(tag))
    .filter((tag) => tag.length > 0);

  return [...new Set(tags)];
};

const readResponseText = (response) => {
  if (typeof response?.text === 'string') {
    return response.text;
  }

  if (typeof response?.text === 'function') {
    return response.text();
  }

  return '';
};

const getGeminiClient = async (apiKey) => {
  if (!cachedGeminiModule) {
    cachedGeminiModule = await import('@google/genai');
  }

  const { GoogleGenAI } = cachedGeminiModule;
  return new GoogleGenAI({ apiKey });
};

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const tryParseJson = (value) => {
  if (typeof value !== 'string') {
    return null;
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }

  try {
    return JSON.parse(trimmed);
  } catch (_) {
    const firstBrace = trimmed.indexOf('{');
    const lastBrace = trimmed.lastIndexOf('}');
    if (firstBrace === -1 || lastBrace === -1 || firstBrace >= lastBrace) {
      return null;
    }

    try {
      return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1));
    } catch (_) {
      return null;
    }
  }
};

const clampScore = (value) => {
  const score = Number.parseInt(value, 10);
  if (!Number.isInteger(score)) return null;
  return Math.max(1, Math.min(100, score));
};

const normalizeToken = (value) => {
  if (typeof value !== 'string') return '';
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[^\p{L}\p{N}\s.+#-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

const toUniqueStringList = (value) => {
  if (!Array.isArray(value)) return [];
  const result = [];
  const seen = new Set();

  for (const item of value) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    const key = normalizeToken(trimmed);
    if (!trimmed || !key || seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }

  return result;
};

const addCompatibilityReason = (reasons, reason) => {
  const cleanReasons = toUniqueStringList(reasons);
  const reasonKey = normalizeToken(reason);

  if (cleanReasons.some((item) => normalizeToken(item) === reasonKey)) {
    return cleanReasons.slice(0, 3);
  }

  if (cleanReasons.length >= 3) {
    return [...cleanReasons.slice(0, 2), reason];
  }

  return [...cleanReasons, reason].slice(0, 3);
};

const applyLanguageBoost = (compatibility, payload = {}) => {
  const matchedLanguages = findMatchedStudentLanguages(
    payload.studentLanguages,
    normalizeToken(payload.jobText),
  );

  if (matchedLanguages.length === 0) return compatibility;

  const score = Number.parseInt(compatibility?.score, 10);
  const currentScore = Number.isInteger(score) ? score : 1;

  return {
    ...compatibility,
    score: Math.max(1, Math.min(100, currentScore + LANGUAGE_MATCH_BOOST)),
    reasons: addCompatibilityReason(compatibility?.reasons, LANGUAGE_MATCH_REASON),
  };
};

const deterministicCompatibility = ({
  jobTitle = '',
  jobLocation = '',
  jobText,
  jobRequirementsText = '',
  studentSkills = [],
  studentMajor = '',
  jobTargetCareers = [],
  jobModality = '',
  preferredModalities = [],
  preferredTracks = [],
  preferredCity = '',
}) => {
  const normalizedJobText = normalizeToken(jobText);
  const normalizedJobTitle = normalizeToken(jobTitle);
  const normalizedMajor = normalizeToken(studentMajor);
  const normalizedCareers = toUniqueStringList(jobTargetCareers).map(normalizeToken);
  const normalizedSkills = toUniqueStringList(studentSkills).map((skill) => ({
    raw: skill,
    key: normalizeToken(skill),
  })).filter((skill) => skill.key.length > 0);
  const normalizedPreferredModalities = toUniqueStringList(preferredModalities).map(normalizeToken);
  const normalizedPreferredTracks = toUniqueStringList(preferredTracks).map(normalizeToken);
  const normalizedPreferredCity = normalizeToken(preferredCity);
  const normalizedJobModality = normalizeToken(jobModality);

  let score = 28;
  const reasons = [];
  const missingSkills = [];

  const majorMatches = normalizedMajor && normalizedCareers.some((career) => (
    career.includes(normalizedMajor) || normalizedMajor.includes(career)
  ));

  if (majorMatches) {
    score += 28;
    reasons.push('Coincide con tu carrera objetivo');
  } else if (normalizedCareers.length === 0) {
    score += 8;
  }

  const matchedSkills = normalizedSkills.filter((skill) => normalizedJobText.includes(skill.key));
  if (matchedSkills.length > 0) {
    score += Math.min(30, matchedSkills.length * 8);
    reasons.push(`Coincide con ${matchedSkills.length} habilidad(es) de tu perfil`);
  }

  if (normalizedJobModality && normalizedPreferredModalities.includes(normalizedJobModality)) {
    score += 12;
    reasons.push('Respeta tu modalidad preferida');
  }

  const trackMatches = normalizedPreferredTracks.some((track) => normalizedJobText.includes(track));
  if (trackMatches) {
    score += 10;
    reasons.push('Se alinea con el tipo de oportunidad que buscas');
  }

  if (normalizedPreferredCity && normalizeToken(jobLocation).includes(normalizedPreferredCity)) {
    score += 8;
    reasons.push('Coincide con tu ciudad preferida');
  }

  const likelyMissingSource = cleanShortText(jobRequirementsText) || jobText;
  const likelyMissing = extractTagsFromResponse(likelyMissingSource)
    .map((tag) => ({ raw: tag, key: normalizeToken(tag) }))
    .filter((tag) => tag.key.length > 2)
    .filter((tag) => tag.key !== normalizedJobTitle)
    .filter((tag) => tag.raw.length <= 42)
    .filter((tag) => !FACTOR_STOP_KEYS.has(tag.key))
    .filter((tag) => !normalizedSkills.some((skill) => tag.key.includes(skill.key) || skill.key.includes(tag.key)))
    .slice(0, 3)
    .map((tag) => tag.raw);

  missingSkills.push(...likelyMissing);

  if (reasons.length === 0) {
    reasons.push('Oferta disponible para explorar');
  }

  return {
    score: Math.max(1, Math.min(100, score)),
    reasons: reasons.slice(0, 3),
    matchedSkills: matchedSkills.map((skill) => skill.raw).slice(0, 4),
    missingSkills: [...new Set(missingSkills)].slice(0, 3),
    source: 'deterministic',
  };
};

const parseCompatibilityResponse = (value) => {
  const parsed = tryParseJson(value);
  if (!parsed || typeof parsed !== 'object') return null;

  const score = clampScore(parsed.score);
  if (score == null) return null;

  return {
    score,
    reasons: toUniqueStringList(parsed.reasons).slice(0, 3),
    matchedSkills: toUniqueStringList(parsed.matchedSkills).slice(0, 4),
    missingSkills: toUniqueStringList(parsed.missingSkills).slice(0, 3),
    source: 'ai',
  };
};

const parseGeminiErrorDetails = (error) => {
  let statusCode = null;
  let statusText = '';
  let message = '';

  const directStatus = Number(error?.status || error?.code || error?.response?.status);
  if (Number.isInteger(directStatus)) {
    statusCode = directStatus;
  }

  if (typeof error?.message === 'string' && error.message.trim()) {
    message = error.message.trim();
  }

  const parsed = tryParseJson(error?.message);
  const payload = parsed && typeof parsed === 'object'
    ? (parsed.error && typeof parsed.error === 'object' ? parsed.error : parsed)
    : null;

  if (payload) {
    const payloadCode = Number(payload.code);
    if (Number.isInteger(payloadCode)) {
      statusCode = payloadCode;
    }

    if (typeof payload.status === 'string') {
      statusText = payload.status.trim().toUpperCase();
    }

    if (typeof payload.message === 'string' && payload.message.trim()) {
      message = payload.message.trim();
    }
  }

  return {
    statusCode,
    statusText,
    message,
  };
};

const isGeminiTransientError = (details) => {
  if (details?.statusCode != null && GEMINI_TRANSIENT_STATUS_CODES.has(details.statusCode)) {
    return true;
  }

  if (details?.statusText === 'UNAVAILABLE' || details?.statusText === 'RESOURCE_EXHAUSTED') {
    return true;
  }

  const msg = (details?.message || '').toLowerCase();
  return msg.includes('high demand') ||
    msg.includes('try again later') ||
    msg.includes('temporarily') ||
    msg.includes('unavailable') ||
    msg.includes('resource exhausted');
};

const isEmptyAiResult = (value) => {
  if (typeof value === 'string') {
    return value.trim().length === 0;
  }

  if (Array.isArray(value)) {
    return value.length === 0;
  }

  return value == null;
};

const fallbackToOllama = async ({ actionLabel, ollamaRunner }) => {
  try {
    return await ollamaRunner();
  } catch (fallbackError) {
    throw new AiServiceError(
      `Gemini no pudo ${actionLabel} y Ollama tampoco respondió.`,
      fallbackError instanceof AiServiceError ? fallbackError.statusCode : 502,
    );
  }
};

const runWithOllamaFallback = async ({
  actionLabel,
  geminiRunner,
  ollamaRunner,
}) => {
  try {
    const geminiResult = await geminiRunner();
    if (isEmptyAiResult(geminiResult)) {
      throw new AiServiceError(`Gemini no devolvio un resultado util para ${actionLabel}.`, 502);
    }

    return geminiResult;
  } catch (error) {
    if (!(error instanceof AiServiceError)) {
      throw error;
    }

    if (error.statusCode < 500) {
      throw error;
    }

    // El proveedor alternativo se puede desactivar para respetar la selección del proyecto.
    if (String(process.env.AI_OLLAMA_FALLBACK_ENABLED || '').toLowerCase() === 'false') {
      throw error;
    }

    return fallbackToOllama({
      actionLabel,
      ollamaRunner,
    });
  }
};

const generateGeminiContentWithRetry = async ({
  apiKey,
  model,
  prompt,
  systemInstruction,
  temperature,
  actionLabel,
}) => {
  let ai;
  try {
    ai = await getGeminiClient(apiKey);
  } catch {
    throw new AiServiceError('No se pudo inicializar el cliente de Gemini.', 502);
  }

  for (let attempt = 1; attempt <= GEMINI_MAX_ATTEMPTS; attempt += 1) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction,
          temperature,
        },
      });

      return response;
    } catch (error) {
      const details = parseGeminiErrorDetails(error);
      const isTransient = isGeminiTransientError(details);
      const hasMoreAttempts = attempt < GEMINI_MAX_ATTEMPTS;

      if (isTransient && hasMoreAttempts) {
        const backoffMs = attempt * 450;
        await delay(backoffMs);
        continue;
      }

      if (isTransient) {
        throw new AiServiceError(
          `Gemini esta temporalmente saturado para ${actionLabel}. Intenta nuevamente en unos segundos.`,
          503,
        );
      }

      throw new AiServiceError(`Error al consultar Gemini para ${actionLabel}.`, 502);
    }
  }

  throw new AiServiceError(`No se pudo completar la solicitud a Gemini para ${actionLabel}.`, 503);
};

const enhanceWithOllama = async (text) => {
  const endpoint = process.env.OLLAMA_ENDPOINT || DEFAULT_OLLAMA_ENDPOINT;
  const model = process.env.OLLAMA_MODEL || DEFAULT_OLLAMA_MODEL;
  const prompt = buildEnhancementPrompt(text);

  const payload = {
    model,
    prompt,
    stream: false,
    options: {
      temperature: 0.4,
    },
  };

  const data = await postJson(endpoint, payload, 45000);
  const enhanced = cleanEnhancedText(data.response);

  if (!enhanced) {
    throw new AiServiceError('Ollama no devolvio un texto util para mejorar la descripcion.', 502);
  }

  return enhanced;
};

const extractTagsWithOllama = async (text) => {
  const endpoint = process.env.OLLAMA_ENDPOINT || DEFAULT_OLLAMA_ENDPOINT;
  const model = process.env.OLLAMA_MODEL || DEFAULT_OLLAMA_MODEL;
  const prompt = buildTagExtractionPrompt(text);

  const payload = {
    model,
    prompt,
    stream: false,
    options: {
      temperature: 0.2,
    },
  };

  const data = await postJson(endpoint, payload, 45000);
  return extractTagsFromResponse(data.response);
};

const enhanceWithGemini = async (text) => {
  const apiKey = process.env.GEMINI_API_KEY || process.env.AI_API_KEY;
  if (!apiKey) {
    throw new AiServiceError('GEMINI_API_KEY no esta configurada para el proveedor gemini.', 500);
  }

  const model = process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL;
  const prompt = buildEnhancementPrompt(text);
  const response = await generateGeminiContentWithRetry({
    apiKey,
    model,
    prompt,
    systemInstruction: ENHANCEMENT_SYSTEM_INSTRUCTION,
    temperature: 0.4,
    actionLabel: 'mejorar descripcion',
  });

  const enhanced = cleanEnhancedText(readResponseText(response));

  if (!enhanced) {
    throw new AiServiceError('Gemini no devolvio un texto util para mejorar la descripcion.', 502);
  }

  return enhanced;
};

const extractTagsWithGemini = async (text) => {
  const apiKey = process.env.GEMINI_API_KEY || process.env.AI_API_KEY;
  if (!apiKey) {
    throw new AiServiceError('GEMINI_API_KEY no esta configurada para el proveedor gemini.', 500);
  }

  const model = process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL;
  const prompt = buildTagExtractionPrompt(text);
  const response = await generateGeminiContentWithRetry({
    apiKey,
    model,
    prompt,
    systemInstruction: TAG_SYSTEM_INSTRUCTION,
    temperature: 0.2,
    actionLabel: 'etiquetas',
  });

  return extractTagsFromResponse(readResponseText(response));
};

const formatPresentationWithOllama = async (text) => {
  const endpoint = process.env.OLLAMA_ENDPOINT || DEFAULT_OLLAMA_ENDPOINT;
  const model = process.env.OLLAMA_MODEL || DEFAULT_OLLAMA_MODEL;
  const prompt = buildPresentationPrompt(text);

  const payload = {
    model,
    prompt,
    stream: false,
    options: {
      temperature: 0.25,
    },
  };

  const data = await postJson(endpoint, payload, 45000);
  const formatted = sanitizePresentationMarkdown(cleanEnhancedText(data.response));

  if (!formatted) {
    throw new AiServiceError('Ollama no devolvio un texto util para formatear la descripcion.', 502);
  }

  if (!preservesOriginalContent(text, formatted)) {
    return applySafeVisualFormatting(text);
  }

  return formatted;
};

const formatPresentationWithGemini = async (text) => {
  const apiKey = process.env.GEMINI_API_KEY || process.env.AI_API_KEY;
  if (!apiKey) {
    throw new AiServiceError('GEMINI_API_KEY no esta configurada para el proveedor gemini.', 500);
  }

  const model = process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL;
  const prompt = buildPresentationPrompt(text);

  const response = await generateGeminiContentWithRetry({
    apiKey,
    model,
    prompt,
    systemInstruction: PRESENTATION_SYSTEM_INSTRUCTION,
    temperature: 0.25,
    actionLabel: 'formato',
  });

  const formatted = sanitizePresentationMarkdown(cleanEnhancedText(readResponseText(response)));

  if (!formatted) {
    throw new AiServiceError('Gemini no devolvio un texto util para formatear la descripcion.', 502);
  }

  if (!preservesOriginalContent(text, formatted)) {
    return applySafeVisualFormatting(text);
  }

  return formatted;
};

const externalAiEnabled = () => String(process.env.AI_EXTERNAL_ENABLED || '').toLowerCase() === 'true';

const extractSuggestedTags = async (text) => {
  const inputText = sanitizeInputText(text);
  if (!inputText) {
    throw new AiServiceError('El texto para extraer etiquetas es obligatorio.', 400);
  }

  if (!externalAiEnabled()) return [];

  const provider = (process.env.AI_PROVIDER || DEFAULT_PROVIDER).toLowerCase();

  if (provider === 'ollama') {
    return extractTagsWithOllama(inputText);
  }

  if (provider === 'gemini') {
    return runWithOllamaFallback({
      actionLabel: 'extraer etiquetas',
      geminiRunner: () => extractTagsWithGemini(inputText),
      ollamaRunner: () => extractTagsWithOllama(inputText),
    });
  }

  throw new AiServiceError(
    `Proveedor de IA no soportado: ${provider}. Usa AI_PROVIDER=ollama o AI_PROVIDER=gemini.`,
    400,
  );
};

const enhanceJobDescription = async (text) => {
  const inputText = sanitizeInputText(text);
  if (!inputText) {
    throw new AiServiceError('El texto para mejorar es obligatorio.', 400);
  }

  if (!externalAiEnabled()) return { enhancedDescription: applySafeVisualFormatting(inputText), suggestedTags: [], source: 'local' };

  const provider = (process.env.AI_PROVIDER || DEFAULT_PROVIDER).toLowerCase();

  if (provider === 'ollama') {
    const enhancedDescription = await enhanceWithOllama(inputText);
    return { enhancedDescription, suggestedTags: [] };
  }

  if (provider === 'gemini') {
    const enhancedDescription = await runWithOllamaFallback({
      actionLabel: 'mejorar la descripcion',
      geminiRunner: () => enhanceWithGemini(inputText),
      ollamaRunner: () => enhanceWithOllama(inputText),
    });

    return { enhancedDescription, suggestedTags: [] };
  }

  throw new AiServiceError(
    `Proveedor de IA no soportado: ${provider}. Usa AI_PROVIDER=ollama o AI_PROVIDER=gemini.`,
    400,
  );
};

const formatJobDescriptionPresentation = async (text) => {
  const inputText = sanitizeInputText(text);
  if (!inputText) {
    throw new AiServiceError('El texto para formatear es obligatorio.', 400);
  }

  if (!externalAiEnabled()) return applySafeVisualFormatting(inputText);

  const provider = (process.env.AI_PROVIDER || DEFAULT_PROVIDER).toLowerCase();

  if (provider === 'ollama') {
    return formatPresentationWithOllama(inputText);
  }

  if (provider === 'gemini') {
    return runWithOllamaFallback({
      actionLabel: 'formatear la descripcion',
      geminiRunner: () => formatPresentationWithGemini(inputText),
      ollamaRunner: () => formatPresentationWithOllama(inputText),
    });
  }

  throw new AiServiceError(
    `Proveedor de IA no soportado: ${provider}. Usa AI_PROVIDER=ollama o AI_PROVIDER=gemini.`,
    400,
  );
};

const cleanShortText = (value, fallback = '') => {
  if (typeof value !== 'string') return fallback;
  const text = value.replace(/\s+/g, ' ').trim();
  return text || fallback;
};

const FACTOR_STOP_KEYS = new Set([
  'perfil del puesto',
  'sobre el puesto',
  'resumen',
  'responsabilidades',
  'requisitos',
  'educacion',
  'habilidades tecnicas',
  'curriculum',
]);

const COACH_DISCLAIMER =
  'Orientación asistiva y explicable (RN-15). Esta matriz contrasta requisitos explícitos de la oferta contra datos registrados en tu perfil sin asignar puntajes ni afectar tu derecho de postulación.';
const QUALITY_REVIEW_DISCLAIMER =
  'Revisión asistiva de calidad de publicación (RN-15). Verifica omisiones y contradicciones antes de enviar la oferta a moderación institucional.';

const buildFallbackCoach = ({ studentProfile = {}, job = {} } = {}) => {
  const normalizedMajor = normalizeToken(studentProfile.major);
  const careers = toUniqueStringList(job.targetCareers || []);
  const careerMatch =
    normalizedMajor &&
    careers.map(normalizeToken).some((career) => career.includes(normalizedMajor) || normalizedMajor.includes(career));

  const studentSkills = toUniqueStringList(studentProfile.skills || []);
  const normalizedSkillKeys = studentSkills.map((s) => ({ raw: s, key: normalizeToken(s) }));
  const jobRequirementsRaw = cleanShortText(job.requirements) || cleanShortText(job.description);
  const extractedReqTags = extractTagsFromResponse(jobRequirementsRaw)
    .filter((tag) => tag.length > 2 && tag.length <= 65 && !FACTOR_STOP_KEYS.has(normalizeToken(tag)))
    .slice(0, 5);

  const rows = [];

  // 1. Carrera objetivo
  if (careers.length > 0) {
    rows.push({
      requirement: `Carrera objetivo: ${careers.join(', ')}`,
      status: careerMatch ? 'DISPONIBLE' : 'AUSENCIA_O_DUDA',
      evidence: studentProfile.major
        ? `Tu perfil registra la carrera "${studentProfile.major}".`
        : 'No tienes carrera registrada en tu perfil.',
      preparationAction: careerMatch
        ? 'Destaca tus proyectos académicos afines en tu CV.'
        : 'Verifica si tu formación complementaria cubre el perfil solicitado por la empresa.',
    });
  }

  // 2. Habilidades y requisitos específicos de la oferta
  for (const reqTag of extractedReqTags) {
    const reqKey = normalizeToken(reqTag);
    const matched = normalizedSkillKeys.find(
      (sk) => sk.key && (reqKey.includes(sk.key) || sk.key.includes(reqKey)),
    );
    rows.push({
      requirement: reqTag,
      status: matched ? 'DISPONIBLE' : 'AUSENCIA_O_DUDA',
      evidence: matched
        ? `Registrado en tus habilidades: "${matched.raw}".`
        : 'No figura explícitamente en las habilidades o experiencia de tu perfil.',
      preparationAction: matched
        ? `Prepara un ejemplo concreto donde aplicaste "${matched.raw}".`
        : `Si cuentas con experiencia o cursos en "${reqTag}", agrégalos a tu perfil y CV antes de postular.`,
    });
  }

  // 3. Modalidad y ubicación
  const modalityLabel =
    job.modality === 'REMOTE' ? 'Remoto' : job.modality === 'HYBRID' ? 'Híbrido' : 'Presencial';
  const prefersModality =
    Array.isArray(studentProfile.preferredModalities) &&
    studentProfile.preferredModalities.map(normalizeToken).includes(normalizeToken(job.modality || ''));
  rows.push({
    requirement: `Modalidad ${modalityLabel}${job.location ? ` (${job.location})` : ''}${job.schedule ? ` • ${job.schedule}` : ''}`,
    status: prefersModality || Boolean(studentProfile.availability) ? 'DISPONIBLE' : 'AUSENCIA_O_DUDA',
    evidence: studentProfile.availability
      ? `Disponibilidad declarada: ${studentProfile.availability}.`
      : 'No has detallado tu disponibilidad horaria o preferencia de modalidad.',
    preparationAction:
      'Confirma que tu horario académico sea compatible con la jornada solicitada.',
  });

  // 4. Documento CV PDF
  const hasCv = Boolean(studentProfile.cvUrl);
  rows.push({
    requirement: 'Currículum Vitae en formato PDF',
    status: hasCv ? 'DISPONIBLE' : 'AUSENCIA_O_DUDA',
    evidence: hasCv
      ? 'Cuentas con un CV PDF activo en tu perfil.'
      : 'Aún no has cargado un CV PDF en tu perfil.',
    preparationAction: hasCv
      ? 'Verifica que la versión actual de tu CV refleje tus logros más recientes.'
      : 'Sube tu CV en PDF (máx. 5 MB) desde tu perfil o directamente al confirmar la postulación.',
  });

  const availableRows = rows.filter((r) => r.status === 'DISPONIBLE');
  const missingRows = rows.filter((r) => r.status === 'AUSENCIA_O_DUDA');

  return {
    source: 'fallback',
    statusLabel:
      missingRows.length === 0
        ? 'Evidencia completa en perfil'
        : 'Revisa los puntos de preparación sugeridos',
    summary:
      missingRows.length === 0
        ? 'Tu perfil documenta evidencia explícita para los requisitos principales de esta oportunidad.'
        : `Se identificaron ${availableRows.length} requisito(s) con evidencia en tu perfil y ${missingRows.length} aspecto(s) por confirmar o documentar antes de postular.`,
    rows,
    strengths: availableRows.map((r) => r.requirement).slice(0, 4),
    weakAreas: missingRows.map((r) => r.requirement).slice(0, 4),
    tips: missingRows.map((r) => r.preparationAction).slice(0, 3),
    recommendedCta: hasCv ? 'Revisar matriz y postular' : 'Subir CV PDF',
    disclaimer: COACH_DISCLAIMER,
  };
};

const normalizeCoach = (raw, fallback) => {
  const parsed = raw && typeof raw === 'object' ? raw : {};
  const rawRows = Array.isArray(parsed.rows) ? parsed.rows : [];
  const normalizedRows = rawRows
    .map((row) => {
      const requirement = cleanShortText(row?.requirement);
      if (!requirement) return null;
      const status =
        String(row?.status || '').toUpperCase() === 'DISPONIBLE'
          ? 'DISPONIBLE'
          : 'AUSENCIA_O_DUDA';
      return {
        requirement,
        status,
        evidence: cleanShortText(row?.evidence, 'Sin evidencia explícita en el perfil.'),
        preparationAction: cleanShortText(
          row?.preparationAction,
          'Documenta este punto en tu perfil o CV si cuentas con la evidencia.',
        ),
      };
    })
    .filter(Boolean);

  const rows = normalizedRows.length > 0 ? normalizedRows : fallback.rows;

  return {
    source: 'ai',
    statusLabel: cleanShortText(parsed.statusLabel, fallback.statusLabel),
    summary: cleanShortText(parsed.summary, fallback.summary),
    rows,
    strengths: rows.filter((r) => r.status === 'DISPONIBLE').map((r) => r.requirement).slice(0, 4),
    weakAreas: rows.filter((r) => r.status === 'AUSENCIA_O_DUDA').map((r) => r.requirement).slice(0, 4),
    tips: rows
      .filter((r) => r.status === 'AUSENCIA_O_DUDA')
      .map((r) => r.preparationAction)
      .slice(0, 3),
    recommendedCta: cleanShortText(parsed.recommendedCta, fallback.recommendedCta),
    disclaimer: COACH_DISCLAIMER,
  };
};

const buildCoachPrompt = (payload) => [
  'Eres un orientador universitario de empleabilidad para UAM Connect.',
  'Responde exclusivamente JSON valido, sin Markdown ni texto adicional.',
  'PROHIBIDO emitir porcentajes de afinidad, puntajes numericos o calificar a la persona (RN-15).',
  'Construye una Matriz Requisito / Evidencia contrastando cada requisito de la vacante con la evidencia explicita del perfil.',
  'Forma exacta: {"statusLabel":"","summary":"","rows":[{"requirement":"","status":"DISPONIBLE","evidence":"","preparationAction":""}],"recommendedCta":""}',
  'Valores permitidos para status: DISPONIBLE o AUSENCIA_O_DUDA.',
  '',
  'Datos:',
  JSON.stringify(payload),
].join('\n');

const runCoachWithOllama = async (payload) => {
  const data = await postJson(process.env.OLLAMA_ENDPOINT || DEFAULT_OLLAMA_ENDPOINT, {
    model: process.env.OLLAMA_MODEL || DEFAULT_OLLAMA_MODEL,
    prompt: buildCoachPrompt(payload),
    stream: false,
    options: { temperature: 0.15 },
  }, 16000);
  return tryParseJson(data.response);
};

const runCoachWithGemini = async (payload) => {
  const apiKey = process.env.GEMINI_API_KEY || process.env.AI_API_KEY;
  if (!apiKey) throw new AiServiceError('GEMINI_API_KEY no esta configurada para el proveedor gemini.', 500);
  const response = await generateGeminiContentWithRetry({
    apiKey,
    model: process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL,
    prompt: buildCoachPrompt(payload),
    systemInstruction: 'Responde exclusivamente JSON valido sin puntajes numericos.',
    temperature: 0.15,
    actionLabel: 'matriz requisito evidencia',
  });
  return tryParseJson(readResponseText(response));
};

// La orientación privada usa exclusivamente reglas locales: no debe enviar
// datos del perfil a proveedores externos aunque estén habilitados para otras funciones.
const generateApplicationCoach = async (payload = {}) => buildFallbackCoach(payload);

/**
 * Revisor asistivo de calidad de publicación para empresas (RN-15, Sección 4.10.3).
 * Verifica los 6 grupos de campos obligatorios de P2 y detecta contradicciones semánticas.
 */
const reviewVacancyQuality = async (payload = {}) => {
  const title = cleanShortText(payload.title);
  const description = cleanShortText(payload.description);
  const requirements = cleanShortText(payload.requirements);
  const modality = cleanShortText(payload.modality).toUpperCase();
  const location = cleanShortText(payload.location);
  const schedule = cleanShortText(payload.schedule);
  const contactDetails = cleanShortText(payload.contactDetails);
  const benefitsConditions = cleanShortText(payload.benefitsConditions);
  const opportunityType = cleanShortText(payload.opportunityType).toUpperCase();
  const targetCareers = Array.isArray(payload.targetCareers)
    ? payload.targetCareers.map((c) => cleanShortText(c)).filter(Boolean)
    : [];

  const missingFields = [];
  const contradictions = [];
  const observations = [];

  if (!title) missingFields.push('title (Título del puesto)');
  if (!description || description.length < 20) {
    missingFields.push('description (Descripción clara de funciones y alcance)');
  }
  if (!requirements) {
    missingFields.push('requirements (Requisitos del perfil)');
  }
  if (targetCareers.length === 0) {
    missingFields.push('targetCareers (Al menos una carrera o perfil académico objetivo)');
  }
  if (!['ON_SITE', 'HYBRID', 'REMOTE'].includes(modality)) {
    missingFields.push('modality (Modalidad: ON_SITE, HYBRID o REMOTE)');
  } else if (modality !== 'REMOTE' && !location) {
    missingFields.push('location (Ubicación física obligatoria para modalidad presencial o híbrida)');
  }
  if (!schedule) {
    missingFields.push('schedule (Horario o dedicación estimada)');
  }
  if (!contactDetails) {
    missingFields.push('contactDetails (Datos de contacto de la oferta)');
  }
  if (!benefitsConditions) {
    missingFields.push('benefitsConditions (Beneficios, estipendio o condiciones ofrecidas)');
  }

  const combinedText = normalizeToken(`${title} ${description} ${requirements} ${schedule} ${benefitsConditions}`);

  if (modality === 'REMOTE' && (combinedText.includes('100 presencial') || combinedText.includes('asistencia presencial obligatoria todos los dias'))) {
    contradictions.push(
      'La modalidad seleccionada es REMOTA (REMOTE), pero el texto menciona asistencia presencial obligatoria.',
    );
  }

  if (modality === 'ON_SITE' && combinedText.includes('100 remoto')) {
    contradictions.push(
      'La modalidad seleccionada es PRESENCIAL (ON_SITE), pero la descripción indica trabajo 100% remoto.',
    );
  }

  if (
    (opportunityType === 'INTERNSHIP' || combinedText.includes('pasantia') || combinedText.includes('practicante')) &&
    (combinedText.includes('5 anos de experiencia') || combinedText.includes('senior') || combinedText.includes('3 anos de experiencia'))
  ) {
    contradictions.push(
      'La oferta está clasificada como PASANTÍA (INTERNSHIP), pero exige años de experiencia propios de un perfil senior.',
    );
  }

  if (payload.applicationDeadline) {
    const deadline = new Date(payload.applicationDeadline);
    if (!Number.isNaN(deadline.getTime()) && deadline <= new Date()) {
      contradictions.push('La fecha límite de postulación (applicationDeadline) ya venció o no es futura.');
    }
  } else {
    observations.push('Se recomienda definir una fecha límite de postulación (applicationDeadline) para orientar a los candidatos.');
  }

  if (description && description.length < 80) {
    observations.push('Amplía la descripción detallando las actividades principales y el aprendizaje esperado.');
  }
  if (benefitsConditions && benefitsConditions.length < 15) {
    observations.push('Especifica con mayor claridad las condiciones, estipendio o beneficios académicos/laborales.');
  }

  return {
    isReadyForSubmission: missingFields.length === 0 && contradictions.length === 0,
    missingFields,
    contradictions,
    observations,
    disclaimer: QUALITY_REVIEW_DISCLAIMER,
  };
};

const calculateCompatibilityWithOllama = async (payload) => {
  const endpoint = process.env.OLLAMA_ENDPOINT || DEFAULT_OLLAMA_ENDPOINT;
  const model = process.env.OLLAMA_MODEL || DEFAULT_OLLAMA_MODEL;
  const prompt = buildCompatibilityPrompt(payload);

  const data = await postJson(endpoint, {
    model,
    prompt,
    stream: false,
    options: { temperature: 0.1 },
  }, 12000);

  const result = parseCompatibilityResponse(data.response);
  if (!result) {
    throw new AiServiceError('Ollama no devolvio un JSON valido para compatibilidad.', 502);
  }

  return result;
};

const calculateCompatibilityWithGemini = async (payload) => {
  const apiKey = process.env.GEMINI_API_KEY || process.env.AI_API_KEY;
  if (!apiKey) {
    throw new AiServiceError('GEMINI_API_KEY no esta configurada para el proveedor gemini.', 500);
  }

  const model = process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL;
  const response = await generateGeminiContentWithRetry({
    apiKey,
    model,
    prompt: buildCompatibilityPrompt(payload),
    systemInstruction: 'Responde exclusivamente JSON valido. Sin Markdown ni explicaciones.',
    temperature: 0.1,
    actionLabel: 'compatibilidad de vacante',
  });

  const result = parseCompatibilityResponse(readResponseText(response));
  if (!result) {
    throw new AiServiceError('Gemini no devolvio un JSON valido para compatibilidad.', 502);
  }

  return result;
};

const calculateJobCompatibility = async (payload = {}) => {
  const fallback = applyLanguageBoost(deterministicCompatibility(payload), payload);
  const aiEnabled = externalAiEnabled() && payload.allowAi !== false &&
    String(process.env.AI_MATCH_ENABLED || '').toLowerCase() === 'true';

  if (!aiEnabled) {
    return fallback;
  }

  const provider = (process.env.AI_PROVIDER || DEFAULT_PROVIDER).toLowerCase();

  try {
    const aiResult = provider === 'gemini'
      ? await runWithOllamaFallback({
        actionLabel: 'calcular compatibilidad',
        geminiRunner: () => calculateCompatibilityWithGemini(payload),
        ollamaRunner: () => calculateCompatibilityWithOllama(payload),
      })
      : await calculateCompatibilityWithOllama(payload);

    return applyLanguageBoost({
      score: aiResult.score,
      reasons: aiResult.reasons.length > 0 ? aiResult.reasons : fallback.reasons,
      matchedSkills: aiResult.matchedSkills.length > 0 ? aiResult.matchedSkills : fallback.matchedSkills,
      missingSkills: aiResult.missingSkills.length > 0 ? aiResult.missingSkills : fallback.missingSkills,
      source: aiResult.source,
    }, payload);
  } catch {
    console.warn('[aiService] COMPATIBILITY_PROVIDER_UNAVAILABLE');
    return fallback;
  }
};

module.exports = {
  getGeminiClient,
  AiServiceError,
  enhanceJobDescription,
  extractSuggestedTags,
  formatJobDescriptionPresentation,
  calculateJobCompatibility,
  generateApplicationCoach,
  reviewVacancyQuality,
};
