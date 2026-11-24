# UAM Connect — T19: Correos electrónicos de cualquier dominio para estudiantes y egresados

**Fecha de cierre:** 2026-11-21
**Estado:** Verificado en PostgreSQL 18 desechable, pruebas unitarias/HTTP/concurrencia, Next.js (Chromium), Flutter (análisis, unitarias, widgets y compilación Android debug APK) y Web Admin.
**Veredicto final:** **COMPLETADO** *(conservando la protección contra apropiación de CIF descrita en la Sección 6 y dejando documentada la dependencia de gobernanza institucional para correos divergentes respecto del padrón).*

---

## 1. Resumen de la implementación

T19 elimina las restricciones técnicas y de interfaz que exigían el dominio institucional `@uamv.edu.ni` a estudiantes y egresados en UAM Connect (`backend_api`, `app_movil`, `app_web` y `web_admin`), permitiendo cualquier dirección sintácticamente válida (`gmail.com`, `outlook.com`, `yahoo.com`, dominios corporativos o personalizados, alias con `+`, normalización de mayúsculas/espacios y el propio `@uamv.edu.ni`), sin listas blancas ni bloqueos de proveedores personales.

De forma paralela, T19 preserva íntegramente:
- El **CIF textual de 8 dígitos** (con ceros iniciales) como identificador académico único y estable.
- La integridad de matrículas multicarrera (T05), calificaciones y consentimientos (T06), CV y postulaciones históricas, pasantías (T07–T08), acceso por CIF (T04) y compatibilidad M07.
- La defensa frente a suplantación de identidad académica: conocer únicamente un CIF ajeno no permite vincular automáticamente una cuenta con un correo arbitrario sin acreditar titularidad conforme al padrón institucional (`InstitutionalRecord.institutionalEmail`).

---

## 2. Inventario de restricciones de dominio encontradas

Durante la inspección inicial en todo el repositorio se distinguieron **restricciones obsoletas** (que exigían `@uamv.edu.ni` por dominio) de **controles legítimos de titularidad, seguridad y contexto**:

| Superficie | Ubicación | Tipo encontrado | Clasificación |
| :--- | :--- | :--- | :--- |
| Backend registro | `backend_api/src/controllers/authController.js` (`studentRegisterSchema`) | Refinamiento `v.role === 'STUDENT' && !v.email.endsWith('@uamv.edu.ni')` | **Obsoleta (eliminada)** |
| Backend padrón | `backend_api/src/services/institutionalRosterService.js` (`normalizeRow`) | Validación de correo en Excel ya aceptaba sintaxis general, pero convenía unificar con `emailValidation.js` | **Centralizada** |
| Backend verificación | `backend_api/src/services/securityChallengeService.js` | Asunto `'Verifica tu correo institucional \| UAM Connect'` | **Texto obsoleto (neutralizado)** |
| Backend titularidad | `authController.js`, `securityChallengeService.js`, `adminController.js` | Comparación `matched.record.institutionalEmail` vs `user.email` (`INSTITUTIONAL_EMAIL_MISMATCH`, `INSTITUTIONAL_RECORD_CHANGED`, `verifyStudent`) | **Control de seguridad legítimo (conservado)** |
| Backend Prisma / SQL | `backend_api/prisma/schema.prisma` | Sin `CHECK` de dominio en base de datos | **Sin restricción SQL** |
| Flutter móvil validadores | `app_movil/lib/features/auth/domain/registration_validation.dart` | Política distribuida y sin rechazo explícito uniforme de patrones como `..` | **Centralizada en dominio** |
| Flutter móvil UI | `register_auth_screen.dart`, `v2_student_auth_views.dart`, `login_screen_student.dart`, `v2_security_views.dart`, `company_forgot_password_screen.dart` | Expresión regular local `_emailRegex` con `@uamv.edu.ni`, etiquetas/sugerencias `'Correo institucional'` / `'tu.nombre@uamv.edu.ni'` y mensajes restrictivos | **Obsoleta (eliminada / neutralizada)** |
| Next.js validadores y UI | `app_web/src/features/auth/utils/validation.ts`, `participant-register-view.tsx`, `verify-email/page.tsx`, `participant-review-step.tsx`, `forgot-password-view.tsx` | `INSTITUTIONAL_EMAIL_REGEX`, `isInstitutionalStudentEmail`, bloqueo en `STUDENT` para correos externos y textos de correo institucional | **Obsoleta (eliminada / neutralizada)** |
| Web Admin | `web_admin/app/dashboard/usuarios/page.tsx`, `web_admin/app/terminos/page.tsx` | Encabezado/texto `'Correo Institucional'` ambiguo, redacción en Términos exigiendo `@uamv.edu.ni` a estudiantes y falta de etiqueta cuando hay CIF sin `institutionalMatch` | **Actualizada sin alterar flujo** |
| Web Admin login | `web_admin/app/page.tsx` | Placeholder `"Correo institucional"` exclusivo del acceso interno administrativo | **Legítimo de contexto (conservado)** |
| Pruebas existentes | `startup_animation_test.dart`, `w02_auth_web_flow_test.dart`, `participant-registration.test.tsx`, `run-m02b-e2e.mjs` | Aserciones heredadas que esperaban `'Correo institucional'` o el rechazo de `@gmail.com` en estudiantes | **Actualizadas a contrato T19** |

---

## 3. Restricciones eliminadas

