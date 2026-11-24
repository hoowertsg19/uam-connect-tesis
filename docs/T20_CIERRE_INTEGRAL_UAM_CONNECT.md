# UAM Connect — T20: Cierre Técnico Integral y Evaluación para Piloto Institucional

**Fecha de cierre T20:** 2026-11-21
**Repositorio:** `D:\bolsa_trabajo_uam`
**Alcance evaluado:** Tareas `T01`–`T19` + Rollback funcional de `T19` + Auditoría de seguridad, base de datos PostgreSQL 18, clientes (`app_movil`, `app_web`, `web_admin`) y preparación operativa.

> [!IMPORTANT]
> **Veredictos duales separados (no confundir implementación local con autorización de despliegue):**
> - **A. Estado técnico T20:** **`COMPLETADO`**
> - **B. Estado de preparación para piloto:** **`GO CONDICIONAL`**
>
> *No se ejecutó ningún despliegue, no se tocó la base habitual de desarrollo (`127.0.0.1:5432/bolsa_trabajo`), no se leyeron ni expusieron valores de `backend_api/.env`, y no se invocaron proveedores externos reales (SMTP, Gemini, Cloudinary, Cloudflare R2, Supabase ni FCM).*

---

## 1. Resumen ejecutivo y alcance real

1. **Verificación del documento maestro:** El archivo `docs/PLAN_MAESTRO_NUEVA_ITERACION_UAM_CONNECT.md` no existe en el repositorio (`ausente`). De acuerdo con la regla de alcance de T20, **no se reconstruyó ni se inventaron requisitos**; la auditoría y la matriz de trazabilidad se apoyaron en la documentación verificable `docs/CONTRATO_T01_IDENTIDAD_ACADEMICA.md` a `docs/T19_ROLLBACK_DOMINIO_INSTITUCIONAL.md`, `backend_api/prisma/schema.prisma` (35 migraciones), código fuente y suites automatizadas reales.
2. **Estado tras el Rollback funcional de T19 (`docs/T19_ROLLBACK_DOMINIO_INSTITUCIONAL.md`):**
   - [`docs/T19_ROLLBACK_DOMINIO_INSTITUCIONAL.md`](T19_ROLLBACK_DOMINIO_INSTITUCIONAL.md) constituye la especificación vigente; [`docs/T19_CORREOS_DOMINIO_LIBRE_CIF.md`](T19_CORREOS_DOMINIO_LIBRE_CIF.md) se conserva exclusivamente como antecedente histórico.
   - Toda nueva alta de participantes `STUDENT` y `ALUMNI` exige correo terminado exactamente en `@uamv.edu.ni` (normalizado con `trim().toLowerCase()`, rechazando `@gmail.com`, `@outlook.com`, `@yahoo.com`, `@empresa.com`, subdominios como `@sub.uamv.edu.ni` y dominios parecidos como `@uamv.edu.ni.ejemplo.com`), con mensaje unificado: `"Debes utilizar tu correo institucional @uamv.edu.ni"`.
   - `COMPANY` y `ADMIN` conservan correos sintácticamente válidos de cualquier dominio.
   - El **CIF textual de 8 dígitos** (con ceros iniciales) continúa siendo la identidad académica única e inmutable.
   - Las cuentas participantes históricas con correo externo previas al rollback **no se eliminan ni bloquean automáticamente** en inicio de sesión o recuperación de contraseña.
