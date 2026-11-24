"use strict";
const test = require("node:test"),
  assert = require("node:assert/strict");
const { createAdminManagement } = require("../src/services/adminManagement");
const db = {
  notification: {
    groupBy: async () => [
      { deliveryStatus: "SENT", _count: { _all: 5 } },
      { deliveryStatus: "BLOCKED", _count: { _all: 2 } },
    ],
    findFirst: async () => ({ sentAt: new Date("2026-10-01T15:00:00Z") }),
  },
};
async function read(row) {
  const service = createAdminManagement(db, {
    env: {},
    readFile: async () => {
      if (row instanceof Error) throw row;
      return JSON.stringify(row);
    },
  });
  let result;
  await service.operations(
    {},
    {
      json: (body) => {
        result = body;
        return body;
      },
      status: () => {
        throw Error("Fallo de operación");
      },
    },
  );
  return result.data;
}
test("el estado operativo distingue señal sana, fallida, vencida y ausente sin filtrar configuración privada", async () => {
  for (const [row, state] of [
    [
      {
        schemaVersion: 1,
        healthy: true,
        checkedAt: new Date().toISOString(),
        components: { outbox: "OK", alerts: "OK", cleanup: "OK" },
      },
      "healthy",
    ],
    [
      {
        schemaVersion: 1,
        healthy: false,
        checkedAt: new Date().toISOString(),
        components: { outbox: "FAILED" },
      },
      "failed",
    ],
    [
      {
        schemaVersion: 1,
        healthy: true,
        checkedAt: new Date(Date.now() - 120000).toISOString(),
      },
      "stale",
    ],
    [new Error("archivo privado no encontrado"), "unknown"],
  ]) {
    const data = await read(row);
    assert.equal(data.worker.state, state);
    assert.equal(data.mail.counts.SENT, 5);
    assert.equal(data.mail.counts.BLOCKED, 2);
    assert.doesNotMatch(
      JSON.stringify(data),
      /SMTP_PASS|passwordHash|archivo privado/,
    );
  }
});
