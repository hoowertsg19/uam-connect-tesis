# UAM Connect — Rollback funcional de T19: Correo institucional obligatorio (`@uamv.edu.ni`)

**Fecha:** 2026-11-21
**Veredicto final:** **COMPLETADO**
*(Se revierte exclusivamente la apertura de dominios libres en el registro/alta de `STUDENT` y `ALUMNI`, conservando intactas todas las mejoras de seguridad de T19, las cuentas históricas, el soporte de correos generales para `COMPANY` y `ADMIN`, las 35 migraciones Prisma y la base habitual).*

---

## 1. Regla restaurada

- **Política definitiva de correo para participantes (`STUDENT` y `ALUMNI`):**
  - Toda nueva alta de `STUDENT` o `ALUMNI` requiere una dirección de correo sintácticamente válida terminada **exactamente** en `@uamv.edu.ni` (luego de normalización `trim().toLowerCase()`).
  - **Aceptados (ejemplo):** `usuario@uamv.edu.ni`, `USUARIO@UAMV.EDU.NI`, `ana.lopez+uam@uamv.edu.ni`.
  - **Rechazados:** `usuario@gmail.com`, `usuario@outlook.com`, `usuario@yahoo.com`, `usuario@empresa.com`, `usuario@uamv.edu.ni.ejemplo.com`, `usuario@sub.uamv.edu.ni`, subdominios no exactos, dominios parecidos y formatos vacíos o malformados.
  - **Mensaje unificado en backend, Flutter y Next.js:** `Debes utilizar tu correo institucional @uamv.edu.ni`.
- **Alcance de exclusión:**
  - La restricción **no se aplica** a `COMPANY` ni `ADMIN`.
  - El **CIF de 8 dígitos como texto** (conservando ceros iniciales) permanece como la identidad académica única e inmutable.

---

## 2. Archivos modificados y creados

*(No se ejecutó `git reset --hard`, commits, push, merge ni despliegues; las modificaciones previas T01–T18 y los artefactos históricos de T19 se conservaron).*

- **Backend (`backend_api`):**
  - [`backend_api/src/utils/emailValidation.js`](../backend_api/src/utils/emailValidation.js): agregado `INSTITUTIONAL_EMAIL_DOMAIN` (`'uamv.edu.ni'`), `INSTITUTIONAL_EMAIL_INVALID_MESSAGE` e `isInstitutionalEmail(value)`, conservando `normalizeEmail` e `isValidEmail`.
  - [`backend_api/src/controllers/authController.js`](../backend_api/src/controllers/authController.js): actualizado `studentRegisterSchema` para exigir `isInstitutionalEmail`, manteniendo `companyRegisterSchema` con `isValidEmail` y `login` / `forgotPassword` con `normalizeEmail`.
  - [`backend_api/src/services/securityChallengeService.js`](../backend_api/src/services/securityChallengeService.js): restaurado el asunto `'Verifica tu correo institucional | UAM Connect'`.
  - [`backend_api/tests/t19_email_validation.test.js`](../backend_api/tests/t19_email_validation.test.js) y [`backend_api/tests/t19_free_domain_postgres.test.js`](../backend_api/tests/t19_free_domain_postgres.test.js): adaptados para validar la exigencia exacta de `@uamv.edu.ni` en `STUDENT` y `ALUMNI`, el rechazo de dominios externos/subdominios/parecidos, el alta de empresas con dominio externo y la continuidad de cuentas históricas externas previas.
  - Fixtures `ALUMNI` en pruebas SQL existentes adaptados al dominio obligatorio: [`backend_api/tests/security_postgres.test.js`](../backend_api/tests/security_postgres.test.js), [`backend_api/tests/privacy_policy_postgres.test.js`](../backend_api/tests/privacy_policy_postgres.test.js), [`backend_api/tests/private_personal_profile_postgres.test.js`](../backend_api/tests/private_personal_profile_postgres.test.js) y [`backend_api/tests/registration_personal_profile_postgres.test.js`](../backend_api/tests/registration_personal_profile_postgres.test.js).