3. **Resumen de evidencia observada en T20 (sobre PG18 desechable en puertos `55439`/`55440` y clientes compilados localmente):**
   - **Backend unitarias (`npm test`):** `279` pruebas totales (`241` aprobadas, `0` fallidas, `38` omitidas por compuerta de aislamiento/entorno).
   - **Suites PostgreSQL 18 y entorno aislado:** de las `38` omitidas en `npm test`, **`36` suites fueron ejecutadas y aprobadas** (`0` fallidas) en clústeres PostgreSQL 18 desechables (`55439`/`55440`) o validación local (`staging_configuration`), incluyendo las **4 regresiones de actualización histórica desde migraciones anteriores hasta las 35 vigentes** (`T03`, `T06`, **`T10` obligatorio de la Sección 10 con `30/30` subpruebas**, y `T10.1` `12/12` respaldo/restauración cifrada), las 12 suites de rol dedicado, las 18 suites `RUN_DATABASE_TESTS=1`, el benchmark de catálogo (`1/1`) y el inventario de sectores (`4/4`). Quedaron omitidas de forma justificada **`2`** suites (`backup_roundtrip_postgres.test.js`, por requerir contenedor Docker `UAM_TEST_PG_CONTAINER`, cuyo equivalente real se probó de forma nativa con `scripts/backup-restore.js` entre PG18 `55439 -> 55440`; y `r2_images_postgres.test.js`, que requiere credenciales reales de Cloudflare R2).
   - **Defectos remediados durante T20:** Se corrigió un defecto **P1 real de aislamiento** en [`backend_api/scripts/run-local-postgres-tests.cjs`](../backend_api/scripts/run-local-postgres-tests.cjs) (donde `dotenv.config()` cargaba `.env` sobre entornos aislados y dejaba pasar `IMAGE_STORAGE_PROVIDER`/`R2_*`/`FIREBASE_*`/`SUPABASE_*`/`PRIVATE_PERSONAL_PROFILE_*`), además de 4 ajustes de pruebas/aserciones desfasadas tras T11/T17/35 migraciones en [`registration_personal_profile_postgres.test.js`](../backend_api/tests/registration_personal_profile_postgres.test.js), [`student_profile_security_postgres.test.js`](../backend_api/tests/student_profile_security_postgres.test.js), [`catalog_postgres.test.js`](../backend_api/tests/catalog_postgres.test.js) y [`thesis_acceptance.test.js`](../backend_api/tests/thesis_acceptance.test.js).
   - **Migraciones, privilegios mínimos, respaldo/restauración y prueba transversal de 18 puntos:** Verificados con éxito en `t20-lab-verify.cjs` (`PASS [1]`, `PASS [2]`, `PASS [3]`, `T20_LAB_VERIFY_ALL_PASSED=1`).
   - **Flutter (`app_movil`):** `flutter analyze` (`0` issues), `flutter test` (`+542` aprobadas), `flutter test --dart-define=PARTICIPANT_CIF_LOGIN=true` (`+30` aprobadas), `flutter build apk --debug` exitoso (`Exit 0`). *Pendiente físico:* no había dispositivo Android conectado por USB (`adb devices` vacío).
   - **Next.js (`app_web`):** `lint` (`0` errores), `typecheck` (`0`), `vitest run` (`30` archivos / `150` aprobadas), `npm run build` (`45` rutas compiladas). E2Es en PG18 `55439`: `run-t19-web-e2e.mjs`, `run-m02b-e2e.mjs` y `run-m07-browser-e2e.mjs` (`11` redirecciones HTTP 307 + Chromium `158.0.8127.36` en `320/390/768/1024/1440` px al `100%`/`200%`) aprobados; Firefox y WebKit reportados `UNAVAILABLE` por ausencia de binarios en el equipo.
   - **Web Admin (`web_admin`):** `npm test` (`68` aprobadas), `npx tsc --noEmit` (`0`), `npm run lint` (`0`), `npm run build` (`20` rutas Next.js `16.4.6`).

---

## 2. Matriz integral de inventario y trazabilidad (`T01`–`T19` + Rollback)

