"use strict";
// Hace una consulta real con datos sintéticos. Nunca consulta BD ni imprime claves/respuestas.
const { generateReviewJson } = require("../src/services/adminReviewAssistant");
const {
  MESSAGES,
  aiError,
  providerError,
} = require("../src/services/aiErrors");
async function verifyConnection({
  env = process.env,
  fetchImpl = global.fetch,
} = {}) {
  if (String(env.AI_EXTERNAL_ENABLED).toLowerCase() !== "true")
    throw aiError("AI_DISABLED");
  if ((env.AI_PROVIDER || "ollama").toLowerCase() !== "gemini")
    throw aiError("AI_PROVIDER_UNSUPPORTED");
  const key = env.GEMINI_API_KEY || env.AI_API_KEY;
  if (!key) throw aiError("AI_KEY_REQUIRED");
  try {
    const result = await fetchImpl(
      "https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000",
      {
        headers: { "x-goog-api-key": key },
        signal: AbortSignal.timeout(15000),
      },
    );
    const data = await result.json();
    if (!result.ok) throw providerError(result.status, data);
    const model = "models/" + (env.GEMINI_MODEL || "gemini-3.8-flash");
    if (
      !data.models?.some(
        (row) =>
          row.name === model &&
          row.supportedGenerationMethods?.includes("generateContent"),
      )
    )
      throw aiError("AI_MODEL_UNAVAILABLE");
  } catch (error) {
    if (error.code && Object.hasOwn(MESSAGES, error.code)) throw error;
    throw aiError(
      error.name === "TimeoutError" || error.name === "AbortError"
        ? "AI_TIMEOUT"
        : "AI_CONNECTION_FAILED",
    );
  }
}
async function verifyBasicGeneration({
  env = process.env,
  fetchImpl = global.fetch,
} = {}) {
  if (String(env.AI_EXTERNAL_ENABLED).toLowerCase() !== "true")
    throw aiError("AI_DISABLED");
  if ((env.AI_PROVIDER || "ollama").toLowerCase() !== "gemini")
    throw aiError("AI_PROVIDER_UNSUPPORTED");
  const key = env.GEMINI_API_KEY || env.AI_API_KEY;
  if (!key) throw aiError("AI_KEY_REQUIRED");
  const model = env.GEMINI_MODEL || "gemini-3.8-flash";
  try {
    const result = await fetchImpl(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          contents: [
            { role: "user", parts: [{ text: "Responde únicamente OK." }] },
          ],
          generationConfig: {
            maxOutputTokens: 1024,
            ...(/^gemini-[34]/.test(model)
              ? { thinkingConfig: { thinkingLevel: "LOW" } }
              : {}),
          },
        }),
        signal: AbortSignal.timeout(20000),
      },
    );
    const data = await result.json();
    if (!result.ok) throw providerError(result.status, data);
    const candidate = data.candidates?.[0],
      text = candidate?.content?.parts
        ?.filter((p) => !p.thought)
        .map((p) => p.text || "")
        .join("");
    if (!text?.trim())
      throw aiError(
        candidate?.finishReason === "MAX_TOKENS"
          ? "AI_RESPONSE_TRUNCATED"
          : "AI_RESPONSE_INVALID",
        502,
      );
  } catch (error) {
    if (error.code && Object.hasOwn(MESSAGES, error.code)) throw error;
    throw aiError(
      error.name === "TimeoutError" || error.name === "AbortError"
        ? "AI_TIMEOUT"
        : "AI_CONNECTION_FAILED",
    );
  }
}
async function verifyAi({
  generate = generateReviewJson,
  env = process.env,
  write = console.log,
  connectionOnly = false,
  basic = false,
  fetchImpl = global.fetch,
} = {}) {
  const started = Date.now();
  try {
    if (
      env.NODE_ENV === "production" &&
      String(env.AI_EXTERNAL_ENABLED).toLowerCase() === "true"
    )
      throw aiError("AI_POLICY_DISABLED");
    if (connectionOnly) {
      await verifyConnection({ env, fetchImpl });
      write(
        JSON.stringify({
          ok: true,
          code: "AI_CONNECTION_VERIFIED",
          message:
            "Gemini aceptó la conexión y el modelo configurado está disponible para generar contenido.",
        }),
      );
      return 0;
    }
    if (basic) {
      await verifyBasicGeneration({ env, fetchImpl });
      write(
        JSON.stringify({
          ok: true,
          code: "AI_BASIC_VERIFIED",
          durationMs: Date.now() - started,
          message: "Gemini respondió a una solicitud de texto breve.",
        }),
      );
      return 0;
    }
    await generate(
      {
        mode: "analyze",
        current: {
          title: "Pasantía de diseño de prueba",
          description:
            "Pasantía de medio tiempo para diseñar piezas en Figma. La descripción indica trabajo 100% remoto.",
          requirements:
            "Portafolio de proyectos académicos y conocimientos de Figma.",
          opportunityType: "INTERNSHIP",
          modality: "ON_SITE",
          location: "Managua",
          schedule: "Medio tiempo",
          benefitsConditions: "Acompañamiento y aprendizaje profesional.",
          targetCareers: ["Diseño"],
          slotsAvailable: 1,
          offersSalary: false,
          applicationDeadline: null,
        },
      },
      { env },
    );
    write(
      JSON.stringify({
        ok: true,
        code: "AI_VERIFIED",
        durationMs: Date.now() - started,
        message:
          "El proveedor respondió y el análisis pasó la validación con una oferta ficticia. No se modificaron datos de la aplicación.",
      }),
    );
    return 0;
  } catch (error) {
    const code =
      typeof error.code === "string" && Object.hasOwn(MESSAGES, error.code)
        ? error.code
        : "AI_VERIFICATION_FAILED";
    write(
      JSON.stringify({
        ok: false,
        code,
        ...(Number.isInteger(error.providerStatus)
          ? { providerStatus: error.providerStatus }
          : {}),
        message: MESSAGES[code],
      }),
    );
    return 1;
  }
}
if (require.main === module) {
  // Carga normal de configuración de ejecución; nunca devuelve el resultado de dotenv.
  void require("dotenv").config({ quiet: true });
  verifyAi({
    connectionOnly: process.argv.includes("--connection"),
    basic: process.argv.includes("--basic"),
  })
    .then((code) => {
      process.exitCode = code;
    })
    .catch(() => {
      console.log(
        JSON.stringify({
          ok: false,
          code: "AI_VERIFICATION_FAILED",
          message: MESSAGES.AI_VERIFICATION_FAILED,
        }),
      );
      process.exitCode = 1;
    });
}
module.exports = { verifyAi, verifyConnection, verifyBasicGeneration };