1. **Backend:** Se eliminó el bloqueo por dominio `v.role === 'STUDENT' && !v.email.endsWith('@uamv.edu.ni')` en `studentRegisterSchema` dentro de [`authController.js`](../backend_api/src/controllers/authController.js). Tanto `STUDENT` como `ALUMNI` y `COMPANY` validan sintaxis general normalizada mediante [`emailValidation.js`](../backend_api/src/utils/emailValidation.js).
2. **Backend mensajes/asuntos:** Se reemplazó `'Verifica tu correo institucional | UAM Connect'` por `'Verifica tu correo electrónico | UAM Connect'` en [`securityChallengeService.js`](../backend_api/src/services/securityChallengeService.js).
3. **Flutter:** Se eliminaron la regex local `@uamv.edu.ni` (`_emailRegex`) en [`register_auth_screen.dart`](../app_movil/lib/features/auth/presentation/pages/register_auth_screen.dart) y los textos que exigían correo universitario en `register_auth_screen.dart`, `v2_student_auth_views.dart`, `login_screen_student.dart`, `v2_security_views.dart` y `company_forgot_password_screen.dart`.
4. **Next.js:** Se eliminaron `INSTITUTIONAL_EMAIL_REGEX` e `isInstitutionalStudentEmail` de [`validation.ts`](../app_web/src/features/auth/utils/validation.ts) y la compuerta de dominio institucional para `STUDENT` en [`participant-register-view.tsx`](../app_web/src/features/auth/components/participant-register-view.tsx).
5. **Web Admin:** Se eliminó la referencia obligatoria a `@uamv.edu.ni` para estudiantes en [`terminos/page.tsx`](../web_admin/app/terminos/page.tsx) y se clarificó la etiqueta de padrón en [`usuarios/page.tsx`](../web_admin/app/dashboard/usuarios/page.tsx).

---

## 4. Contratos de identidad conservados

- **`InstitutionalRecord` y `StudentProfile`:** La identidad académica sigue anclada al CIF textual de 8 dígitos (`cif`) y su vínculo con `institutionalRecordId`.
- **Verificación de titularidad (`institutionalEmail`):** Se mantienen intactas las comprobaciones que comparan el correo de registro/cuenta con `matched.record.institutionalEmail`:
  - Error `400 INSTITUTIONAL_EMAIL_MISMATCH` en el registro cuando se intenta usar un CIF vigente en el padrón con un correo distinto del autorizado en `InstitutionalRecord`.
  - Bloqueo `409 INSTITUTIONAL_RECORD_CHANGED` en `confirmEmail` si el registro institucional dejó de coincidir antes de confirmar el OTP.
  - Exigencia en [`adminController.js`](../backend_api/src/controllers/adminController.js) (`verifyStudent` -> `409 EMAIL_VERIFICATION_REQUIRED`) de coincidencia activa en Excel + titularidad confirmada por correo (`EV_ID_01`), y decisión individual explícita con evidencia (`EV_ID_02`) en `applyAlumniDecision` para egresados fuera de padrón.
  - Trazabilidad completa vía `ownsRosterIdentity` e `institutionalAuditEvidence`.
- **Sesiones y roles:** Se conservan `verifyToken` (`SESSION_REVOKED` al incrementar `authVersion`), `requireEnabledParticipant`, tasas límite de T04 y compuertas de aprobación (`PENDING` / `APPROVED`).

---

## 5. Tratamiento del CIF

- Se conserva el **CIF de exactamente 8 dígitos como texto** (`String`), manteniendo ceros iniciales (ejemplo probado: `00123456`, `00099988`, `00123457`).
- No se generan CIF automáticos ni se modifican los CIF existentes ante cambios o registros de correos externos.
- Se mantiene la restricción única sobre `StudentProfile.cif` y `InstitutionalRecord.cif`; si ocurren intentos concurrentes de registro sobre el mismo CIF, únicamente una solicitud prevalece (`201`) y las demás fallan de forma segura (`409` / `400`), quedando exactamente 1 fila en `StudentProfile`.

---

## 6. Vinculación con el padrón institucional

**Análisis crítico de titularidad (decisión institucional documentada):**
- El modelo de datos y [`institutionalRosterService.js`](../backend_api/src/services/institutionalRosterService.js) ya admiten que el archivo Excel del padrón (`Padron` / `Matriculas`) incluya correos de cualquier dominio válido (`ana.t19@gmail.com`, `luis.t19@outlook.com`, `elena.t19+uam@gmail.com`, `@uamv.edu.ni`, etc.).
- Cuando el correo registrado coincide (tras normalización de espacios/mayúsculas) con `InstitutionalRecord.institutionalEmail`, el estudiante (`STUDENT`) o egresado coincidente (`ALUMNI`) completa su vínculo con el padrón y conserva sus matrículas, calificaciones y pasantías sin importar si su dominio es Gmail, Outlook, Yahoo, corporativo o `@uamv.edu.ni`.
- **Bloqueo de seguridad preservado:** Actualmente, la hoja `Padron` (`InstitutionalRecord`) no contiene otro factor de verificación de identidad personal (no almacena PIN de activación institucional, secreto de segundo factor ni proveedor SSO/IdP universitario verificado por backend). Por ello, **conocer únicamente un CIF de 8 dígitos NO demuestra titularidad**.
- Si se eliminara la comparación contra `InstitutionalRecord.institutionalEmail` sin un factor sustituto, cualquier atacante que conociera el CIF `00123456` de un estudiante podría registrar ese CIF con su propio Gmail y apoderarse de su identidad académica, matrículas y calificaciones.
- **Estado actual frente a correos divergentes:**
  1. Se permite almacenar y operar cualquier dominio válido presente en el padrón o registrado como `ALUMNI` excepcional (`PENDING`, sujeto a revisión individual administrativa `EV_ID_02` con `evidenceReference`).
  2. Si un usuario con CIF registrado en el padrón intenta autoprovisionarse usando un correo distinto al registrado en `InstitutionalRecord.institutionalEmail`, el sistema **mantiene el bloqueo seguro `400 INSTITUTIONAL_EMAIL_MISMATCH`** sin otorgar privilegios académicos.
  3. **Opciones de resolución institucional (fuera de alcance unilateral del código para no inventar reglas oficiales de la universidad):**
     - **Opción A:** Que UAM exporte en `Padron` el correo personal autorizado y actualizado por el estudiante antes de su registro en UAM Connect.
     - **Opción B:** Integrar SSO / IdP oficial de la universidad para acreditar la titularidad del CIF sin depender del dominio del buzón de contacto.
     - **Opción C:** Incorporar en el padrón un PIN o código institucional de verificación único por persona/lote para autorizar un correo externo alternativo.
     - **Opción D:** Habilitar posteriormente un flujo autenticado de cambio de correo secundario/contacto una vez acreditada la identidad inicial (protegido con reautenticación + OTP).

---

## 7. Registro de estudiantes y egresados