| Tarea | Funcionalidad | Modelos afectados (Prisma) | Endpoints / Rutas principales | Superficie Flutter (`app_movil`) | Superficie Next.js (`app_web`) | Superficie Web Admin (`web_admin`) | Estado técnico | Evidencia de pruebas |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **T01** | Contratos de identidad académica e intercambio Zod | *(Contrato Zod previo a BD: [`academicIdentity.cjs`](../backend_api/contracts/academicIdentity.cjs))* | Contrato transversal de identidad, matrícula, promedio y pasantía | Contratos de sesión y perfil | Contratos en `src/types/api.ts` | Contratos administrativos | **Completado** | [`academic_identity_contract.test.js`](../backend_api/tests/academic_identity_contract.test.js) (incluido en `241` unitarias) |
| **T02** | Inventario de sectores empresariales | `CompanyProfile`, `Job`, `JobVersion` | `/api/company/profile`, `/api/company/jobs`, `/api/jobs`, `/api/admin/reports` | Formularios de empresa y filtros | Catálogo participante | Gestión de empresas/reportes | **Completado** | [`docs/tests/company-sector-inventory.test.cjs`](../docs/tests/company-sector-inventory.test.cjs) (`4/4` pass) |
| **T03** | Padrón institucional multicarrera | `InstitutionalRecord`, `InstitutionalRosterVersion`, `AcademicProgram`, `AcademicEnrollment`, `AcademicEnrollmentObservation`, `ActivityLog` | `POST /api/admin/institutional-records/import`, `GET /api/admin/institutional-records?includeAcademic=true` | Alta participante vinculada al padrón | Alta participante vinculada al padrón | Importación XLSX y modal de cotejo en `/dashboard/usuarios` | **Completado** | [`t03_academic_roster.test.js`](../backend_api/tests/t03_academic_roster.test.js) (`4/4` en PG18 con actualización desde migración `#26` a `#35`) |
| **T04** | Inicio de sesión con CIF (8 dígitos textuales) + límite IP/CIF | `User`, `StudentProfile` | `POST /api/auth/login` (`cif` o `email`, `PARTICIPANT_CIF_LOGIN=true`) | `LoginScreenStudent`, `web_login_form.dart` (`--dart-define=PARTICIPANT_CIF_LOGIN=true`) | `AuthLoginView` (`NEXT_PUBLIC_PARTICIPANT_CIF_LOGIN=true`) | No altera login admin por correo | **Completado** | [`participant_cif_login.test.js`](../backend_api/tests/participant_cif_login.test.js) + Flutter `+30` flag + `app_web` Vitest + M07 |
| **T05** | Formación académica multicarrera por matrícula | `AcademicProgram`, `AcademicEnrollment`, `AcademicEnrollmentObservation`, `StudentProfile` | `GET /api/profile/student/academic-enrollments`, `GET /api/profile/student` | Perfil participante / formación académica | Perfil participante (`app_web`) | Detalle de padrón y matrículas | **Completado** | [`academic_enrollments.test.js`](../backend_api/tests/academic_enrollments.test.js) (`2/2` pass en PG18) + `t20-lab-verify` |
| **T06** | Promedios verificados y consentimiento granular por postulación | `AcademicEnrollmentObservation`, `AcademicGradeConsent`, `Application` | `GET /api/profile/student/academic-enrollments/:enrollmentId/grade-consents`, `PUT .../grade-consents/:applicationId`, vistas empresa | Gestión de consentimientos académicos | Control de consentimientos en postulaciones | Supervisión y trazabilidad | **Completado** *(requiere escalas `ACADEMIC_GRADE_SCALES`)* | [`academic_grades.test.js`](../backend_api/tests/academic_grades.test.js) (`2/2` en PG18 `#27 -> #35`) + `t20-lab-verify` |
| **T07** | Exclusividad y ciclo de vida de pasantías (`CURRICULAR` / `NON_CURRICULAR`) | `InternshipClassification`, `InternshipPlacement`, `Application`, `JobVersion` | `PUT /api/admin/internship-classifications/:jobVersionId`, `POST /api/admin/internships/:applicationId/decision` (`START`/`COMPLETE`/`CANCEL`) | Postulación y estado de pasantía | Postulación con matrícula y seguimiento | `/dashboard/pasantias` | **Completado** | [`internship_http_postgres.test.js`](../backend_api/tests/internship_http_postgres.test.js) (`1/1` pass) + `t20-lab-verify` |
| **T08** | Resultado laboral posterior a pasantía y correcciones | `InternshipEmploymentRevision`, `InternshipPlacement` | `PUT /api/company/internships/:applicationId/employment`, corrección administrativa | Vista informativa participante | Vista informativa participante | `internship-employment.tsx` en `/dashboard/pasantias` | **Completado** | [`internship_employment_postgres.test.js`](../backend_api/tests/internship_employment_postgres.test.js) (`1/1` pass) + `t20-lab-verify` |
| **T09** | Reportes institucionales de pasantías y graduados (JSON + XLSX/PDF) | `InternshipPlacement`, `InternshipEmploymentRevision`, `AcademicEnrollment` | `GET /api/admin/reports?section=internships`, `GET /api/admin/reports/export` | N/A | N/A | `/dashboard/reportes` (`internship-report-section.tsx`) | **Completado** | [`institutional_internship_report_postgres.test.js`](../backend_api/tests/institutional_internship_report_postgres.test.js) (`27/27` pass en PG18) |
| **T10 / T10.1** | Datos personales privados cifrados (AES-256-GCM en BD) y captura en registro | `StudentPersonalInformation`, `StudentProfile`, `SystemSetting` | `GET/PATCH /api/profile/student/personal-information`, `/api/auth/register/student` (según política vigente) | Captura/consulta opcional segura | Registro/perfil según estado de bandera | Lectura autorizada / auditoría | **Completado técnicamente; bloqueado por requisitos institucionales** | [`private_personal_profile_postgres.test.js`](../backend_api/tests/private_personal_profile_postgres.test.js) (`30/30` `#30 -> #35`) + [`registration_personal_profile_postgres.test.js`](../backend_api/tests/registration_personal_profile_postgres.test.js) (`12/12` `55439->55440`) |
| **T11** | CV multiformato PDF privado y enlace seguro por postulación | `StudentProfile`, `Application`, `ApplicationEvent`, `FileUploadIntent` | `POST/PATCH/GET/DELETE /api/profile/student/cv`, `GET /api/participants/applications/:id/cv`, `GET /api/company/applications/:id/cv` | Selector/visor seguro (`cv_opener_*`) | Carga/descarga autenticada | Auditoría | **Completado** *(en prod exige `qpdf` + storage privado)* | [`cv_http_postgres.test.js`](../backend_api/tests/cv_http_postgres.test.js) (`8/8` pass) + `thesis_acceptance.test.js` (`10/10`) + `t20-lab-verify` |
| **T12** | Horarios de clases, disponibilidad laboral y PDF de horario | `ParticipantWeeklySchedule`, `ParticipantScheduleBlock`, `AcademicScheduleDocument` | `GET /api/profile/student/schedule`, `POST/PATCH/DELETE .../classes`, `GET/PUT .../availability`, `PUT/GET/DELETE .../document` | Gestión de horario semanal | Gestión de horario y disponibilidad | N/A directo | **Completado** | [`participant_schedule.test.js`](../backend_api/tests/participant_schedule.test.js) (`6/6` pass en PG18) + `t20-lab-verify` |
| **T13** | Importación asistida de horario con IA (Gemini / simulado) y confirmación atómica | `ParticipantWeeklySchedule`, `ParticipantScheduleBlock` | `GET /api/profile/student/schedule/import`, `POST .../analyze`, `POST .../review`, `POST .../confirm` | Flujo asistido sujeto a bandera | Flujo de revisión y confirmación | N/A | **Completado (Safe-Off por defecto)** | [`schedule_extraction_postgres.test.js`](../backend_api/tests/schedule_extraction_postgres.test.js) (`4/4` con proveedor simulado) + `t20-lab-verify` (verifica estado apagado) |
| **T14** | Catálogo oficial de sectores empresariales | `CompanyProfile`, `Job`, `JobVersion` | `/api/company/profile`, `/api/jobs`, `/api/admin/reports` | Filtros y vistas empresa | Filtros y formularios | Filtros y reportes | **Completado** | [`company_sectors_postgres.test.js`](../backend_api/tests/company_sectors_postgres.test.js) (`3/3` pass) + `company_sectors.test.js` |
| **T15** | Edición de perfil empresarial con control de revisión y auditoría | `CompanyProfile`, `ActivityLog` | `GET/PUT /api/company/profile`, galería (`.../gallery`) e imagen | Edición de perfil empresa | N/A (superficie participante) | Vista empresa en `/dashboard/empresas` | **Completado** | [`company_profile_edit_postgres.test.js`](../backend_api/tests/company_profile_edit_postgres.test.js) (`5/5` pass) |
| **T16** | Solicitudes de cambio de identidad empresarial (`companyName`, `nif`) | `CompanyIdentityChange`, `CompanyProfile`, `ActivityLog` | `GET/POST /api/company/profile/identity-changes`, `POST .../cancel`, `POST /api/admin/workspace/companies/identity-changes/:id/decision` | Solicitudes en perfil empresa | N/A | `company-identity-review.tsx` en `/dashboard/empresas` | **Completado** | [`company_identity_changes_postgres.test.js`](../backend_api/tests/company_identity_changes_postgres.test.js) (`7/7` pass) + `t20-lab-verify` |
| **T17** | Suspensión y reactivación operativa de empresas (`ENABLED` / `SUSPENDED`) | `CompanyProfile`, `CompanyOperationEvent`, `Job`, `InternshipPlacement` | `GET /api/company/operation-status`, `PATCH /api/admin/workspace/companies/:companyProfileId/operation-status` | Bloqueo `COMPANY_SUSPENDED` | Vacantes ocultas / empresa suspendida | `company-operation-card.tsx` en `/dashboard/empresas` | **Completado** | [`company_operations.test.js`](../backend_api/tests/company_operations.test.js) (`8/8` pass) + `t20-lab-verify` |
| **T18** | QA integrado, paridad M07 (`app_web` vs rutas Web Flutter) y Android | Todas las anteriores (`35` migraciones) | Todos los grupos `/api/*` | Redirecciones M07 en `router.dart` / `web_route_policy.dart` | Portal participante completo (`45` rutas) | Panel completo (`20` rutas) | **Completado** *(sin prueba en teléfono físico)* | [`run-m07-browser-e2e.mjs`](../app_web/tests/e2e/run-m07-browser-e2e.mjs) (`Chromium` PASS), `app_movil` (`542`), `app_web` (`150`), `web_admin` (`68`) |
| **T19 + Rollback** | Política de correo `@uamv.edu.ni` obligatoria para `STUDENT`/`ALUMNI`, libre para `COMPANY`/`ADMIN`, preservando seguridad T19 e históricos | `User`, `StudentProfile`, `InstitutionalRecord`, `EmailVerificationChallenge` | `POST /api/auth/register/student`, `register/company`, `email-verification/confirm`, `login`, `forgot-password`, `reset-password` | `RegisterAuthScreen`, `V2StudentRegisterAuthView`, `LoginScreenStudent`, `registration_validation.dart` | `ParticipantRegisterView`, `validation.ts`, `verify-email` | `/terminos` y `/dashboard/usuarios` | **Completado (Regla vigente)** | [`t19_free_domain_postgres.test.js`](../backend_api/tests/t19_free_domain_postgres.test.js), [`run-t19-web-e2e.mjs`](../app_web/tests/e2e/run-t19-web-e2e.mjs), [`t19_free_domain_email_test.dart`](../app_movil/test/t19_free_domain_email_test.dart), `t20-lab-verify` |

