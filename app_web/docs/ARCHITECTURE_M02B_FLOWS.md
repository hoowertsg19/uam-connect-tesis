# Arquitectura de Flujos Públicos, Registro, Recuperación y Onboarding (M02-B)

Este documento resume los contratos reales verificados entre `backend_api`, `app_movil` (referencia funcional S10.5) y el diseño **Figma V2 (`12 — V2 Public & Authentication`)** para `app_web`.

## 1. Mapa de Rutas y Cobertura Figma V2

| ID | Ruta en `app_web` | Nodo Figma V2 | Alcance | Protección |
| --- | --- | --- | --- | --- |
| `PUB-01` | `/welcome` | `83:312` | Bienvenida pública UAM Connect, propuesta de valor, pasos y enlaces por perfil | Pública (`/role-selection` sigue como entrada principal de `/`) |
| `AUTH-04` | `/register` | `83:477..562` | Registro participante multipaso: CIF, credenciales + consentimiento, revisión de perfil | Pública / flujo controlado |
| `AUTH-05` | `/register` (paso OTP/resultado) y `/verify-email` | `83:592..630` | Verificación de correo OTP (6 dígitos), reenvío con cooldown/límites, resultado `APPROVED`/`PENDING`/`REJECTED` | Pública / reanudación |
| `REC-01..04` | `/forgot-password` | `83:868..904` | Solicitud de recuperación, verificación OTP, nueva contraseña con indicador de fuerza y confirmación | Pública (participantes y empresas via `?track=company`) |
| `SEC-01` | `/force-password-change` | Flujo `company_force_password_screen` | Cambio obligatorio de contraseña temporal emitida para empresas (`mustChangePassword: true`) | Token transitorio en memoria (no persistido en `tabSessionStore`) |
| `AUTH-06` | `/auth-restart/[step]` + recuperación inline en login | `83:647` | Recuperación segura de flujo interrumpido o revisión pendiente (`registration-review/resume`) sin exponer sesiones previas | Pública / transición |
| `AUTH-07` | `/student-welcome`, `/student-skills` | `83:667..688` | Bienvenida participante y selección de competencias (>=3), áreas y modalidades (`PUT /api/profile/student`) | Participante (`STUDENT` / `ALUMNI` `APPROVED`) |
| `AUTH-08` | `/company-terms` | `83:712` | Términos de uso, condiciones para empresas y validación institucional UAM | Pública |
| `AUTH-09` | `/company-register` | `83:737..806` | Registro empresarial en 2 pasos (datos fiscales NIF/sector + contacto/ubicación/privacidad) y pantalla de estado (`PENDING`/`APPROVED`/`REJECTED`) | Pública |
| `AUTH-10` | `/company-welcome`, `/company-onboarding` | `83:821..838` | Bienvenida y presentación organizacional (`PUT /api/company/profile`) | Empresa (`COMPANY` `APPROVED`) |
| `LEGAL-01` | `/privacidad` | Aviso institucional | Consulta en línea del aviso de privacidad oficial desde `GET /api/auth/privacy-policy` | Pública |

> **Nota sobre `/`:** La ruta raíz `/` conserva su redirección a `/role-selection` (`AUTH-01`) para mantener compatibilidad total con los contratos y pruebas verificadas en M01 y M02-A, mientras enlaza de forma bidireccional con `/welcome` (`PUB-01`).

## 2. Contratos Reales del Backend (`backend_api`)

### 2.1 Política de Privacidad y Verificación Institucional
- `GET /api/auth/privacy-policy`
  Retorna `{ registrationAvailable, version, responsible, purpose, retention, contact, content, url?, privacyPolicyUrl? }`.
  Si `registrationAvailable !== true`, los formularios de registro bloquean el envío y muestran el estado institucional con reintento.
- `POST /api/auth/institutional-check` `{ cif }`
  Retorna `{ eligible, academicStatus: 'STUDENT' | 'ALUMNI' | null, mayRequestAlumniReview }`.
  Regla de negocio: un `CIF` de 8 dígitos puede pertenecer al padrón activo (`STUDENT`), al padrón de egresados (`ALUMNI`) o habilitar solicitud excepcional (`mayRequestAlumniReview: true` cuando la persona egresada requiere revisión administrativa).

### 2.2 Registro Participante y Verificación de Correo (`AUTH-04` / `AUTH-05`)
- `POST /api/auth/register/student`
  Payload: `{ email, password, prefillFromRoster: true, cif, role: 'STUDENT' | 'ALUMNI', consentAccepted: true, consentVersion, firstName?, lastName?, major?, gender?, graduationYear? }`.
  Restricciones reales:
  - `STUDENT` exige correo institucional `@uamv.edu.ni`.
  - Contraseña: 8–128 caracteres, al menos 1 mayúscula, 1 número y 1 símbolo especial (`/^(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9\s]).{8,128}$/`).
  - Respuesta `201`: `{ requiresEmailVerification: true, verificationRequestId }`.