- **Estudiantes (`STUDENT`):**
  - El rechazo por no pertenecer a `@uamv.edu.ni` fue eliminado en backend, Flutter y Next.js.
  - Se conservan requisitos de contraseña, consentimiento informado vigente (`assertCurrentConsent`), comprobación de duplicados (`409` en email y CIF concurrentes), estado `PENDING` previo a confirmación OTP y rate limiting.
  - Gmail, Outlook, Yahoo, dominios personalizados y `@uamv.edu.ni` reciben exactamente el mismo trato funcional.
- **Egresados (`ALUMNI`):**
  - Siguen el mismo criterio de correo multi-dominio y preservan el estado `PENDING` hasta aprobación institucional.
  - Egresados ausentes en padrón continúan sujetos a aprobación individual administrativa (`EV_ID_02`) con motivo y `evidenceReference`, sin poder elevar su estatus académico seleccionando un dominio externo o institucional en el formulario.

---

## 8. Verificación de correo

- Se mantiene íntegro el ciclo OTP de [`securityChallengeService.js`](../backend_api/src/services/securityChallengeService.js):
  - Código de 6 dígitos cifrado/hasheado en `EmailVerificationChallenge` y despachado al correo registrado mediante `Notification` / outbox.
  - **Sin auto-verificación:** todo registro con dominio externo inicia con `emailVerified: false`, `verified: false`, `canApply: false`.
  - Caducidad de 15 minutos, límite de 5 intentos fallidos, reenvío controlado (espera de 60 s y tope horario), invalidación del desafío anterior al reemitir y bloqueo de reutilización (`409 CHALLENGE_USED`).
  - Revalidación de la coherencia CIF/correo al momento de confirmar (`confirmEmail`) antes de marcar `verifiedAt` en `STUDENT`.
  - Durante todas las pruebas se utilizó transporte simulado / `MAIL_MODE=disabled` sin envíos reales.

---

## 9. Inicio de sesión

- Se preserva **T04** (`PARTICIPANT_CIF_LOGIN=true`):
  - Participantes activos (`STUDENT` y `ALUMNI`) pueden iniciar sesión con su **CIF de 8 dígitos** y contraseña, así como con su **correo electrónico** (externo o `@uamv.edu.ni`) y contraseña.
  - Cuentas históricas creadas anteriormente con `@uamv.edu.ni` conservan su acceso sin cambios de contraseña ni migraciones forzadas.
  - Se conservan validación de rol, bloqueo `mustChangePassword` y verificación continua de `authVersion` contra sesiones revocadas (`401 SESSION_REVOKED`).

---

## 10. Recuperación de contraseña

- Flujos `POST /api/auth/forgot-password`, verificación de OTP y `POST /api/auth/reset-password`:
  - Normalizan el correo ingresado (`trim().toLowerCase()`) preservando alias `+` y puntos.
  - Envían el OTP únicamente al correo registrado en la cuenta de usuario (`User.email`), **sin usar ni exponer el correo histórico del padrón como destino alternativo** ni permitir recuperación ingresando solo un CIF.
  - Mantienen respuesta neutra ante cuentas inexistentes (protección frente a enumeración de usuarios), expiración del OTP, uso único, rate limiting y revocación inmediata de todos los JWT previos al incrementar `authVersion` tras restablecer la contraseña.
  - Probado tanto para cuentas nuevas con correos externos (`@gmail.com` con alias `+`) como para cuentas históricas (`@uamv.edu.ni`).

---

## 11. Prevención de apropiación de cuentas

Revisión específica sobre los vectores de riesgo solicitados:
1. **Suplantación de CIF:** Bloqueada (`400 INSTITUTIONAL_EMAIL_MISMATCH`) cuando un correo distinto al registrado en el padrón intenta usar el CIF de otra persona; adicionalmente bloqueada en `confirmEmail` (`409 INSTITUTIONAL_RECORD_CHANGED`).
2. **Apropiación de cuentas antiguas:** Imposible mediante registro (CIF único y correo único -> `400` secuencial / `409` en concurrencia), imposible mediante recuperación por CIF (solo correo de cuenta + respuesta neutra anti-enumeración) e imposible tras cambio de clave por revocación de `authVersion`.
3. **Duplicación de identidades / carreras:** Unicidad de `User.email` y `StudentProfile.cif` protegida por esquema y captura explícita de colisiones `P2002` como `409` en `duplicateRegistrationConflict`.
4. **Enumeración de usuarios:** `forgot-password` y respuestas de validación conservan el contrato neutro sin confirmar a terceros si un correo o CIF ajenos están activos.
5. **Restablecimiento de contraseña indebido / sesiones revocadas:** Verificado mediante token previo capturado antes del restablecimiento -> `401 SESSION_REVOKED`.
6. **Acceso a perfiles ajenos y filtración académica:** El promedio de calificaciones solo es accesible con autorización explícita (`academic-grades/query` + consentimiento T06 por matrícula/postulación) y los CV permanecen aislados por usuario/postulación.
7. **Vinculación incorrecta al padrón y Web Admin:** Web Admin distingue explícitamente mediante `institutionalMatch` cuando un registro coincide con el padrón (`Verificado en Padrón`) frente a solicitudes no verificadas (`CIF en padrón sin coincidencia verificada`).

---

## 12. Compatibilidad con cuentas históricas

- Las cuentas anteriores con `@uamv.edu.ni` (por ejemplo fixture `00099988` / `historica@uamv.edu.ni`):
  - No sufren reescritura ni migración automática de correo.
  - No pierden su verificación previa, sesiones válidas (hasta cambio de contraseña), CIF, CV (`CvDocument`), postulaciones (`Application`), matrículas multicarrera ni empresas existentes.
  - Pueden iniciar sesión por correo institucional y por CIF, consultar su historial académico y recuperar contraseña usando su correo `@uamv.edu.ni`.

---

## 13. Cambios backend

- **Nuevo [`backend_api/src/utils/emailValidation.js`](../backend_api/src/utils/emailValidation.js):**
  - Exporta `MAX_EMAIL_LENGTH` (254), `EMAIL_INVALID_MESSAGE` (`"Ingresa un correo electrónico válido al que tengas acceso."`), `normalizeEmail` (`trim().toLowerCase()`) e `isValidEmail`.
  - `isValidEmail` valida estructura local@dominio (máx. 64 caracteres locales, sin espacios ni caracteres de control/`<`/`>`/`,`, sin puntos consecutivos `..` ni puntos al inicio/fin del local o dominio, etiqueta TLD alfabética/punycode de al menos 2 caracteres) **sin recortar alias `+` ni suponer equivalencias de puntos de Gmail**.