---

## 3. Verificación transversal de 18 puntos (Sección 18)

Ejecutada íntegramente en T20 sobre el clúster PostgreSQL 18 desechable `55439` (`uam_t20_xplat`, `PASS [3]`, `T20_LAB_VERIFY_ALL_PASSED=1`) y contrastada con las pruebas de `app_movil`, `app_web` (Chromium) y `web_admin`:

| # | Verificación transversal | Resultado T20 observado |
| :---: | :--- | :--- |
| 1 | Registro completo de participante con verificación por correo (`@uamv.edu.ni` + OTP + review) | **APROBADO** (`201 -> 200`, correo normalizado desde mayúsculas) |
| 2 | Inicio de sesión por CIF de 8 dígitos en API, Next.js y Flutter (bandera activa) | **APROBADO** (`t20-lab-verify` + `app_movil` `+30` + `app_web` M07/Vitest) |
| 3 | Perfil multicarrera consistente tras sincronización del padrón (`SIS-01 ACTIVE`, `IND-02 ALUMNI`) | **APROBADO** (2 matrículas conciliadas para CIF `00200001`) |
| 4 | Carga privada de CV PDF (`T11`) y control de promedio/estado (`T06`) | **APROBADO** (`uploadCv` `200`, `grade-consents` y `CV` vinculados al `StudentProfile`) |
| 5 | Postulación a pasantía y descarga autorizada del CV únicamente por empresa dueña/participante | **APROBADO** (descarga HTTP `200`, `X-Content-Type-Options: nosniff`, bytes íntegros) |
| 6 | Aprobación empresarial, publicación de vacante/pasantía y aceptación de candidatura | **APROBADO** (incluye validación RN-10 `location` obligatorio en `HYBRID`/`ON_SITE`) |
| 7 | Reserva de pasantía en curso (`START`) y finalización (`COMPLETE`) en `T07` | **APROBADO** (`POST /admin/internships/:id/decision`) |
| 8 | Registro de resultado laboral (`HIRED` con fecha Managua civil) en `T08` | **APROBADO** (`PUT /company/internships/:id/employment`) |
| 9 | Horarios de clase/disponibilidad (`T12`) y extracción IA (`T13`) apagada por defecto | **APROBADO** (`GET .../schedule` `200`, `GET .../schedule/import` `enabled: false`, `analyze` rechazado) |
| 10 | Reportes institucionales JSON y exportación XLSX coherentes con las transacciones (`T09`) | **APROBADO** (`totals.current.hired === 1`, `totals.period.completed === 1`, `export?format=xlsx` `200`) |
| 11 | Suspensión empresarial (`SUSPENDED`) bloquea creación/acciones en sesión activa (`403 COMPANY_SUSPENDED`) | **APROBADO** |
| 12 | Preservación de histórico de pasantías, empleo e identidad ante suspensión y bloqueo de republicación automática (`reactivationReviewRequired=true`) | **APROBADO** |
| 13 | Solicitud y aprobación de cambio de identidad empresarial por segundo administrador (`T16`) | **APROBADO** (segregación `admin` vs `reviewer`) |
| 14 | Reactivación de empresa sin republicar automáticamente vacantes previas | **APROBADO** (`stillFlagged.reactivationReviewRequired === true`) |
| 15 | Recuperación de contraseña con revocación inmediata de JWT (`401 SESSION_REVOKED`) | **APROBADO** (re-login exitoso con nueva clave) |
| 16 | Rechazo de `@gmail.com`, `@outlook.com`, `@sub.uamv.edu.ni` y dominios parecidos en `STUDENT`/`ALUMNI` | **APROBADO** (HTTP `400`, más cobertura Flutter/Next/M02B/T19) |
| 17 | Aceptación de `@uamv.edu.ni` en altas `STUDENT`/`ALUMNI` | **APROBADO** |
| 18 | Aceptación de correos externos válidos para `COMPANY` y `ADMIN` | **APROBADO** (`talento@corporativo-ext.com` aprobado y operativo) |