- **Flutter (`app_movil`):**
  - [`app_movil/lib/features/auth/domain/registration_validation.dart`](../app_movil/lib/features/auth/domain/registration_validation.dart): añadidos `institutionalEmailDomain`, `invalidInstitutionalEmailMessage` e `isValidInstitutionalRegistrationEmail(value)`; `validateRegistrationEmail` exige `@uamv.edu.ni` conservando `isValidRegistrationEmail` para recuperación.
  - [`app_movil/lib/features/auth/presentation/pages/register_auth_screen.dart`](../app_movil/lib/features/auth/presentation/pages/register_auth_screen.dart): título `'Agrega tu correo institucional'`, etiqueta `'Correo institucional'`, hint `'nombre@uamv.edu.ni'`, ayuda `'Debes utilizar tu correo institucional @uamv.edu.ni'` y progreso desbloqueado únicamente con `isValidInstitutionalRegistrationEmail`.
  - [`app_movil/lib/features/auth/presentation/widgets/v2_student_auth_views.dart`](../app_movil/lib/features/auth/presentation/widgets/v2_student_auth_views.dart): importación de `registration_validation.dart` y restauración de textos institucionales en `V2StudentRegisterAuthView`, `V2StudentEmailVerificationView` (`'Confirma tu correo institucional.'`) y `V2RegistrationCompleteView`.
  - [`app_movil/lib/features/auth/presentation/pages/login_screen_student.dart`](../app_movil/lib/features/auth/presentation/pages/login_screen_student.dart): etiqueta `'Correo institucional'` y hint `'nombre@uamv.edu.ni'` (conservando la alternancia CIF T04).
  - [`app_movil/test/startup_animation_test.dart`](../app_movil/test/startup_animation_test.dart), [`app_movil/test/w02_auth_web_flow_test.dart`](../app_movil/test/w02_auth_web_flow_test.dart) y [`app_movil/test/t19_free_domain_email_test.dart`](../app_movil/test/t19_free_domain_email_test.dart).
- **Next.js (`app_web`):**
  - [`app_web/src/features/auth/utils/validation.ts`](../app_web/src/features/auth/utils/validation.ts): exportados `INSTITUTIONAL_EMAIL_DOMAIN`, `INVALID_INSTITUTIONAL_EMAIL_MESSAGE`, `isInstitutionalParticipantEmail` e `isInstitutionalStudentEmail` (conservando `isValidGeneralEmail` para empresas y recuperación).
  - [`app_web/src/features/auth/components/participant-register-view.tsx`](../app_web/src/features/auth/components/participant-register-view.tsx): validación con `isInstitutionalParticipantEmail`, etiqueta `"Correo institucional"`, placeholder `"nombre@uamv.edu.ni"` y ayuda `"Debes utilizar tu correo institucional @uamv.edu.ni"` para `STUDENT` y `ALUMNI`.
  - [`app_web/src/app/verify-email/page.tsx`](../app_web/src/app/verify-email/page.tsx) (restaurado a línea base `'Confirma tu correo institucional'`) y [`app_web/src/features/auth/components/participant-review-step.tsx`](../app_web/src/features/auth/components/participant-review-step.tsx).
  - [`app_web/tests/unit/participant-registration.test.tsx`](../app_web/tests/unit/participant-registration.test.tsx), [`app_web/tests/unit/t19-email-validation.test.tsx`](../app_web/tests/unit/t19-email-validation.test.tsx), [`app_web/tests/e2e/run-m02b-e2e.mjs`](../app_web/tests/e2e/run-m02b-e2e.mjs) y [`app_web/tests/e2e/run-t19-web-e2e.mjs`](../app_web/tests/e2e/run-t19-web-e2e.mjs).
- **Web Admin (`web_admin`):**
  - [`web_admin/app/terminos/page.tsx`](../web_admin/app/terminos/page.tsx): restaurada la exigencia de `@uamv.edu.ni` tanto para `STUDENT` como para `ALUMNI`.
  - [`web_admin/app/dashboard/usuarios/page.tsx`](../web_admin/app/dashboard/usuarios/page.tsx): modalidad de cotejo estudiantil diferencia explícitamente **"Correo de la cuenta:"** vs **"Correo del padrón:"** y conserva la tabla `"Correo del Padrón"` y los distintivos de coincidencia (`institutionalMatch` / `'CIF en padrón sin coincidencia verificada'`).
  - [`web_admin/tests/roster_client.test.mjs`](../web_admin/tests/roster_client.test.mjs).
- **Documentación:**
  - Nuevo [`docs/T19_ROLLBACK_DOMINIO_INSTITUCIONAL.md`](T19_ROLLBACK_DOMINIO_INSTITUCIONAL.md) *(se conserva [`docs/T19_CORREOS_DOMINIO_LIBRE_CIF.md`](T19_CORREOS_DOMINIO_LIBRE_CIF.md) sin alteraciones).*

---

## 3. Mejoras de T19 conservadas