- `POST /api/auth/email-verification/confirm` `{ requestId, code, reviewRegistration?: true }`
  Retorna `{ verified, emailVerified, approvalStatus, canApply, reviewToken? }`.
  Errores contemplados: código inválido (`400`), código expirado (`400`/`410`), desafío ya utilizado (`409 CHALLENGE_USED`), registro institucional alterado (`409 INSTITUTIONAL_RECORD_CHANGED`), intentos excedidos (`429 VERIFICATION_ATTEMPTS_EXCEEDED`).
- `POST /api/auth/email-verification/request` `{ requestId }`
  Reenvía el código respetando espera mínima (`429 VERIFICATION_COOLDOWN`, 60 s en UI) y tope por hora (`429 VERIFICATION_RATE_LIMIT`).
- `GET /api/auth/registration-review` y `PUT /api/auth/registration-review`
  Autenticados con `Authorization: Bearer <reviewToken>` (token efímero en memoria React; nunca persistido en `tabSessionStore`).
  Permiten confirmar/corregir `firstName`, `lastName`, `major`, `gender` y `graduationYear`. Al completar (`{ completed: true, approvalStatus }`):
  - `STUDENT` queda `APPROVED`.
  - `ALUMNI` queda `PENDING` hasta aprobación administrativa.
- `POST /api/auth/registration-review/resume`
  Autenticado con token transitorio del login cuando `requiresRegistrationReview: true`; devuelve `{ reviewToken }` para retomar el paso 4.

### 2.3 Recuperación y Cambio Obligatorio de Contraseña
- `POST /api/auth/forgot-password` `{ email }`
  Siempre responde éxito genérico (`{ requested: true }`) para prevenir enumeración de cuentas, salvo límite de tasa (`429`).
- `POST /api/auth/verify-otp` `{ email, otp }`
  Valida el código de 6 dígitos (`{ valid: true }`).
- `POST /api/auth/reset-password` `{ email, token, newPassword }`
  Usa el OTP verificado en el campo `token`, actualiza la contraseña, limpia `mustChangePassword` e incrementa `authVersion` en servidor para revocar sesiones previas.
- `PATCH /api/auth/change-password` `{ newPassword }`
  Usa `Authorization: Bearer <tokenTransitorio>` en memoria cuando el login devolvió `mustChangePassword: true`. El backend incrementa `authVersion`, limpia `mustChangePassword` y retorna `{ requiresLogin: true }`; el cliente limpia el estado transitorio y exige nuevo inicio de sesión con la contraseña definitiva.

### 2.4 Registro y Onboarding de Empresa (`AUTH-08`, `AUTH-09`, `AUTH-10`)
- `POST /api/auth/register/company`
  Payload: `{ companyName, email, nif, sector, phone, location, officeAddress, description, contactName, consentAccepted: true, consentVersion }`.
  Validación NIF: `/^[A-Za-z]{3}\d{7}-[A-Za-z]$/`. Teléfonos centroamericanos `+505`..`+507`/`+501` + 8 dígitos.
  La cuenta se crea con `approvalStatus: 'PENDING'` y `mustChangePassword: true` (bloqueada para login hasta aprobación administrativa en `web_admin`).
- `GET /api/company/profile` y `PUT /api/company/profile`
  Requiere sesión activa `COMPANY` (`APPROVED`). Actualiza `{ companyName, phone, sector, description, location, officeAddress }`.

### 2.5 Onboarding de Participante (`AUTH-07`)
- `PUT /api/profile/student`
  Requiere sesión activa participante (`STUDENT` o `ALUMNI` `APPROVED`). Guarda `skills` (>= 3 competencias requeridas en el paso UI), `preferredTracks`, `preferredModalities`, además de permitir `POST /api/profile/student/completion-animation-shown`.

## 3. Reglas de Seguridad y Estado por Pestaña (D02)

1. Ninguna contraseña ni código OTP se guarda en `URL`, query params, `localStorage`, `sessionStorage` ni logs de consola.
2. Los tokens transitorios (`mustChangePassword`, `reviewToken`, `registrationReview` resume) viven únicamente en memoria React (`SessionProvider` / estado del asistente); nunca se escriben en `tabSessionStore`.
3. Al refrescar durante un flujo transitorio (`mustChangePassword` o asistente multipaso sin completar), la UI muestra una vista segura de recuperación (`AUTH-06`) sin exponer datos de cuentas anteriores.
4. `SessionProvider` conserva intacto el aislamiento D02 por pestaña establecido en M02-A y las invalidaciones de sesión por cambio de contraseña (`authVersion++` -> `401 SESSION_REVOKED`).
