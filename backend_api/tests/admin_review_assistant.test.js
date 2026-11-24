"use strict";
const test = require("node:test"),
  assert = require("node:assert/strict");
const {
  generateReviewJson,
  changesBetween,
  snapshot,
  reviewAssistantAvailability,
} = require("../src/services/adminReviewAssistant");
const current = {
  title: "Pasantía de diseño",
  description: "Se requieren cinco años de experiencia.",
  modality: "REMOTE",
  contactDetails: "private@example.test",
  cv: "PRIVATE_CV",
};
const answer = {
  summary: "Conviene aclarar la experiencia requerida.",
  findings: [
    {
      field: "description",
      quote: "cinco años de experiencia",
      observation: "Aclarar el nivel esperado para la pasantía.",
    },
  ],
  draft: "Por favor, aclaren el nivel de experiencia requerido.",
};

test('disponibilidad refleja política de producción y configuración sin revelar secretos', async () => {
  assert.equal(reviewAssistantAvailability({}).available, false);
  const production = { NODE_ENV: 'production', AI_EXTERNAL_ENABLED: 'true', AI_PROVIDER: 'gemini', GEMINI_API_KEY: 'private-fixture' };
  assert.equal(reviewAssistantAvailability(production).code, 'AI_DISABLED');
  assert.ok(!JSON.stringify(reviewAssistantAvailability(production)).includes('private-fixture'));
  assert.equal(reviewAssistantAvailability({ AI_EXTERNAL_ENABLED: 'true', AI_PROVIDER: 'gemini' }).code, 'AI_KEY_REQUIRED');
  assert.equal(reviewAssistantAvailability({ AI_EXTERNAL_ENABLED: 'true', AI_PROVIDER: 'unsupported' }).code, 'AI_PROVIDER_UNSUPPORTED');
  assert.equal(reviewAssistantAvailability({ AI_EXTERNAL_ENABLED: 'true', AI_PROVIDER: 'gemini', GEMINI_API_KEY: 'fixture' }).available, true);
  await assert.rejects(generateReviewJson({ mode: 'analyze', current }, { env: production, fetchImpl() { assert.fail('No debe enviar datos'); } }), e => e.code === 'AI_DISABLED');
});
test("la copia de IA excluye contacto, CV y cualquier dato ajeno a la oferta", () => {
  const data = snapshot(current);
  assert.equal(data.contactDetails, undefined);
  assert.equal(data.cv, undefined);
  assert.equal(data.title, current.title);
});
test("diferencias reales entre copias, traducción de enumeraciones y sin copia anterior", () => {
  assert.deepEqual(changesBetween(null, current), []);
  const changes = changesBetween({ ...current, modality: "ON_SITE" }, current);
  assert.deepEqual(changes, [
    {
      field: "modality",
      label: "Modalidad",
      before: "Presencial",
      after: "Remota",
    },
  ]);
  assert.deepEqual(changesBetween(current, current), []);
});
test("sin habilitación no contacta un proveedor ni simula inteligencia artificial", async () => {
  let calls = 0;
  await assert.rejects(
    generateReviewJson(
      { mode: "analyze", current },
      {
        env: {},
        fetchImpl: async () => {
          calls++;
        },
      },
    ),
    (e) => e.statusCode === 503,
  );
  assert.equal(calls, 0);
});
test("Ollama recibe datos acotados e instrucciones contra contenido no confiable, conserva sólo evidencia exacta", async () => {
  let sent;
  const result = await generateReviewJson(
    {
      mode: "observations",
      current,
      previous: null,
      observations: ["Aclarar experiencia"],
    },
    {
      env: { AI_EXTERNAL_ENABLED: "true", AI_PROVIDER: "ollama" },
      fetchImpl: async (url, options) => {
        sent = JSON.parse(options.body);
        return {
          ok: true,
          json: async () => ({ response: JSON.stringify(answer) }),
        };
      },
    },
  );
  assert.equal(result.provider, "ollama");
  assert.equal(result.findings[0].quote, answer.findings[0].quote);
  assert.equal(result.draft, answer.draft);
  assert.match(sent.system, /NO CONFIABLE/);
  assert.doesNotMatch(sent.prompt, /PRIVATE_CV|private@example/);
});
test("Gemini usa clave en cabecera y JSON estructurado, sin devolver clave al consumidor", async () => {
  let request;
  const result = await generateReviewJson(
    { mode: "analyze", current },
    {
      env: {
        AI_EXTERNAL_ENABLED: "true",
        AI_PROVIDER: "gemini",
        GEMINI_API_KEY: "fixture-secret",
      },
      fetchImpl: async (url, options) => {
        request = { url, options };
        return {
          ok: true,
          json: async () => ({
            candidates: [
              { content: { parts: [{ text: JSON.stringify(answer) }] } },
            ],
          }),
        };
      },
    },
  );
  assert.equal(request.options.headers["x-goog-api-key"], "fixture-secret");
  assert.match(request.url, /models\/gemini-3\.8-flash:generateContent$/);
  assert.doesNotMatch(request.url, /fixture-secret/);
  assert.doesNotMatch(JSON.stringify(result), /fixture-secret/);
  assert.equal(result.draft, "");
});
test("rechaza citas inventadas, esquemas rotos, errores de proveedor y respuestas vacías", async () => {
  for (const output of [
    {
      ...answer,
      findings: [
        {
          field: "description",
          quote: "texto inventado",
          observation: "Inventada",
        },
      ],
    },
    { summary: "Sin esquema" },
    { ...answer, summary: "" },
    {
      ...answer,
      findings: [
        { field: "password", quote: "cinco años", observation: "No permitida" },
      ],
    },
  ])
    await assert.rejects(
      generateReviewJson(
        { mode: "analyze", current },
        {
          env: { AI_EXTERNAL_ENABLED: "true" },
          fetchImpl: async () => ({
            ok: true,
            json: async () => ({ response: JSON.stringify(output) }),
          }),
        },
      ),
      (e) =>
        e.statusCode === 502 && /AI_(?:EVIDENCE|RESPONSE)_INVALID/.test(e.code),
    );
  await assert.rejects(
    generateReviewJson(
      { mode: "analyze", current },
      {
        env: { AI_EXTERNAL_ENABLED: "true" },
        fetchImpl: async () => ({ ok: false }),
      },
    ),
    (e) => e.statusCode === 503,
  );
});