1. **Política centralizada y reutilizable en [`emailValidation.js`](../backend_api/src/utils/emailValidation.js)** (sintaxis RFC 5321/5322, longitud máxima 254, preservación de alias `+` y puntos locales, normalización `trim().toLowerCase()`).
2. **Clasificación de colisiones concurrentes `P2002` (`duplicateRegistrationConflict`):** devuelve `409` (`CIF_ALREADY_REGISTERED`, `EMAIL_ALREADY_REGISTERED`, `DUPLICATE_REGISTRATION`) sin filtrar detalles SQL internos.
3. **Protección anti-apropiación de CIF:** `INSTITUTIONAL_EMAIL_MISMATCH` (`400`) en registro, `INSTITUTIONAL_RECORD_CHANGED` (`409`) en confirmación OTP y `EMAIL_VERIFICATION_REQUIRED` (`409`) en verificación administrativa.
4. **Integridad CIF de 8 dígitos como texto** con ceros iniciales (`00123456`, `00099988`, `00123457`).
5. **Seguridad de sesiones y recuperación:** OTP con caducidad de 15 min, máximo 5 intentos y enfriamiento de reenvío, prevención de enumeración en `forgotPassword`, acceso con CIF (T04) y revocación inmediata de JWT (`SESSION_REVOKED`) al actualizar contraseña.
6. **Claridad administrativa en Web Admin:** distinción explícita entre correo de cuenta y correo del padrón, sin elevar privilegios si `institutionalMatch === false`.

---

## 4. Contratos de autenticación y validaciones por cliente

| Superficie | Registro `STUDENT` y `ALUMNI` | Registro `COMPANY` | Login y Recuperación |
| :--- | :--- | :--- | :--- |
| **Backend (`backend_api`)** | `studentRegisterSchema` usa `normalizeEmail` + `isInstitutionalEmail` (`=== 'uamv.edu.ni'`, error `Debes utilizar tu correo institucional @uamv.edu.ni`) | `companyRegisterSchema` usa `normalizeEmail` + `isValidEmail` (acepta cualquier dominio válido) | `login` y `forgotPassword`/`verifyOtp`/`resetPassword` normalizan con `normalizeEmail` sin bloquear dominios externos históricos |
| **Flutter (`app_movil`)** | `isValidInstitutionalRegistrationEmail` y `validateRegistrationEmail` en `RegisterAuthScreen` y `V2StudentRegisterAuthView` | Formularios empresariales intactos (aceptan correos corporativos generales) | `LoginScreenStudent` restaura etiqueta `'Correo institucional'` e hint `'nombre@uamv.edu.ni'` con alternancia CIF T04; recuperación usa `isValidRegistrationEmail` para no bloquear históricos |
| **Next.js (`app_web`)** | `isInstitutionalParticipantEmail` e `INVALID_INSTITUTIONAL_EMAIL_MESSAGE` en `ParticipantRegisterView` | `/company-register` intacto | `AuthLoginView` (CIF o correo) y `ForgotPasswordView` (normaliza y valida formato general para históricos) sin bloqueo por dominio |

---

## 5. Compatibilidad con cuentas históricas y cuentas externas previas

- **Verificación de impacto:** No se ejecutaron borrados ni migraciones destructivas sobre `User` o `InstitutionalRecord`.
- **Comportamiento verificado en `t19_free_domain_postgres.test.js`:**
  - Cuentas históricas `@uamv.edu.ni` (`00099988` / `historica@uamv.edu.ni`) conservan sus matrículas T05, calificaciones T06, CV, postulaciones, inicio de sesión por correo/CIF y recuperación.
  - Cuentas sintéticas previas creadas con dominio externo durante T19 (fixture `00099989` / `historica.ext@gmail.com`) **no fueron eliminadas ni reescritas** y continúan pudiendo iniciar sesión y restablecer contraseña (con revocación JWT `401`), mientras que cualquier intento de **nueva alta** con `@gmail.com`, `@outlook.com`, `@yahoo.com`, `@empresa.com` o `@sub.uamv.edu.ni` es rechazado con HTTP `400`.
- **Pendiente de migración administrativa (si aplica en un entorno con datos reales):** En caso de existir cuentas de participantes creadas con correo externo antes de este rollback, no deben modificarse automáticamente en base de datos; su eventual regularización hacia `@uamv.edu.ni` deberá gestionarse administrativamente verificando titularidad académica y consentimiento del usuario.

---

## 6. Pruebas aprobadas y omitidas

### A. Ejecuciones verificadas tras las ediciones finales