- **Modificado [`backend_api/src/controllers/authController.js`](../backend_api/src/controllers/authController.js):**
  - Uso de `normalizeEmail` e `isValidEmail` en `studentRegisterSchema` y `companyRegisterSchema`.
  - Eliminación del refinamiento `@uamv.edu.ni` en `studentRegisterSchema`.
  - Normalización explícita en `login` y `forgotPassword`.
  - Agregado `duplicateRegistrationConflict(error)` para mapear colisiones concurrentes `P2002` a `409 Conflict`.
- **Modificado [`backend_api/src/services/institutionalRosterService.js`](../backend_api/src/services/institutionalRosterService.js):**
  - `normalizeRow` unificada con `normalizeEmail` e `isValidEmail` con mensaje neutral de formato inválido.
- **Modificado [`backend_api/src/services/securityChallengeService.js`](../backend_api/src/services/securityChallengeService.js):**
  - Asunto neutral de verificación de correo (`'Verifica tu correo electrónico | UAM Connect'`) y normalización consistente en `issueReset` / `checkReset`.
- **Pruebas nuevas:** [`backend_api/tests/t19_email_validation.test.js`](../backend_api/tests/t19_email_validation.test.js) y [`backend_api/tests/t19_free_domain_postgres.test.js`](../backend_api/tests/t19_free_domain_postgres.test.js).

---

## 14. Cambios Flutter

- **Centralización de política en [`app_movil/lib/features/auth/domain/registration_validation.dart`](../app_movil/lib/features/auth/domain/registration_validation.dart):**
  - Añadidas constantes y funciones `maxRegistrationEmailLength`, `invalidRegistrationEmailMessage`, `normalizeRegistrationEmail`, `isValidRegistrationEmail` y `validateRegistrationEmail` (incluyendo rechazo de `..` en local y dominio y preservando `+`).
- **Pantallas actualizadas:**
  - [`register_auth_screen.dart`](../app_movil/lib/features/auth/presentation/pages/register_auth_screen.dart): eliminada `_emailRegex` (`@uamv.edu.ni`), etiqueta `'Correo electrónico'`, sugerencia `'nombre@correo.com'`, instrucción `'Ingresa un correo electrónico válido al que tengas acceso.'` y envío normalizado.
  - [`v2_student_auth_views.dart`](../app_movil/lib/features/auth/presentation/widgets/v2_student_auth_views.dart): unificados textos para `STUDENT` y `ALUMNI` en `V2StudentRegisterAuthView` y mensaje final en `V2RegistrationCompleteView` (`'Ya puedes acceder con tu correo electrónico o CIF y tu contraseña.'`).
  - [`login_screen_student.dart`](../app_movil/lib/features/auth/presentation/pages/login_screen_student.dart): `'Correo institucional'` -> `'Correo electrónico'` y hint `'nombre@correo.com'`.
  - [`v2_security_views.dart`](../app_movil/lib/features/auth/presentation/widgets/v2_security_views.dart): `V2ForgotPasswordView` actualizada con hint `'nombre@correo.com'` y validador `isValidRegistrationEmail`.
  - [`company_forgot_password_screen.dart`](../app_movil/lib/features/company/presentation/pages/company_forgot_password_screen.dart): parametrizada para participantes (`'Correo electrónico registrado'`, `'nombre@correo.com'`), normalización y `isValidRegistrationEmail`.
- **Pruebas:** Actualizadas `startup_animation_test.dart` y `w02_auth_web_flow_test.dart`; creada [`app_movil/test/t19_free_domain_email_test.dart`](../app_movil/test/t19_free_domain_email_test.dart) cubriendo registro móvil y web (`STUDENT` y `ALUMNI`), OTP y recuperación. Además se compiló el artefacto móvil Android `build\app\outputs\flutter-apk\app-debug.apk`. *(Nota: las pruebas `w02_auth_web_flow_test.dart` y widgets web en `flutter test` ejercitan formularios Flutter Web en runner de pruebas y se reportan separadas de la compilación APK Android).*

---

## 15. Cambios Next.js

- **Validador unificado en [`app_web/src/features/auth/utils/validation.ts`](../app_web/src/features/auth/utils/validation.ts):**
  - Eliminados `INSTITUTIONAL_EMAIL_REGEX` y `isInstitutionalStudentEmail`.
  - Agregados `MAX_EMAIL_LENGTH`, `INVALID_EMAIL_MESSAGE`, `normalizeEmailInput` e `isValidGeneralEmail`.
- **Componentes y rutas actualizados:**
  - [`participant-register-view.tsx`](../app_web/src/features/auth/components/participant-register-view.tsx): eliminada la compuerta `@uamv.edu.ni` en `STUDENT`; etiqueta única `'Correo electrónico'`, placeholder `'nombre@correo.com'`, envío normalizado.
  - [`verify-email/page.tsx`](../app_web/src/app/verify-email/page.tsx): título `'Confirma tu correo electrónico'`.
  - [`participant-review-step.tsx`](../app_web/src/features/auth/components/participant-review-step.tsx): texto de acceso actualizado a correo electrónico o CIF.
  - [`forgot-password-view.tsx`](../app_web/src/features/auth/components/forgot-password-view.tsx): normalización en `handleRequestSubmit`, `handleResendOtp`, `handleVerifyOtp` y `handleResetSubmit`, placeholder `'nombre@correo.com'` y error `INVALID_EMAIL_MESSAGE`.
- **Pruebas unitarias y Chromium E2E:**
  - Actualizadas `participant-registration.test.tsx` y `run-m02b-e2e.mjs`.
  - Nuevas: [`app_web/tests/unit/t19-email-validation.test.tsx`](../app_web/tests/unit/t19-email-validation.test.tsx) y [`app_web/tests/e2e/run-t19-web-e2e.mjs`](../app_web/tests/e2e/run-t19-web-e2e.mjs) (verificada a 320, 390, 768, 1024 y 1440 px).