---

## 4. Diseño de almacenamiento privado y plan de migración a Cloudflare R2

### A. Estado actual verificado en código
- **Imágenes (`backend_api/src/services/imageStorage.js`):** Ya cuenta con adaptador para **Cloudflare R2** (`IMAGE_STORAGE_PROVIDER=r2`) con buckets separados (`R2_PUBLIC_BUCKET=uam-connect-public` para galería/logos públicos de empresas y `R2_PRIVATE_BUCKET=uam-connect-private` para fotografías de participantes), validación previa con `sharp`, nombres aleatorios UUID `.jpg`, `IfNoneMatch: '*'` y `Cache-Control: no-store`.
- **Documentos privados PDF/XLSX (`backend_api/src/utils/cvStorage.js`, `participantSchedule.js`, `institutionalRosterSource.js`):**
  - Actualmente los CVs (`CvDocument`), constancias PDF de horario (`AcademicScheduleDocument`) y respaldos locales del padrón (`INSTITUTIONAL_ROSTER_DIR`) operan únicamente con `CV_STORAGE_DRIVER=local` o `CV_STORAGE_DRIVER=supabase` (`SUPABASE_CV_BUCKET=private-cvs` con `verifyPrivateBucket()` que aborta si el bucket es público).
  - La validación de PDF exige `qpdf` en `NODE_ENV=production` (`PDF_VALIDATION_MODE=qpdf`, incluido en [`backend_api/Dockerfile`](../backend_api/Dockerfile) mediante `apk add --no-cache openssl tini qpdf`, ausente en el host Windows de desarrollo), además de verificar magic bytes `%PDF-`, límite de 5 MiB (`MAX_PDF_BYTES`), SHA-256 y bitácora transaccional `FileUploadIntent`.
  - La descarga pasa obligatoriamente por rutas autenticadas (`/api/profile/student/cv/download`, `/api/participants/applications/:applicationId/cv`, `/api/company/applications/:applicationId/cv`, `/api/profile/student/schedule/document/download`) con `Content-Disposition: attachment` y `X-Content-Type-Options: nosniff`.

