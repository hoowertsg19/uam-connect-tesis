import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const EXPECTED_TEXT =
  "Esta cuenta se comparte para la revisión. Si cambias su contraseña, los demás jueces podrían perder acceso. Para probar el registro o la recuperación, utiliza la identidad y el correo de prueba indicados para ese recorrido.";

test("el aviso de cuenta compartida en web_admin conserva el texto exacto y las pantallas mantienen sus acciones", () => {
  const noticeFile = fs.readFileSync(
    path.join(__dirname, "../components/admin/shared-review-notice.tsx"),
    "utf8",
  );
  assert.ok(noticeFile.includes(EXPECTED_TEXT));
  assert.ok(noticeFile.includes('role="note"'));

  const apiClient = fs.readFileSync(path.join(__dirname, "../lib/apiClient.ts"), "utf8");
  assert.ok(apiClient.includes("sharedReviewAccount?: boolean"));

  for (const rel of [
    "../app/dashboard/configuracion/page.tsx",
    "../app/cambiar-contrasena/page.tsx",
    "../app/recuperar-contrasena/page.tsx",
  ]) {
    const content = fs.readFileSync(path.join(__dirname, rel), "utf8");
    assert.ok(content.includes("SharedReviewNotice"), `${rel} debe renderizar SharedReviewNotice`);
  }

  const recovery = fs.readFileSync(
    path.join(__dirname, "../app/recuperar-contrasena/page.tsx"),
    "utf8",
  );
  assert.ok(recovery.includes("buzón habilitado"));
});