---

## 16. Cambios Web Admin, si corresponde

- **Modificado [`web_admin/app/dashboard/usuarios/page.tsx`](../web_admin/app/dashboard/usuarios/page.tsx):**
  - Columna/referencia `'Correo Institucional'` clarificada como `'Correo del Padrón'`.
  - Texto de verificación modal actualizado a `'Verifique la correspondencia del CIF y correo registrado...'`.
  - Resguardo visual explícito: cuando hay CIF encontrado en el padrón pero `institutionalMatch === false`, muestra el distintivo ámbar `'CIF en padrón sin coincidencia verificada'` sin otorgar estado verificado por dominio.
- **Modificado [`web_admin/app/terminos/page.tsx`](../web_admin/app/terminos/page.tsx):**
  - Eliminada la exigencia de `@uamv.edu.ni` en la sección de Estudiantes conservando el contrato de validación por padrón (`InstitutionalRecord`) y trazabilidad `EV_ID_01`.
- **Modificado [`web_admin/tests/roster_client.test.mjs`](../web_admin/tests/roster_client.test.mjs):**
  - Añadido caso que verifica preservación de CIF `00123456`, correos externos, 2 matrículas y `institutionalMatch: false`.

---

## 17. Modelo Prisma y migraciones, si corresponde

- Se inspeccionó [`backend_api/prisma/schema.prisma`](../backend_api/prisma/schema.prisma) sin realizar modificaciones de esquema relacionadas con T19 ni generar nuevas migraciones innecesarias.
- Las **35 migraciones existentes** (`20260314075312_init` hasta `20261121010000_t17_company_operations`) se aplicaron y validaron íntegras desde cero mediante `npx prisma migrate deploy` sobre el clúster PostgreSQL 18 desechable.

---

## 18. Pruebas aprobadas, fallidas y omitidas

### A. Resumen exacto de ejecuciones observadas tras las ediciones finales

| Aplicación / Suite | Comando / Alcance | Resultado observado |
| :--- | :--- | :--- |
| **backend_api (unitarias)** | `npm test` (vía `run-unit-tests.cjs`) | **241 aprobadas, 0 fallidas, 38 omitidas** *(pruebas Postgres/staging aisladas omitidas por diseño fuera de runner dedicado)* |
| **backend_api (T19 PG18 HTTP/SQL)** | `node --test tests/t19_free_domain_postgres.test.js` (`RUN_T19_DATABASE_TESTS=1` en PG18 `55439`) | **1 aprobada, 0 fallidas, 0 omitidas** *(35 migraciones aplicadas)* |
| **backend_api (T05 PG18)** | `node --test tests/academic_enrollments.test.js` (`RUN_T05_DATABASE_TESTS=1`, rol `t05_owner`) | **2 aprobadas, 0 fallidas** |
| **backend_api (SQL seguridad/revisión/DEF)** | `node scripts/run-local-postgres-tests.cjs security_postgres.test.js registration_review_postgres.test.js remediation_def01_def02_postgres.test.js` (`DATABASE_URL` en `55439`) | **`ISOLATED_FILES=3 FAILED_FILES=0`**: `security_postgres` (11 pass), `registration_review_postgres` (1 pass), `remediation_def01_def02_postgres` (3 pass) |
| **app_movil (análisis estático)** | `flutter analyze` | **`No issues found!`** |
| **app_movil (T04 + T19 flag CIF)** | `flutter test --dart-define=PARTICIPANT_CIF_LOGIN=true test/startup_animation_test.dart test/participant_cif_login_test.dart test/t19_free_domain_email_test.dart` | **30 aprobadas, 0 fallidas** (`+30: All tests passed!`) |
| **app_movil (suite completa)** | `flutter test` | **542 aprobadas, 0 fallidas** (`+542: All tests passed!`) |
| **app_movil (build Android)** | `flutter build apk --debug` | **Exit 0** — generado `build\app\outputs\flutter-apk\app-debug.apk` |
| **app_web (lint/TS/unit/build)** | `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` | **0 errores lint**, **0 errores TS**, **30 archivos / 150 pruebas aprobadas, 0 fallidas**, **build Next.js 16.4.6 (45 rutas) exitoso** |
| **app_web (Chromium T19 E2E)** | `node tests/e2e/run-t19-web-e2e.mjs` en PG18 `55439` | **Exit 0** — 5 anchos, Gmail+alias, Outlook ALUMNI, rechazo apropiación CIF, login CIF/correo, recuperación + revocación |
| **app_web (Chromium M02-B E2E)** | `node tests/e2e/run-m02b-e2e.mjs` en PG18 `55439` | **Exit 0** — PUB-01, AUTH-04..10, recuperación OTP, cambio obligatorio y aislamiento D02 |
| **app_web (M07 navegadores E2E)** | `node tests/e2e/run-m07-browser-e2e.mjs` en PG18 `55439` | **Exit 0**: 11 redirecciones HTTP 307 Flutter conservan consulta; **Chromium 158.0.8127.36 PASS**; Firefox y WebKit **`UNAVAILABLE`** (binarios Playwright no instalados en el host) |
| **web_admin (tests/TS/lint)** | `npm test`, `npx tsc --noEmit`, `npm run lint` *(y `npm run build` previo sin cambios posteriores en `web_admin`)* | **68 aprobadas, 0 fallidas**, **0 errores TS**, **0 errores eslint** |

*(Nota: Las pruebas `t03_academic_roster.test.js` y `academic_grades.test.js` requieren semillado histórico desde la migración base 26 conforme a `docs/T18_QA_INTEGRADO_M07.md`; su alcance fue cubierto de forma integrada en `t19_free_domain_postgres.test.js` mediante `academicEnrollments` y `academicGrades` reales).*

### B. Matriz obligatoria de 50 escenarios

