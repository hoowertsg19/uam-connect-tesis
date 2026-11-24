# UAM Connect — T20: Matriz de QA, Evidencias y Clasificación de Riesgos

**Fecha de ejecución:** 2026-11-21
**Entorno de verificación SQL:** PostgreSQL 18.3 desechable (`127.0.0.1:55439` y `127.0.0.1:55440`, detenidos y eliminados tras el cierre)
**Estado de base habitual:** Intacta (`127.0.0.1:5432/bolsa_trabajo` nunca fue accedida)

---

## 1. Resumen exacto de pruebas ejecutadas después de las correcciones finales

| Plataforma / Suite | Comando / Contexto | Total | Aprobadas | Fallidas | Omitidas | Observación exacta |
| :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| **`backend_api` Unitarias** | `npm test` (`scripts/run-unit-tests.cjs`) | 279 | **241** | 0 | 38 | Las 38 omitidas requieren runner aislado / bandera opt-in / Docker / R2 vivo |
| **`backend_api` Dedicadas (12 suites PG18)** | `academics`, `T07`, `T08`, `T09`, `T11`, `T12`, `T13`, `T14`, `T15`, `T16`, `T17`, `T19` sobre PG18 `55439` | 12 suites | **73** | 0 | 0 | `ALL_DEDICATED_FAILURES=0` (`T09`: 27/27, `T11`: 8/8, `T17`: 8/8, `T16`: 7/7, `T12`: 6/6, etc.) |
| **`backend_api` Aisladas (`RUN_DATABASE_TESTS=1`)** | 18 archivos via `run-local-postgres-tests.cjs` (15 + 3 remediados) | 18 suites | **18/18 suites** | 0 | 0 | `student_profile_security` (6/6), `catalog_postgres` (1/1), `thesis_acceptance` (10/10) revalidados (`FAILED_FILES=0`) |
| **`backend_api` Regresiones históricas escalonadas (PG18)** | `T03` (`26->35`), `T06` (`27->35`), **`T10` (`30->35`)**, `T10.1` (`55439->55440` cifrado) | 4 suites | **48 subpruebas** | 0 | 0 | `T10`: **30/30** (`T10_EXIT=0`); `T10.1`: **12/12** (`T101_EXIT=0`); `T03`: **4/4**; `T06`: **2/2** |
| **`backend_api` Opt-in locales restantes** | `catalog_performance` (`RUN_CATALOG_BENCHMARK=1`), `staging_configuration` (`RUN_STAGING_CONFIG_TESTS=1`), `company-sector-inventory` | 3 suites | **10** | 0 | 0 | Benchmark (`1/1`: 250/1000/3000 vacantes), Staging Compose (`5/5`), Inventario T02 (`4/4`) |
| **`backend_api` Laboratorio T20 integral (`t20-lab-verify.cjs`)** | Escenario limpio 35 + privilegios SQL + respaldo/restauración nativos `55439->55440` + 18 puntos transversales + smoke preflight/health/ready | 3 bloques | **3/3 bloques** | 0 | 0 | `PASS [1]`, `PASS [2]`, `PASS [3]`, `T20_LAB_VERIFY_ALL_PASSED=1`, `LAB_VERIFY_EXIT=0` |
| **`app_movil` (Flutter)** | `flutter analyze`, `flutter test`, `flutter test --dart-define=PARTICIPANT_CIF_LOGIN=true`, `flutter build apk --debug` | 542 + 30 | **542 + 30** | 0 | 0 | `0` issues en analyze; APK debug compilado (`46,0s`); sin dispositivo Android físico conectado |
| **`app_web` (Next.js participante)** | `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` | 150 | **150** | 0 | 0 | `30` archivos Vitest, `0` errores lint/TS, `45/45` rutas construidas |
| **`app_web` E2E en PG18 `55439`** | `run-t19-web-e2e.mjs`, `run-m02b-e2e.mjs`, `run-m07-browser-e2e.mjs` | 3 suites | **3/3** | 0 | 0 | M07: `11` redirecciones `307` + **Chromium `158.0.8127.36` PASS** (`320`–`1440` px al `100%`/`200%`); Firefox/WebKit **`UNAVAILABLE`** |
| **`web_admin` (Next.js Admin)** | `npm test`, `npx tsc --noEmit`, `npm run lint`, `npm run build` | 68 | **68** | 0 | 0 | `0` errores TS/lint, `20/20` rutas Next.js `16.4.6` compiladas |