### B. Brecha detectada y diseño objetivo de migración para documentos privados en R2
1. **Alcance a migrar:** CVs PDF de participantes (`CvDocument`), documentos PDF de horario (`AcademicScheduleDocument`) y lotes XLSX del padrón institucional archivados (`InstitutionalRosterVersion`).
2. **Convención de almacenamiento y seguridad:**
   - Reutilizar el bucket privado **`R2_PRIVATE_BUCKET`** (`uam-connect-private`) con **acceso público bloqueado (sin dominio `r2.dev` público ni URLs pre-firmadas compartibles sin control)**.
   - Prefijos aislados por dominio documental:
     - `documents/cvs/{userId}/{uuid}.pdf`
     - `documents/schedules/{userId}/{uuid}.pdf`
     - `documents/rosters/{rosterVersionId}/{uuid}.xlsx`
   - Credenciales dedicadas S3-compatibles de R2 con permisos mínimos sobre `R2_PRIVATE_BUCKET` (`s3:PutObject`, `s3:GetObject`, `s3:DeleteObject`), independientes de `R2_PUBLIC_*`.
   - Encriptación en reposo administrada en R2 (SSE) y transporte obligatorio TLS (`https://`).
3. **Contrato transaccional y limpieza de huérfanos:**
   - Mantener sin cambios el registro previo en **`FileUploadIntent`** antes del `PutObject` (`IfNoneMatch: '*'`, `ContentType` estricto y `Metadata` con `sha256`), seguido del commit en PostgreSQL; si el commit falla o vence el intento sin confirmación, el recolector (`cleanupPendingIntents`) invoca `DeleteObject` en R2.
   - Mantener verificación previa con `qpdf` y prohibición estricta de adjuntar documentos en correos (`CV_ATTACHMENT_FORBIDDEN` en [`mailer.js`](../backend_api/src/utils/mailer.js)).
4. **Estrategia de coexistencia y migración sin tiempo de inactividad:**
   - Agregar `CV_STORAGE_DRIVER=r2` en `cvStorage.js` con soporte de lectura dual según esquema de `storageKey` o columna/prefijo (`local:`, `supabase:` o `r2:`) durante la transición.
   - Copiar objetos existentes verificando igualdad de `byteSize` y `sha256` antes de conmutar las lecturas y depurar orígenes anteriores solo tras ventana de retención verificada.

---

## 5. Auditoría de correo electrónico, SMTP y OTP