| # | Escenario | Evidencia principal ejecutada | Estado |
| :---: | :--- | :--- | :---: |
| 1 | Registro con Gmail | `t19_free_domain_postgres.test.js` (`ana.t19@gmail.com`), `run-t19-web-e2e.mjs`, `t19_free_domain_email_test.dart`, `t19-email-validation.test.tsx` | **PASS** |
| 2 | Registro con Outlook | `t19_free_domain_postgres.test.js` (`luis.t19@outlook.com`), `run-t19-web-e2e.mjs`, `t19-email-validation.test.tsx` | **PASS** |
| 3 | Registro con Yahoo | `t19_free_domain_postgres.test.js` (`maria.t19@yahoo.com`), `t19-email-validation.test.tsx` | **PASS** |
| 4 | Registro con dominio personalizado | `t19_free_domain_postgres.test.js` (`carlos.t19@miempresa.com`), `t19-email-validation.test.tsx` | **PASS** |
| 5 | Registro con dominio institucional existente | `t19_free_domain_postgres.test.js` (`sofia.t19@uamv.edu.ni`), `run-m02b-e2e.mjs` | **PASS** |
| 6 | Rechazo de correo inválido | `t19_email_validation.test.js`, `t19_free_domain_postgres.test.js`, `run-t19-web-e2e.mjs`, `t19_free_domain_email_test.dart` | **PASS** |
| 7 | Rechazo de correo vacío | `t19_email_validation.test.js`, `t19_free_domain_postgres.test.js`, `t19_free_domain_email_test.dart` | **PASS** |
| 8 | Normalización de mayúsculas | `t19_email_validation.test.js`, `t19_free_domain_postgres.test.js` (`  ANA.T19@GMAIL.com  `), `run-t19-web-e2e.mjs` | **PASS** |
| 9 | Alias con `+` | `t19_email_validation.test.js`, `t19_free_domain_postgres.test.js` (`elena.t19+uam@gmail.com`), `run-t19-web-e2e.mjs`, `t19_free_domain_email_test.dart` | **PASS** |
| 10 | Duplicado de correo | `t19_free_domain_postgres.test.js` (`400` secuencial / `409` en colisión `P2002`) | **PASS** |
| 11 | Duplicado de CIF | `t19_free_domain_postgres.test.js` (`400` secuencial / `409` en colisión `P2002`) | **PASS** |
| 12 | CIF con cero inicial | `t19_free_domain_postgres.test.js` (`00123456`, `00099988`), `run-t19-web-e2e.mjs`, `roster_client.test.mjs` | **PASS** |
| 13 | CIF de ocho dígitos | `t19_free_domain_postgres.test.js` (longitud === 8 y rechazo != 8 dígitos) | **PASS** |
| 14 | CIF desconocido | `t19_free_domain_postgres.test.js` (STUDENT `400 INSTITUTIONAL_RECORD_NOT_FOUND`; ALUMNI excepcional `PENDING`) | **PASS** |
| 15 | Intento de apropiarse de un CIF existente | `t19_free_domain_postgres.test.js` & `run-t19-web-e2e.mjs` (`intruso@gmail.com` sobre `00123464`/`00123456` -> `400 INSTITUTIONAL_EMAIL_MISMATCH`) | **PASS** |
| 16 | Registro de estudiante | `t19_free_domain_postgres.test.js`, `run-t19-web-e2e.mjs`, `t19_free_domain_email_test.dart` | **PASS** |
| 17 | Registro de egresado | `t19_free_domain_postgres.test.js` (`luis.t19@outlook.com` & `egresado.exc@gmail.com`), `run-t19-web-e2e.mjs` | **PASS** |
| 18 | Verificación de correo externo | `t19_free_domain_postgres.test.js` (`emailVerified: false` -> OTP -> `true`), `run-t19-web-e2e.mjs` | **PASS** |
| 19 | Código expirado | `t19_free_domain_postgres.test.js`, `security_postgres.test.js` | **PASS** |
| 20 | Código reutilizado | `t19_free_domain_postgres.test.js`, `security_postgres.test.js` | **PASS** |
| 21 | Reenvío de verificación | `t19_free_domain_postgres.test.js`, `security_postgres.test.js`, `run-m02b-e2e.mjs` | **PASS** |
| 22 | Límite de intentos | `t19_free_domain_postgres.test.js` (5 intentos máx.), `security_postgres.test.js` | **PASS** |
| 23 | Inicio de sesión con CIF | `t19_free_domain_postgres.test.js`, `run-t19-web-e2e.mjs`, `participant_cif_login.test.js`, `participant_cif_login_test.dart` | **PASS** |
| 24 | Inicio de sesión mediante correo | `t19_free_domain_postgres.test.js` (externo + histórico), `run-t19-web-e2e.mjs` | **PASS** |
| 25 | Recuperación mediante correo externo | `t19_free_domain_postgres.test.js`, `run-t19-web-e2e.mjs`, `t19_free_domain_email_test.dart` | **PASS** |
| 26 | Recuperación de cuenta institucional anterior | `t19_free_domain_postgres.test.js` (`historica@uamv.edu.ni`) | **PASS** |
| 27 | Sesión revocada | `t19_free_domain_postgres.test.js` (`401` tras reset), `run-t19-web-e2e.mjs` | **PASS** |
| 28 | Cambio de cuenta | `t19_free_domain_postgres.test.js` (Ana -> María sin fuga), `student_session_race_test.dart`, `tab-session-store.test.ts` | **PASS** |
| 29 | Preservación de carrera | `t19_free_domain_postgres.test.js` (`major` / `SIS-01`), `academic_enrollments.test.js` | **PASS** |
| 30 | Preservación multicarrera | `t19_free_domain_postgres.test.js` (`SIS-01` + `IND-02` = 2 matrículas), `roster_client.test.mjs` | **PASS** |
| 31 | Preservación de calificaciones | `t19_free_domain_postgres.test.js` (consulta empresa -> `92.5`) | **PASS** |
| 32 | Preservación de consentimientos | `t19_free_domain_postgres.test.js` (`PUT .../grade-consents/:applicationId` + consentimiento privacidad) | **PASS** |
| 33 | Preservación de CV | `t19_free_domain_postgres.test.js` (`CvDocument` de Ana + histórico de Lucía) | **PASS** |
| 34 | Preservación de postulaciones | `t19_free_domain_postgres.test.js` (`Application` de Ana + histórico) | **PASS** |
| 35 | Preservación de pasantías | `t19_free_domain_postgres.test.js` (`CURRICULAR` -> `REVIEWING` -> `ACCEPTED` -> `InternshipPlacement`) | **PASS** |
| 36 | Preservación de historial de egreso | `t19_free_domain_postgres.test.js` (`ALUMNI` `PENDING` -> decisión admin -> `VERIFIED`) | **PASS** |
| 37 | Flutter: registro y validación | `t19_free_domain_email_test.dart`, `w02_auth_web_flow_test.dart`, `flutter test` (+542), `flutter build apk --debug` | **PASS** |
| 38 | Flutter: verificación y recuperación | `t19_free_domain_email_test.dart`, `verification_widget_test.dart`, `w02_recovery_security_web_test.dart` | **PASS** |
| 39 | Next.js: registro y validación | `t19-email-validation.test.tsx`, `participant-registration.test.tsx`, `run-t19-web-e2e.mjs` (320..1440 px) | **PASS** |
| 40 | Next.js: verificación y recuperación | `run-t19-web-e2e.mjs`, `run-m02b-e2e.mjs`, `password-recovery.test.tsx` | **PASS** |
| 41 | Web Admin: identificación por CIF y correo | `t19_free_domain_postgres.test.js` (`GET /admin/participants`, `GET /admin/institutional-records`), `roster_client.test.mjs` | **PASS** |
| 42 | Regresión T04 | `participant_cif_login.test.js`, `flutter test --dart-define=PARTICIPANT_CIF_LOGIN=true ...`, `run-t19-web-e2e.mjs` | **PASS** |
| 43 | Regresión M07 | `run-m07-browser-e2e.mjs` (Chromium PASS, 11 redirecciones 307; Firefox/WebKit `UNAVAILABLE`), `run-m02b-e2e.mjs` | **PASS (Chromium)** |
| 44 | Compatibilidad con las cuentas antiguas | `t19_free_domain_postgres.test.js` (`00099988` / `historica@uamv.edu.ni`) | **PASS** |
| 45 | Protección frente a enumeración | `t19_free_domain_postgres.test.js`, `security_postgres.test.js` | **PASS** |
| 46 | Concurrencia entre dos registros del mismo CIF | `t19_free_domain_postgres.test.js` (`00123462`, 1x `201` y 1x `409/400`, 1 fila en DB) | **PASS** |
| 47 | Concurrencia entre dos registros del mismo correo | `t19_free_domain_postgres.test.js` (`nadia.t19@gmail.com` vs `NADIA.T19@GMAIL.COM`, `User_email_key` único) | **PASS** |
| 48 | Ausencia de envíos a correos reales | `t19_free_domain_postgres.test.js` (`MAIL_MODE=disabled` + transporte simulado en memoria) | **PASS** |
| 49 | Integridad de migraciones | `npx prisma migrate deploy` sobre clúster PG18 desechable -> **35 migraciones aplicadas**, 0 errores | **PASS** |
| 50 | Base habitual intacta | Clúster exclusivo en `127.0.0.1:55439`, roles sin superusuario, `DOTENV_CONFIG_PATH` inexistente | **PASS** |