---

## 2. Clasificación integral de las 38 pruebas omitidas de `npm test`

Durante `npm test` (`scripts/run-unit-tests.cjs`), 38 pruebas se reportaron como omitidas porque el runner unitario no levanta PostgreSQL aislado ni habilita credenciales externas. En T20 se clasificaron y verificaron individualmente:

### A. Ejecutadas y aprobadas en PostgreSQL 18 desechable / entorno aislado (36 de 38)
1. **Regresiones históricas con migración escalonada (4):**
   - `t03_academic_roster.test.js` (`RUN_T03_DATABASE_TESTS=1`, `26 -> 35`, incluye `VALIDATE CONSTRAINT` FK): **4/4 aprobadas**.
   - `academic_grades.test.js` (`RUN_T06_DATABASE_TESTS=1`, `27 -> 35`, incluye `VALIDATE CONSTRAINT` FK): **2/2 aprobadas**.
   - `private_personal_profile_postgres.test.js` (`RUN_T10_DATABASE_TESTS=1`, `30 -> 35`, **regresión obligatoria Sección 10** con semilla `historical-t10` / CIF `00100001`): **30/30 aprobadas**.
   - `registration_personal_profile_postgres.test.js` (`RUN_T101_DATABASE_TESTS=1`, respaldo y restauración cifrada `55439 -> 55440`): **12/12 aprobadas**.
2. **Suites de rol dedicado por tarea (12):** `academic_enrollments.test.js` (`2`), `internship_http_postgres.test.js` (`1`), `internship_employment_postgres.test.js` (`1`), `institutional_internship_report_postgres.test.js` (`27`), `cv_http_postgres.test.js` (`8`), `participant_schedule.test.js` (`6`), `schedule_extraction_postgres.test.js` (`4`), `company_sectors_postgres.test.js` (`3`), `company_profile_edit_postgres.test.js` (`5`), `company_identity_changes_postgres.test.js` (`7`), `company_operations.test.js` (`8`), `t19_free_domain_postgres.test.js` (`1`) — **todas aprobadas (`0` fallidas)**.
3. **Suites aisladas `RUN_DATABASE_TESTS=1` (18):** `admin_management_postgres.test.js`, `admin_workspace_postgres.test.js`, `application_notifications_postgres.test.js`, `authorization_http_postgres.test.js`, `catalog_postgres.test.js`, `commit_outcome_postgres.test.js`, `company_community_postgres.test.js`, `core_postgres.test.js`, `legacy_migration.test.js`, `participant_preferences_postgres.test.js`, `privacy_policy_postgres.test.js`, `push_notifications_postgres.test.js`, `registration_review_postgres.test.js`, `remediation_def01_def02_postgres.test.js`, `remediation_def03_def05_postgres.test.js`, `security_postgres.test.js`, `student_profile_security_postgres.test.js`, `thesis_acceptance.test.js` — **18/18 archivos aprobados (`FAILED_FILES=0`)**.
4. **Opt-in locales adicionales (2):** `catalog_performance_postgres.test.js` (`RUN_CATALOG_BENCHMARK=1`: **1/1**) y `staging_configuration.test.js` (`RUN_STAGING_CONFIG_TESTS=1`: **5/5**).