test("diagnostica errores de proveedor sin devolver claves ni respuestas privadas", async () => {
  const cases = [
    [
      400,
      { error: { message: "API key not valid: PRIVATE_PROVIDER_SECRET" } },
      "AI_KEY_INVALID",
    ],
    [
      403,
      { error: { message: "PRIVATE_PROVIDER_SECRET" } },
      "AI_PERMISSION_DENIED",
    ],
    [
      404,
      { error: { message: "PRIVATE_PROVIDER_SECRET" } },
      "AI_MODEL_UNAVAILABLE",
    ],
    [
      429,
      { error: { message: "Quota exceeded PRIVATE_PROVIDER_SECRET" } },
      "AI_QUOTA_EXCEEDED",
    ],
    [
      429,
      { error: { message: "Quota exceeded limit: 0 PRIVATE_PROVIDER_SECRET" } },
      "AI_QUOTA_UNAVAILABLE",
    ],
    [
      503,
      { error: { message: "PRIVATE_PROVIDER_SECRET" } },
      "AI_PROVIDER_BUSY",
    ],
  ];
  for (const [status, payload, code] of cases) {
    await assert.rejects(
      generateReviewJson(
        { mode: "analyze", current },
        {
          env: {
            AI_EXTERNAL_ENABLED: "true",
            AI_PROVIDER: "gemini",
            GEMINI_API_KEY: "fixture-secret",
          },
          fetchImpl: async () => ({
            ok: false,
            status,
            json: async () => payload,
          }),
        },
      ),
      (error) => {
        assert.equal(error.code, code);
        assert.doesNotMatch(
          error.message,
          /PRIVATE_PROVIDER_SECRET|fixture-secret/,
        );
        return true;
      },
    );
  }
});
test("la falta de clave y la desactivación producen acciones concretas sin consultar red", async () => {
  let calls = 0;
  const fetchImpl = async () => {
    calls++;
    throw Error("No debe consultar");
  };
  for (const key of ["", "TU_CLAVE_REAL"]) {
    await assert.rejects(
      generateReviewJson(
        { mode: "analyze", current },
        {
          env: {
            AI_EXTERNAL_ENABLED: "true",
            AI_PROVIDER: "gemini",
            GEMINI_API_KEY: key,
          },
          fetchImpl,
        },
      ),
      (e) => e.code === "AI_KEY_REQUIRED",
    );
  }
  await assert.rejects(
    generateReviewJson({ mode: "analyze", current }, { env: {}, fetchImpl }),
    (e) => e.code === "AI_DISABLED",
  );
  assert.equal(calls, 0);
});
test("acepta evidencia real de modalidad, valores cortos, fecha y campos ausentes", async () => {
  const date = new Date("2026-12-01T00:00:00Z");
  const payload = {
    ...current,
    slotsAvailable: 1,
    applicationDeadline: date,
    benefitsConditions: null,
  };
  const findings = [
    {
      field: "modality",
      quote: "REMOTE",
      observation: "Revisar la descripción de la modalidad.",
    },
    { field: "slotsAvailable", quote: "1", observation: "Un cupo indicado." },
    {
      field: "applicationDeadline",
      quote: date.toISOString(),
      observation: "Plazo publicado.",
    },
    {
      field: "benefitsConditions",
      quote: "",
      observation: "Añadir beneficios concretos.",
    },
  ];
  const result = await generateReviewJson(
    { mode: "analyze", current: payload },
    {
      env: { AI_EXTERNAL_ENABLED: "true" },
      fetchImpl: async () => ({
        ok: true,
        json: async () => ({
          response: JSON.stringify({
            summary: "Revisión de los campos enviados.",
            findings,
            draft: "",
          }),
        }),
      }),
    },
  );
  assert.equal(result.findings.length, 4);
  assert.equal(result.findings[3].quote, "Sin información en este campo.");
});
test("Gemini usa esquema JSON y excluye pensamientos de la respuesta visible", async () => {
  let sent;
  const result = await generateReviewJson(
    { mode: "analyze", current },
    {
      env: {
        AI_EXTERNAL_ENABLED: "true",
        AI_PROVIDER: "gemini",
        GEMINI_API_KEY: "fixture-secret",
      },
      fetchImpl: async (_url, options) => {
        sent = JSON.parse(options.body);
        return {
          ok: true,
          json: async () => ({
            candidates: [
              {
                content: {
                  parts: [
                    { thought: true, text: "PRIVATE_THOUGHT" },
                    { text: JSON.stringify(answer) },
                  ],
                },
                finishReason: "STOP",
              },
            ],
          }),
        };
      },
    },
  );
  assert.equal(sent.generationConfig.responseSchema.type, "OBJECT");
  assert.equal(sent.generationConfig.thinkingConfig.thinkingLevel, "LOW");
  assert.equal(result.summary, answer.summary);
  assert.doesNotMatch(JSON.stringify(result), /PRIVATE_THOUGHT/);
});
test("distingue respuesta truncada, bloqueo y tiempo de espera", async () => {
  for (const [finishReason, code] of [
    ["MAX_TOKENS", "AI_RESPONSE_TRUNCATED"],
    ["SAFETY", "AI_CONTENT_BLOCKED"],
  ])
    await assert.rejects(
      generateReviewJson(
        { mode: "analyze", current },
        {
          env: {
            AI_EXTERNAL_ENABLED: "true",
            AI_PROVIDER: "gemini",
            GEMINI_API_KEY: "fixture-secret",
          },
          fetchImpl: async () => ({
            ok: true,
            json: async () => ({ candidates: [{ finishReason }] }),
          }),
        },
      ),
      (e) => e.code === code,
    );
  await assert.rejects(
    generateReviewJson(
      { mode: "analyze", current },
      {
        env: { AI_EXTERNAL_ENABLED: "true" },
        fetchImpl: async () => {
          throw Object.assign(new Error("PRIVATE_CONNECTION_DATA"), {
            name: "AbortError",
          });
        },
      },
    ),
    (e) =>
      e.code === "AI_TIMEOUT" && !e.message.includes("PRIVATE_CONNECTION_DATA"),
  );
});