---

## 19. Verificación de PostgreSQL desechable

- Todas las pruebas con base de datos real se ejecutaron sobre un clúster **PostgreSQL 18.3** desechable inicializado en `D:\tmp\uam-t19-pg18\data`, escuchando únicamente en `127.0.0.1:55439`.
- Se usaron roles **sin superusuario** (`t19_owner` y `t05_owner`, ambos `NOSUPERUSER NOCREATEROLE CREATEDB`), verificando explícitamente en tiempo de ejecución `rolsuper === false` e `inet_server_port() !== 5432`.
- Tras concluir todas las pruebas SQL y E2E, se detuvo limpiamente el daemon con `pg_ctl.exe stop`, se eliminaron por completo `D:\tmp\uam-t19-pg18` y `D:\tmp\uam-t19-tmp` (`pgDirExists=False`, `tmpDirExists=False`) y se confirmó `0` sockets en escucha sobre el puerto `55439`.

---

## 20. Confirmación de base habitual intacta

- La base habitual `127.0.0.1:5432/bolsa_trabajo` **no fue leída, conectada, escrita ni migrada en ningún momento**.
- El archivo `backend_api/.env` no fue leído ni modificado; todas las ejecuciones protegidas fijaron `DOTENV_CONFIG_PATH` apuntando a una ruta inexistente y `DATABASE_URL` apuntando explícitamente al puerto `55439`.

---

## 21. Regresión M07

- Se verificó la existencia de [`docs/QA_M07_PARIDAD_TRANSICION.md`](QA_M07_PARIDAD_TRANSICION.md) y se confirmó que `docs/PLAN_MAESTRO_NUEVA_ITERACION_UAM_CONNECT.md` no se encuentra en el repositorio (sin inventar requisitos).
- Las tres baterías E2E sobre `app_web` + `backend_api` (`run-t19-web-e2e.mjs`, `run-m02b-e2e.mjs` y `run-m07-browser-e2e.mjs`) finalizaron con código de salida `0`.
- `run-m07-browser-e2e.mjs` verificó **11 redirecciones HTTP 307** de compatibilidad Flutter conservando consulta, navegación `/app/#...` por hash y reflujo sin desbordamiento en **Chromium 158.0.8127.36** a `320`, `390`, `768`, `1024` y `1440` px (zoom 100% y 200%). Firefox y WebKit figuraron como `UNAVAILABLE` por ausencia local de sus binarios Playwright.

---

## 22. Archivos modificados

*(Listado verificado mediante `git status`; archivos modificados previamente de iteraciones T01–T18 como `schema.prisma` no fueron alterados por T19 y se excluyen de cambios funcionales T19. No se realizó commit, push, merge ni despliegue.)*