### B. Omitidas permanentemente en laboratorio local sin Docker/nube (2 de 38)
- `backup_roundtrip_postgres.test.js`: requiere contenedor Docker externo (`UAM_TEST_PG_CONTAINER`); **su funcionalidad fue verificada directamente de forma nativa** con [`scripts/backup-restore.js`](../backend_api/scripts/backup-restore.js) (`pg_dump`/`pg_restore`) entre PostgreSQL 18 `55439 -> 55440` (`40` tablas, cabecera `PGDMP`, `pg_restore --list`, validación de integridad FK/binarios y rechazo de destino ocupado `DATABASE_DESTINATION_NOT_EMPTY` o archivo alterado `HASH_MISMATCH`).
- `r2_images_postgres.test.js`: requiere `RUN_R2_IMAGE_TESTS=1` y credenciales/bucket reales de Cloudflare R2; **omitida deliberadamente** conforme a la prohibición de no tocar servicios externos reales en T20.

---

## 3. Verificación de base de datos PostgreSQL 18, migraciones y privilegios mínimos

- **Escenario A (instalación limpia desde cero):** Las **35 migraciones** en `backend_api/prisma/migrations/` se aplicaron en secuencia limpia con usuario migrador (`uam_lab_migrator`), seguidas de una segunda ejecución de `prisma migrate deploy` que confirmó estado **idempotente sin pendientes**.
- **Escenario B (actualizaciones históricas acumuladas):** Verificado en T03 (`26->35`), T06 (`27->35`), T10 (`30->35`) y T10.1 (`55439->55440`). En `T10` se comprobó que `StudentProfile` conserva datos previos tras aplicar la migración `#31` (`t10_private_personal_profile`) y las posteriores `#32`–`#35`, y que la captura privada opcional persiste cifrada por AES-256-GCM.
- **Separación de roles con privilegios mínimos (Sección 12):** Verificada con consultas SQL directas en PostgreSQL 18:
  - Rol **`uam_lab_runtime`:** DML permitido en tablas operativas; `CREATE TABLE` denegado (`SQLSTATE 42501: permission denied for schema public`); lectura de `_prisma_migrations` denegada (`SQLSTATE 42501: permission denied for table _prisma_migrations`).
  - Rol **`uam_lab_backup`:** conectado con `default_transaction_read_only = on`; `INSERT` denegado (`SQLSTATE 25006: cannot execute INSERT in a read-only transaction`).
  - Rol **`uam_lab_migrator`:** único propietario autorizado para ejecutar `prisma migrate deploy`.

---

## 4. Defectos remediados durante T20 (evidencia de cambio y reverificación)

1. **[P1 — Aislamiento de pruebas] [`backend_api/scripts/run-local-postgres-tests.cjs`](../backend_api/scripts/run-local-postgres-tests.cjs):**
   - *Causa raíz:* `require('dotenv').config()` cargaba incondicionalmente `backend_api/.env` al runner padre y no depuraba variables de proveedores externos (`R2_*`, `IMAGE_STORAGE_PROVIDER`, `FIREBASE_*`, `FCM_*`, `SUPABASE_*`, `PRIVATE_PERSONAL_PROFILE_*`), permitiendo fugas de configuración real del desarrollador hacia pruebas aisladas (por ejemplo `student_profile_security_postgres.test.js` intentando conectar a R2 real cuando `.env` tenía `IMAGE_STORAGE_PROVIDER=r2`).
   - *Corrección:* Solo carga `.env` (respetando `DOTENV_CONFIG_PATH`) si no existe `DATABASE_URL` en el entorno y excluye dichas variables antes de lanzar los procesos hijos. *Reverificación:* `ISOLATED_FILES=3 FAILED_FILES=0`.
2. **[Test/Migración > 31] [`backend_api/tests/registration_personal_profile_postgres.test.js`](../backend_api/tests/registration_personal_profile_postgres.test.js) (línea 64):**
   - *Causa raíz:* `restoreEncryptedDatabase` exigía `migrations.total === 31` en lugar de `>= 31`, fallando tras existir 35 migraciones. *Corrección:* `assert.ok(migrations.total >= 31)`. *Reverificación:* `12/12 pass`.