test("reintenta una sola vez los fallos temporales y nunca cambia de proveedor", async () => {
  let calls = 0,
    pauses = [];
  const result = await generateReviewJson(
    { mode: "analyze", current },
    {
      env: {
        AI_EXTERNAL_ENABLED: "true",
        AI_PROVIDER: "gemini",
        GEMINI_API_KEY: "fixture-secret",
      },
      pause: async (ms) => {
        pauses.push(ms);
      },
      fetchImpl: async (url) => {
        assert.match(url, /generativelanguage.googleapis.com/);
        calls++;
        return calls === 1
          ? {
              ok: false,
              status: 503,
              json: async () => ({ error: { message: "PRIVATE_ERROR" } }),
            }
          : {
              ok: true,
              json: async () => ({
                candidates: [
                  { content: { parts: [{ text: JSON.stringify(answer) }] } },
                ],
              }),
            };
      },
    },
  );
  assert.equal(calls, 2);
  assert.deepEqual(pauses, [1000]);
  assert.equal(result.summary, answer.summary);
  let quotaCalls = 0;
  await assert.rejects(
    generateReviewJson(
      { mode: "analyze", current },
      {
        env: {
          AI_EXTERNAL_ENABLED: "true",
          AI_PROVIDER: "gemini",
          GEMINI_API_KEY: "fixture-secret",
        },
        pause: async () => assert.fail("No debe reintentar cuota"),
        fetchImpl: async () => {
          quotaCalls++;
          return { ok: false, status: 429, json: async () => ({}) };
        },
      },
    ),
    (e) => e.code === "AI_QUOTA_EXCEEDED",
  );
  assert.equal(quotaCalls, 1);
});
