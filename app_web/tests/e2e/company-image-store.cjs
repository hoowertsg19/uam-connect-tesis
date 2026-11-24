/* eslint-disable @typescript-eslint/no-require-imports -- Preload CommonJS del backend de pruebas. */
"use strict";

const path = require("node:path");

const backendEntry = path.resolve(__dirname, "../../../backend_api/src/index.js");
if (process.env.NODE_ENV === "test" && path.resolve(process.argv[1] || "") === backendEntry) {
  const { imageStore } = require("../../../backend_api/src/services/imageStorage.js");
  const { randomUUID } = require("node:crypto");
  const { existsSync } = require("node:fs");
  const clockFile = process.env.UAM_M07_CUTOVER_CLOCK_FILE;
  if (clockFile) {
    const realNow = Date.now;
    Date.now = () => realNow() + (existsSync(clockFile) ? 48 * 60 * 60 * 1000 : 0);
  }
  const objects = new Map();

  imageStore.write = async (visibility, bytes) => {
    const id = randomUUID();
    objects.set(visibility + "/" + id, Buffer.from(bytes));
    return id;
  };
  imageStore.read = async (visibility, id) => {
    const bytes = objects.get(visibility + "/" + id);
    if (!bytes) throw Object.assign(new Error("Synthetic object missing"), { statusCode: 404 });
    return bytes;
  };
  imageStore.remove = async (visibility, id) => {
    objects.delete(visibility + "/" + id);
  };
}