Verificada en [`backend_api/src/utils/mailer.js`](../backend_api/src/utils/mailer.js), [`notificationOutboxService.js`](../backend_api/src/services/notificationOutboxService.js), [`notificationWorker.js`](../backend_api/src/workers/notificationWorker.js), [`securityChallengeService.js`](../backend_api/src/services/securityChallengeService.js) y [`scripts/verify-mail.cjs`](../backend_api/scripts/verify-mail.cjs):
- **Modos soportados:** `smtp`, `local` y `disabled`. En entorno de pruebas/laboratorio, los correos se encolan/simulan de forma local sin invocar servidores SMTP externos.
- **Protección contra adjuntos sensibles:** `mailer.js` rechaza explícitamente adjuntos binarios cuando corresponde proteger CVs/documentos (`CV_ATTACHMENT_FORBIDDEN`).
- **Cola transaccional (`NotificationOutbox` + `notificationWorker.js`):** Lectura concurrente con `FOR UPDATE SKIP LOCKED`, backoff escalonado hasta 5 intentos (`1`, `5`, `15` y `60` minutos), resumen semanal programado para lunes `08:00` hora `America/Managua`, y escritura periódica de latido (`WORKER_HEARTBEAT_PATH`).
- **Flujo OTP (`EmailVerificationChallenge` / recuperación):**
  - Expiración de `15` minutos, límite máximo de `5` intentos por desafío y enfriamiento entre reenvíos.
  - Firma/hashing con `OTP_SECRET` (>= 32 caracteres, independiente de `JWT_SECRET` por [`runtimeSecurity.js`](../backend_api/src/config/runtimeSecurity.js)).
  - Prevención de enumeración en `/api/auth/forgot-password` (respuesta uniforme) y revocación inmediata de sesiones (`authVersion` incrementado -> `401 SESSION_REVOKED`) al cambiar contraseña.
  - Asunto restaurado conforme a rollback T19: `'Verifica tu correo institucional | UAM Connect'`.
- **Pendiente externo previo al piloto:** Validación DNS del dominio remitente institucional (`SPF`, `DKIM` y `DMARC` en `@uamv.edu.ni` o subdominio autorizado), credenciales SMTP dedicadas (sin reutilizar secreto retirado SEC-01) y ejecución controlada de `node scripts/verify-mail.cjs` en ventana autorizada.

---

## 6. Auditoría de IA / Gemini (`T13`) y activación segura

Verificada en [`backend_api/src/services/scheduleExtraction.js`](../backend_api/src/services/scheduleExtraction.js), [`scheduleExtractionController.js`](../backend_api/src/controllers/scheduleExtractionController.js), [`src/index.js`](../backend_api/src/index.js) y [`scripts/verify-ai.cjs`](../backend_api/scripts/verify-ai.cjs):
- **Compuerta Safe-Off verificada:**
  - En producción (`NODE_ENV === 'production'`), `src/index.js` L14 aborta el arranque si `AI_EXTERNAL_ENABLED === 'true'`.
  - `scheduleExtraction.js` exige tres condiciones simultáneas para operar extracción externa: `ACADEMIC_SCHEDULE_AI_ENABLED === 'true'`, `AI_EXTERNAL_ENABLED === 'true'` y `NODE_ENV !== 'production'`.
  - Comprobado en `t20-lab-verify.cjs` (`PASS [3]`): con las banderas apagadas, `GET /api/profile/student/schedule/import` responde `enabled: false` y `POST /api/profile/student/schedule/import/analyze` rechaza la operación.
- **Controles funcionales integrados:** Consentimiento explícito versionado (`schedule-extraction-v1`, `consent=true`, `scheduleOnly=true`), máximo `4` páginas PDF y `40` bloques, límite de `6` análisis cada `10` minutos por usuario, y emisión de ticket HMAC con TTL de `20` minutos antes de confirmar cambios en bloque horario.
- **Procedimiento futuro de activación controlada:** Solo si la institución aprueba uso de proveedor externo bajo contrato de privacidad: (1) actualizar la política en código/despliegue tras revisión legal de transferencia de PDFs de horario, (2) rotar y aislar `GEMINI_API_KEY` en gestor de secretos fuera de SEC-01, (3) validar el modelo (`GEMINI_MODEL`) mediante `verify-ai.cjs` con cuotas, alertas de gasto/latencia y exclusión de otros PII en el prompt.

---

## 7. Matriz de variables de entorno de producción / piloto

Basada en [`backend_api/.env.example`](../backend_api/.env.example), [`backend_api/scripts/pilot-preflight.cjs`](../backend_api/scripts/pilot-preflight.cjs), [`docker-compose.pilot.yml`](../docker-compose.pilot.yml) y clientes:

| Componente | Variable / Bandera | Estado requerido en piloto controlado | Fuente / Nota crítica |
| :--- | :--- | :--- | :--- |
| **Core Backend** | `NODE_ENV`, `PORT`, `DATABASE_URL` | `production`, `5000`, URI del rol `runtime` con privilegios mínimos | Validar con `pilot-preflight.cjs --profile=pilot` |
| **Criptografía y Auth** | `JWT_SECRET`, `OTP_SECRET`, `PARTICIPANT_CIF_LOGIN` | >=32 bytes aleatorios distintos entre sí; `true` para T04 | Nunca reutilizar valores `.env.example` ni SEC-01 |
| **Origen Web y Correo** | `CORS_ORIGIN`, `FRONTEND_URL`, `MAIL_MODE`, `MAIL_FROM`, `SMTP_*` | `https://...` estricto; `smtp` con SPF/DKIM/DMARC aprobados | `index.js` exige HTTPS en producción |
| **Privacidad y T10** | `PRIVACY_POLICY_APPROVED`, `PRIVACY_POLICY_VERSION`, `PRIVACY_CONTACT_EMAIL`, `PRIVACY_RESPONSIBLE`, `PRIVACY_RETENTION_DAYS`, `PRIVACY_PURPOSE`, `PRIVACY_NOTICE_TEXT` | **`true` y metadatos completos obligatorios** (de lo contrario `/auth/register/*` responde `503 PRIVACY_NOT_READY`); `PRIVATE_PERSONAL_PROFILE_ENABLED=false` hasta autorización UAM | [`privacyPolicy.js`](../backend_api/src/services/privacyPolicy.js) / `personalProfile.js` |
| **Banderas T05–T17** | `ACADEMIC_ENROLLMENTS_ENABLED`, `ACADEMIC_GRADES_ENABLED`, `ACADEMIC_GRADE_SCALES`, `INTERNSHIP_LIFECYCLE_ENABLED`, `INTERNSHIP_EMPLOYMENT_ENABLED`, `INSTITUTIONAL_INTERNSHIP_REPORTS_ENABLED` | Activar explícitamente según módulos habilitados y escalas oficiales aprobadas | **Hallazgo T20:** aún no declaradas en `docker-compose.pilot.yml` |
| **Almacenamiento privado** | `CV_STORAGE_DRIVER`, `PDF_VALIDATION_MODE`, `SUPABASE_*` o `R2_PRIVATE_*`, `IMAGE_STORAGE_PROVIDER` | `supabase` (transitorio) o `r2` tras implementar adaptador documental; **`qpdf` obligatorio** (ya incluido en `backend_api/Dockerfile`) | `verifyPrivateBucket` en `cvStorage.js` |
| **IA Segura** | `AI_EXTERNAL_ENABLED`, `AI_MATCH_ENABLED`, `ACADEMIC_SCHEDULE_AI_ENABLED` | **`false`** en piloto actual | Bloqueado en arranque `production` |
| **Clientes** | `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_PARTICIPANT_CIF_LOGIN`, `--dart-define=PARTICIPANT_CIF_LOGIN=true` | Apuntando al dominio HTTPS del piloto | **Hallazgo T20:** `docker-compose.pilot.yml` sirve `flutter-web` en lugar de añadir servicio `app_web` Next.js (M07) |

---

## 8. Observabilidad y monitoreo mínimo requerido

1. **Sondas integradas verificadas:**
   - **`GET /api/health`:** disponibilidad del proceso Express.
   - **`GET /api/ready`:** verifica conectividad real PostgreSQL (`prisma`) + latido del runtime antes de recibir tráfico en Caddy/Compose.
   - **`node scripts/check-worker-health.js`:** verifica frescura del archivo JSON en `WORKER_HEARTBEAT_PATH` para el worker de notificaciones (`notificationWorker.js`).
2. **Señales operativas a vigilar desde el día 1 del piloto:**
   - Tasa de errores HTTP `5xx` y tiempos de respuesta en `/api/ready`, `/api/auth/login`, `/api/participants/jobs/*/apply` y descargas `/cv`.
   - Cola `NotificationOutbox` con `attempts >= 5` o backlog creciente de envíos OTP.
   - Picos `429` por límites IP+CIF (`10/15m`) o IP global (`1200/60s`).
   - Rechazos `403 COMPANY_SUSPENDED` y `503 PRIVACY_NOT_READY` (detección inmediata de configuración incompleta).
   - Fallos de validación binaria `qpdf` o errores de conectividad con el bucket privado.
   - Verificación en logs de proxy/reverso de exclusión de cuerpos sensibles (`/personal-information`, contraseñas, tokens OTP y binarios PDF).