3. **[Aislamiento de proveedor] [`backend_api/tests/student_profile_security_postgres.test.js`](../backend_api/tests/student_profile_security_postgres.test.js) (línea 32):**
   - *Causa raíz:* Fijación explícita de `process.env.IMAGE_STORAGE_PROVIDER = 'cloudinary'` antes de importar `src/index.js` para ejercitar los mocks de Cloudinary. *Reverificación:* `6/6 pass`.
4. **[Incompatibilidad T17 en snapshot] [`backend_api/tests/catalog_postgres.test.js`](../backend_api/tests/catalog_postgres.test.js) (línea 114):**
   - *Causa raíz:* Copiaba columnas de `Job` a `db.jobVersion.create`, incluyendo `reactivationReviewRequired` añadido solo a `Job` en la migración #35 (T17). *Corrección:* Desestructurar `reactivationReviewRequired` junto a los metadatos excluidos antes de crear `JobVersion`. *Reverificación:* `1/1 pass`.
5. **[Aserción desfasada por privacidad T11] [`backend_api/tests/thesis_acceptance.test.js`](../backend_api/tests/thesis_acceptance.test.js) (línea 619):**
   - *Causa raíz:* La respuesta HTTP ya enmascara `appliedCvUrl` (`/api/participants/applications/:id/cv`), mientras `Application.appliedCvUrl` en base de datos almacena `replacedDoc.storageKey` (`CvDocument.storageKey`). *Corrección:* Verificar ambos contratos explícitamente. *Reverificación:* `10/10 pass`.

---

## 5. Auditoría de seguridad y credenciales (`SEC-01`)

| Área analizada | Resultado de la auditoría | Clasificación |
| :--- | :--- | :---: |
| **JWT & Sesiones** | `authVersion` validado en cada petición; cambio de contraseña y suspensión administrativa revocan o bloquean tokens activos (`401 SESSION_REVOKED`, `403 COMPANY_SUSPENDED`); `JWT_SECRET` y `OTP_SECRET` obligan >=32 caracteres e independencia (`runtimeSecurity.js`) | Cumple (bajo custodia de secretos externos) |
| **OTP & Recuperación** | Caducidad 15 min, máximo 5 intentos, enfriamiento de reenvío, prevención de enumeración de cuentas en `forgot-password` | Cumple |
| **Límites de tasa (`Rate Limit`)** | Por IP+CIF (`10/15m`), por usuario (`240/60s` lectura, `90/60s` escritura, `20/15m` carga, `12/60s` operaciones costosas) y global IP (`1200/60s`). *Nota:* en memoria por instancia (válido para nodo único en piloto; requeriría almacén compartido en multi-instancia) | **P2** (solo si escala horizontal) |
| **IDOR / BOLA / Integridad de empresa** | `requireCompany` + verificación de dueño en vacantes/postulaciones/CVs, `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store`, doble admin requerido en cambios de identidad T16 | Cumple |
| **CORS & Cabeceras** | `Helmet` activo; `src/index.js` bloquea arranque en producción si `CORS_ORIGIN` no es HTTPS válido o si `AI_EXTERNAL_ENABLED=true` | Cumple |
| **Datos privados T10** | Cifrado autenticado AES-256-GCM (`StudentPersonalInformation`), nunca devuelto en catálogos públicos/empresas; **no activar `PRIVATE_PERSONAL_PROFILE_ENABLED=true` sin aprobación legal y custodia KMS/Secret Manager** | **P0 institucional** |
| **Credenciales `SEC-01`** | Roles locales PostgreSQL rotados en `rotate-sec01-local-postgres.cjs`; `check-sec01-retired-credentials.cjs` custodia detección contra históricos `sec01.previous-*.dpapi` para SMTP Gmail, Gemini y Cloudinary. Las llaves reales de piloto siguen dependiendo del operador de infraestructura | **P0 externo** |

---

## 6. Clasificación consolidada de hallazgos abiertos (`P0`–`P3`)