| Aplicación / Suite | Comando ejecutado | Resultado exacto |
| :--- | :--- | :--- |
| **`backend_api` (unitarias)** | `npm test` (`run-unit-tests.cjs`) | **279 totales: 241 aprobadas, 0 fallidas, 38 omitidas** *(suites Postgres/staging aisladas omitidas por diseño fuera de runner dedicado)* |
| **`backend_api` (PG18 T19 Rollback)** | `node --test tests/t19_free_domain_postgres.test.js` (`RUN_T19_DATABASE_TESTS=1`, PG18 `55439`, 35 migraciones) | **1 aprobada, 0 fallidas** |
| **`backend_api` (PG18 T05)** | `node --test tests/academic_enrollments.test.js` (`RUN_T05_DATABASE_TESTS=1`, rol `t05_owner`) | **2 aprobadas, 0 fallidas** |
| **`backend_api` (PG18 aislamiento/seguridad)** | `node scripts/run-local-postgres-tests.cjs security_postgres.test.js registration_review_postgres.test.js remediation_def01_def02_postgres.test.js privacy_policy_postgres.test.js` | **`ISOLATED_FILES=4 FAILED_FILES=0`**: `security_postgres` (11 pass), `registration_review_postgres` (1 pass), `remediation_def01_def02_postgres` (3 pass), `privacy_policy_postgres` (1 pass) |
| **`backend_api` (T10 PG18 directo)** | `node --test tests/private_personal_profile_postgres.test.js` | **1 catálogo aprobada / 1 integración fallida** *(esperado fuera de su runner escalonado porque `private_personal_profile_postgres.test.js` exige un perfil sembrado antes de aplicar la migración T10; BD temporal eliminada)* |
| **`app_movil` (análisis estático)** | `flutter analyze` | **`No issues found!`** |
| **`app_movil` (T04 + T19 flag CIF)** | `flutter test --dart-define=PARTICIPANT_CIF_LOGIN=true test/startup_animation_test.dart test/participant_cif_login_test.dart test/t19_free_domain_email_test.dart` | **30 aprobadas, 0 fallidas** (`+30: All tests passed!`) |
| **`app_movil` (suite completa)** | `flutter test` | **542 aprobadas, 0 fallidas** (`+542: All tests passed!`) |
| **`app_movil` (build Android)** | `flutter build apk --debug` | **Exit 0** — generado `build\app\outputs\flutter-apk\app-debug.apk` |
| **`app_web` (lint/TS/unit)** | `npm run lint`, `npm run typecheck`, `npm test` (`vitest run`) | **0 errores lint**, **0 errores TS**, **30 archivos / 150 pruebas aprobadas, 0 fallidas** |
| **`app_web` (Chromium T19/M02-B/M07)** | `node tests/e2e/run-t19-web-e2e.mjs`, `run-m02b-e2e.mjs`, `run-m07-browser-e2e.mjs` en PG18 `55439` | **Exit 0 en las 3 suites**: M07 verificó 11 redirecciones 307 Flutter + **Chromium 158.0.8127.36 PASS**; Firefox y WebKit reportados **`UNAVAILABLE`** (binarios no instalados localmente) |
| **`web_admin` (tests/TS/lint/build)** | `npm test`, `npx tsc --noEmit`, `npm run lint`, `npm run build` | **68 aprobadas, 0 fallidas**, **0 errores TS**, **0 errores eslint**, **build Next.js 16.4.6 (20 rutas) exitoso** |

### B. Cobertura de los 20 escenarios obligatorios