**Creados en T19 (7 archivos):**
- [`backend_api/src/utils/emailValidation.js`](../backend_api/src/utils/emailValidation.js)
- [`backend_api/tests/t19_email_validation.test.js`](../backend_api/tests/t19_email_validation.test.js)
- [`backend_api/tests/t19_free_domain_postgres.test.js`](../backend_api/tests/t19_free_domain_postgres.test.js)
- [`app_movil/test/t19_free_domain_email_test.dart`](../app_movil/test/t19_free_domain_email_test.dart)
- [`app_web/tests/unit/t19-email-validation.test.tsx`](../app_web/tests/unit/t19-email-validation.test.tsx)
- [`app_web/tests/e2e/run-t19-web-e2e.mjs`](../app_web/tests/e2e/run-t19-web-e2e.mjs)
- [`docs/T19_CORREOS_DOMINIO_LIBRE_CIF.md`](T19_CORREOS_DOMINIO_LIBRE_CIF.md)

**Modificados en T19 (21 archivos):**
- **Backend:**
  - [`backend_api/src/controllers/authController.js`](../backend_api/src/controllers/authController.js)
  - [`backend_api/src/services/institutionalRosterService.js`](../backend_api/src/services/institutionalRosterService.js)
  - [`backend_api/src/services/securityChallengeService.js`](../backend_api/src/services/securityChallengeService.js)
- **Flutter:**
  - [`app_movil/lib/features/auth/domain/registration_validation.dart`](../app_movil/lib/features/auth/domain/registration_validation.dart)
  - [`app_movil/lib/features/auth/presentation/pages/login_screen_student.dart`](../app_movil/lib/features/auth/presentation/pages/login_screen_student.dart)
  - [`app_movil/lib/features/auth/presentation/pages/register_auth_screen.dart`](../app_movil/lib/features/auth/presentation/pages/register_auth_screen.dart)
  - [`app_movil/lib/features/auth/presentation/widgets/v2_security_views.dart`](../app_movil/lib/features/auth/presentation/widgets/v2_security_views.dart)
  - [`app_movil/lib/features/auth/presentation/widgets/v2_student_auth_views.dart`](../app_movil/lib/features/auth/presentation/widgets/v2_student_auth_views.dart)
  - [`app_movil/lib/features/company/presentation/pages/company_forgot_password_screen.dart`](../app_movil/lib/features/company/presentation/pages/company_forgot_password_screen.dart)
  - [`app_movil/test/startup_animation_test.dart`](../app_movil/test/startup_animation_test.dart)
  - [`app_movil/test/w02_auth_web_flow_test.dart`](../app_movil/test/w02_auth_web_flow_test.dart)
- **Next.js:**
  - [`app_web/src/app/verify-email/page.tsx`](../app_web/src/app/verify-email/page.tsx)
  - [`app_web/src/features/auth/components/forgot-password-view.tsx`](../app_web/src/features/auth/components/forgot-password-view.tsx)
  - [`app_web/src/features/auth/components/participant-register-view.tsx`](../app_web/src/features/auth/components/participant-register-view.tsx)
  - [`app_web/src/features/auth/components/participant-review-step.tsx`](../app_web/src/features/auth/components/participant-review-step.tsx)
  - [`app_web/src/features/auth/utils/validation.ts`](../app_web/src/features/auth/utils/validation.ts)
  - [`app_web/tests/e2e/run-m02b-e2e.mjs`](../app_web/tests/e2e/run-m02b-e2e.mjs)
  - [`app_web/tests/unit/participant-registration.test.tsx`](../app_web/tests/unit/participant-registration.test.tsx)
- **Web Admin:**
  - [`web_admin/app/dashboard/usuarios/page.tsx`](../web_admin/app/dashboard/usuarios/page.tsx)
  - [`web_admin/app/terminos/page.tsx`](../web_admin/app/terminos/page.tsx)
  - [`web_admin/tests/roster_client.test.mjs`](../web_admin/tests/roster_client.test.mjs)

---

## 23. Riesgos restantes

1. **Dependencia operativa del padrón para correos alternativos:** Mientras `InstitutionalRecord.institutionalEmail` siga conteniendo `@uamv.edu.ni` para un estudiante específico y la universidad no aporte un segundo factor de verificación (SSO/IdP o PIN institucional en el Excel), el sistema rechazará intencionalmente el registro con un Gmail distinto (`INSTITUTIONAL_EMAIL_MISMATCH`) para impedir suplantación por solo conocer el CIF.
2. **Navegadores no instalados localmente:** En el entorno actual de pruebas, Playwright validó Chromium (`158.0.8127.36`), mientras Firefox y WebKit devolvieron `UNAVAILABLE`.
3. **Ejecución en vivo en emulador Android y envío SMTP real:** Aunque `flutter build apk --debug` y las 542 pruebas `flutter test` pasaron y el transporte SMTP se probó simulado, en esta ejecución no se levantó emulador Android interactivo ni se conectó SMTP real (prohibido en desarrollo/QA T19).

---

## 24. Pendientes para Notion

- Registrar cierre técnico de **T19 — Correos electrónicos de cualquier dominio para estudiantes y egresados**.
- Elevar decisión institucional pendiente a Registro Académico / TI UAM: mecanismo oficial autorizado para vincular CIF cuando el estudiante elija un correo personal distinto al `@uamv.edu.ni` histórico (exportación directa en Excel, SSO institucional o PIN de activación).
- Actualizar matriz de pruebas M07 dejando constancia de Firefox/WebKit pendientes de binario en host CI si se requiere validación multi-motor completa.

---

## 25. Recomendación para T20

En **T20** (puesta a punto de infraestructura real / despliegue, **no implementado aquí**):
1. Configurar y probar conectividad **SMTP institucional/transaccional real** asegurando entregabilidad (SPF/DKIM/DMARC) hacia Gmail, Outlook, Yahoo y dominios corporativos externos.
2. Definir e implementar con Registro Académico el mecanismo oficial seleccionado (Sección 6) si se desea que estudiantes cuyo `Padron` conserva `@uamv.edu.ni` cambien o registren un correo externo de contacto de forma autónoma sin intervención administrativa.
3. Ejecutar validación completa multi-navegador (incluyendo Firefox/WebKit) y prueba humo en dispositivo/emulador Android apuntando al entorno de staging antes de liberar producción.

---

**Veredicto final: COMPLETADO**
Se eliminó completamente la restricción técnica y de UI del dominio institucional para estudiantes y egresados en backend, Flutter, Next.js y Web Admin sin vulnerar la identidad CIF, conservando las 35 migraciones, la compatibilidad histórica/T04/M07 y dejando la base habitual intacta.
