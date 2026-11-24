"use strict";
const test = require("node:test"),
  assert = require("node:assert/strict");
const { verifyAi } = require("../scripts/verify-ai.cjs");
test("verificador usa una oferta ficticia y no imprime respuesta ni credenciales", async () => {
  const logs = [];
  let received;
  const code = await verifyAi({
    env: { AI_EXTERNAL_ENABLED: "true", GEMINI_API_KEY: "PRIVATE_KEY" },
    generate: async (payload) => {
      received = payload;
      return { summary: "PRIVATE_RESPONSE" };
    },
    write: (line) => logs.push(line),
  });
  assert.equal(code, 0);
  assert.equal(received.mode, "analyze");
  assert.match(received.current.title, /prueba/);
  assert.equal(received.current.cv, undefined);
  assert.doesNotMatch(logs.join(""), /PRIVATE_KEY|PRIVATE_RESPONSE/);
  assert.equal(JSON.parse(logs[0]).code, "AI_VERIFIED");
});
test("verificador sólo emite mensajes de diagnóstico conocidos", async () => {
  const logs = [];
  const code = await verifyAi({
    generate: async () => {
      throw Object.assign(new Error("PRIVATE_KEY PRIVATE_RESPONSE"), {
        code: "AI_QUOTA_EXCEEDED",
      });
    },
    write: (line) => logs.push(line),
  });
  assert.equal(code, 1);
  assert.equal(JSON.parse(logs[0]).code, "AI_QUOTA_EXCEEDED");
  assert.doesNotMatch(logs.join(""), /PRIVATE_KEY|PRIVATE_RESPONSE/);
});
test("verificador respeta el bloqueo del piloto en producción", async () => {
  let calls = 0;
  const logs = [];
  const code = await verifyAi({
    env: { NODE_ENV: "production", AI_EXTERNAL_ENABLED: "true" },
    generate: async () => {
      calls++;
    },
    write: (line) => logs.push(line),
  });
  assert.equal(code, 1);
  assert.equal(calls, 0);
  assert.equal(JSON.parse(logs[0]).code, "AI_POLICY_DISABLED");
});

test("comprobación rápida confirma el modelo y nunca devuelve su catálogo ni la clave", async () => {
  const logs = [];
  const code = await verifyAi({
    connectionOnly: true,
    env: {
      AI_EXTERNAL_ENABLED: "true",
      AI_PROVIDER: "gemini",
      GEMINI_API_KEY: "PRIVATE_KEY",
    },
    fetchImpl: async (_url, options) => {
      assert.equal(options.headers["x-goog-api-key"], "PRIVATE_KEY");
      return {
        ok: true,
        json: async () => ({
          models: [
            {
              name: "models/gemini-3.8-flash",
              supportedGenerationMethods: ["generateContent"],
            },
          ],
        }),
      };
    },
    write: (line) => logs.push(line),
  });
  assert.equal(code, 0);
  assert.equal(JSON.parse(logs[0]).code, "AI_CONNECTION_VERIFIED");
  assert.doesNotMatch(logs.join(""), /PRIVATE_KEY|supportedGenerationMethods/);
});
test("verificación básica informa indisponibilidad real con estado HTTP, sin texto privado", async () => {
  const logs = [];
  const code = await verifyAi({
    basic: true,
    env: {
      AI_EXTERNAL_ENABLED: "true",
      AI_PROVIDER: "gemini",
      GEMINI_API_KEY: "PRIVATE_KEY",
    },
    fetchImpl: async () => ({
      ok: false,
      status: 503,
      json: async () => ({ error: { message: "PRIVATE_UPSTREAM_RESPONSE" } }),
    }),
    write: (line) => logs.push(line),
  });
  assert.equal(code, 1);
  assert.equal(JSON.parse(logs[0]).code, "AI_PROVIDER_BUSY");
  assert.equal(JSON.parse(logs[0]).providerStatus, 503);
  assert.doesNotMatch(logs.join(""), /PRIVATE_KEY|PRIVATE_UPSTREAM_RESPONSE/);
});