| Prioridad | Identificador | Hallazgo | Alcance / Impacto | Estado en T20 |
| :---: | :--- | :--- | :--- | :--- |
| **P0** | `EXT-SEC01` | Rotación y provisión efectiva de credenciales piloto nuevas (SMTP institucional, Supabase/R2 privado, Cloudinary/R2 público, FCM si se activa, `JWT_SECRET`, `OTP_SECRET`) verificando no coincidencia con retiradas SEC-01 | Sin esto no debe habilitarse tráfico real | Abierto (externo/operador) |
| **P0** | `INST-T10-PRIV` | Compuertas de privacidad: `PRIVACY_POLICY_APPROVED=true` + metadatos legales obligatorios (`privacyPolicy.js` bloquea todo registro con `503 PRIVACY_NOT_READY` si falta); T10 requiere base legal, propósitos (`ETHNICITY`, `DISABILITY`), lectores admin designados, retención y custodia KMS/Secret Manager de `PRIVATE_PERSONAL_PROFILE_KEY` | Bloquea registros o uso legal de datos sensibles T10 | Abierto (decisión institucional) |
| **P0** | `OPS-R2-QPDF` | Documentos privados (CVs/horarios) operan actualmente sobre `local`/`supabase` (`CV_STORAGE_DRIVER`); falta adaptador `r2` si el piloto exige R2 para PDFs, más validación de bucket privado real y presencia de `qpdf` en el host/contenedor final (`backend_api/Dockerfile` ya lo incluye; Windows dev no) | Evita fallos `500` de validación PDF o exposición pública | Abierto (arquitectura/infra) |
| **P1** | `INFRA-COMPOSE-M07` | [`docker-compose.pilot.yml`](../docker-compose.pilot.yml) todavía referencia `./app_movil/build/web` en Caddy y no declara servicio `app_web` Next.js (M07) ni las banderas explícitas `PARTICIPANT_CIF_LOGIN`, `ACADEMIC_ENROLLMENTS_ENABLED`, `ACADEMIC_GRADES_ENABLED`, `ACADEMIC_GRADE_SCALES`, `INTERNSHIP_*` | Impediría exponer la plataforma web participante M07 y módulos T04–T17 en despliegue Docker piloto tal como está el archivo | Abierto (ajustar previo al piloto) |
| **P1** | `INST-MAIL-DNS` | Verificación en producción de SPF, DKIM y DMARC para el dominio remitente de OTPs y notificaciones sin usar Gmail personal heredado | Riesgo de spam o rechazo de OTP `@uamv.edu.ni` | Abierto (TI UAM) |
| **P1** | `INST-CATALOGS` | Confirmación oficial de códigos de carrera (`AcademicProgram`), estados académicos, escala numérica (`ACADEMIC_GRADE_SCALES`) y existencia/criterio de regularización de cuentas históricas previas con correo no `@uamv.edu.ni` si existieran en la BD destino | Sin escalas válidas `T06` no califica promedios; cuentas externas históricas se preservan pero requieren decisión de soporte | Abierto (Registro Académico / Rectoría) |
| **P2** | `QA-DEVICES-A11Y` | Sin dispositivo Android físico conectado en la sesión actual (`Pixel_3a` disponible como AVD, probado en T18); Playwright Firefox (`firefox-1572`) y WebKit (`webkit-2388`) ausentes localmente; pendiente verificación manual NVDA | Cobertura completa en Chromium/emulación/tests automatizados, incompleta en navegadores secundarios y hardware físico | Abierto (QA pre-piloto) |
| **P2** | `ARCH-RATE-MEM` | Limitadores de tasa en memoria (`express-rate-limit` / `participantCifLogin.js`); no comparten estado entre múltiples réplicas HTTP | Aceptable para instancia única de piloto; migrar a Redis antes de escalar horizontalmente | Documentado |
| **P3** | `DOC-PLAN-MAESTRO` | Ausencia histórica de `docs/PLAN_MAESTRO_NUEVA_ITERACION_UAM_CONNECT.md` | Sin impacto funcional; trazado frente a contratos reales `T01`–`T19` | Documentado |