| # | Escenario | Evidencia principal | Estado |
| :---: | :--- | :--- | :---: |
| 1 | Registro `STUDENT` con UAMV | `t19_free_domain_postgres.test.js`, `run-t19-web-e2e.mjs`, `t19_free_domain_email_test.dart`, `t19-email-validation.test.tsx` | **PASS** |
| 2 | Registro `ALUMNI` con UAMV | `t19_free_domain_postgres.test.js`, `run-t19-web-e2e.mjs`, `run-m02b-e2e.mjs`, `t19_free_domain_email_test.dart` | **PASS** |
| 3 | Rechazo de Gmail | `t19_email_validation.test.js`, `t19_free_domain_postgres.test.js`, `run-t19-web-e2e.mjs`, `run-m02b-e2e.mjs`, `t19_free_domain_email_test.dart` | **PASS** |
| 4 | Rechazo de Outlook | `t19_email_validation.test.js`, `t19_free_domain_postgres.test.js`, `run-t19-web-e2e.mjs`, `t19_free_domain_email_test.dart` | **PASS** |
| 5 | Rechazo de dominios personalizados | `t19_email_validation.test.js`, `t19_free_domain_postgres.test.js`, `run-t19-web-e2e.mjs`, `t19-email-validation.test.tsx` | **PASS** |
| 6 | Rechazo de dominios falsos parecidos | `t19_email_validation.test.js` (`uamv.edu.ni.ejemplo.com`, `sub.uamv.edu.ni`), `t19_free_domain_postgres.test.js`, `run-t19-web-e2e.mjs`, `t19_free_domain_email_test.dart` | **PASS** |
| 7 | Normalización de mayúsculas | `t19_email_validation.test.js`, `t19_free_domain_postgres.test.js`, `run-t19-web-e2e.mjs`, `t19_free_domain_email_test.dart` | **PASS** |
| 8 | CIF con ceros iniciales | `t19_free_domain_postgres.test.js` (`00123456`, `00099988`, `00099989`), `run-t19-web-e2e.mjs`, `roster_client.test.mjs` | **PASS** |
| 9 | Asociación correcta con padrón | `t19_free_domain_postgres.test.js`, `security_postgres.test.js`, `registration_review_postgres.test.js` | **PASS** |
| 10 | Rechazo de CIF ajeno | `t19_free_domain_postgres.test.js` & `run-t19-web-e2e.mjs` (`400 INSTITUTIONAL_EMAIL_MISMATCH`) | **PASS** |
| 11 | Verificación OTP | `t19_free_domain_postgres.test.js`, `security_postgres.test.js`, `run-t19-web-e2e.mjs`, `run-m02b-e2e.mjs` | **PASS** |
| 12 | Inicio de sesión con CIF | `t19_free_domain_postgres.test.js`, `run-t19-web-e2e.mjs`, `participant_cif_login.test.js`, `participant_cif_login_test.dart` | **PASS** |
| 13 | Recuperación de contraseña | `t19_free_domain_postgres.test.js` (cuentas `@uamv.edu.ni` e histórica externa + revocación JWT), `run-t19-web-e2e.mjs`, `run-m02b-e2e.mjs` | **PASS** |
| 14 | Registro de empresas con correo no institucional | `t19_free_domain_postgres.test.js` (`reclutamiento@empresaexterna.com` -> `201`), `run-m02b-e2e.mjs` (`talento@techni.com`) | **PASS** |
| 15 | Compatibilidad administrativa | `web_admin` `npm test` (68/68), `tsc`, `eslint`, `build`, `t19_free_domain_postgres.test.js` | **PASS** |
| 16 | Flutter | `flutter analyze` (0 issues), `flutter test` (+542/542), `PARTICIPANT_CIF_LOGIN=true` (+30/30), `app-debug.apk` | **PASS** |
| 17 | Next.js | `eslint`, `tsc`, `vitest` (150/150), Chromium E2E | **PASS** |
| 18 | Regresión T04 | `participant_cif_login.test.js`, `--dart-define=PARTICIPANT_CIF_LOGIN=true` (+30/30), `run-t19-web-e2e.mjs` | **PASS** |
| 19 | Regresión M07 | `run-m07-browser-e2e.mjs` (Chromium 158.0.8127.36 PASS, 11 redirecciones 307; Firefox/WebKit `UNAVAILABLE`), `run-m02b-e2e.mjs` | **PASS (Chromium)** |
| 20 | Integridad de las 35 migraciones | `npx prisma migrate deploy` sobre PostgreSQL 18 desechable (`35 migrations`, sin nuevas migraciones) | **PASS** |

---

## 7. Estado de la base habitual y clúster desechable

- **Clúster PostgreSQL 18 desechable (`127.0.0.1:55439`):** Utilizado exclusivamente con roles sin superusuario (`t19_owner`, `t05_owner`, `t10_owner`), detenido limpiamente (`pg_ctl stop`) y eliminado (`pgDirExists=False`, `tmpDirExists=False`, `port55439Count=0`).
- **Base habitual (`127.0.0.1:5432/bolsa_trabajo`) y `backend_api/.env`:** Intactos; nunca fueron leídos, modificados ni migrados durante esta operación (`DOTENV_CONFIG_PATH` apuntó siempre a una ruta inexistente).

---

## 8. Pendientes para T20

- **No se inició T20.** Para T20 (despliegue e infraestructura real):
  1. Verificar en la instancia objetivo si existiera alguna cuenta participante previa con dominio externo que requiera conciliación administrativa manual hacia `@uamv.edu.ni`.
  2. Configurar SMTP transaccional/institucional real y validar en dispositivo/emulador Android junto con motores Firefox/WebKit en CI si la matriz de lanzamiento lo exige.

---

**Veredicto final: COMPLETADO**
