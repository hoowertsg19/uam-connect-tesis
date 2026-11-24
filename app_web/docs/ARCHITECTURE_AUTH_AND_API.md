# Arquitectura de Integración Backend y Sesión por Pestaña (D02)

La revisión SEC-02 actualiza la política de sesión para Next.js y Flutter nativo. La sección «D02 vigente desde SEC-02» documenta el contrato actual. Las especificaciones de M02 y las referencias a Flutter Web que siguen describen la línea base histórica.

## 1. Principio de integración con `backend_api`

- `app_web` consume exclusivamente el API REST existente de `backend_api` (`Express 5 + Prisma 7`) mediante el cliente tipado `src/lib/api/client.ts`.
- **No se duplica Prisma**, **no existe conexión directa del navegador a PostgreSQL** y **no se crean endpoints nuevos ni un segundo sistema de usuarios**.
- La URL base se configura vía `NEXT_PUBLIC_API_URL` (`http://localhost:5000/api` por defecto en desarrollo, compatible con `CORS_ORIGIN` de `backend_api` para `http://localhost:3000`).
- Todas las respuestas cumplen el contrato `{ success: boolean, data: T, message: string, code?: string }`.

## 2. Garantías del cliente HTTP (`src/lib/api/`)

1. **Configuración por entorno:** `getApiBaseUrl()` y `buildApiUrl()` validan y normalizan la URL base.
2. **Manejo consistente de errores:** `ApiError` tipado (`http`, `network`, `timeout`, `aborted`, `invalid_response`) con mensajes seguros en español y `sanitizeServerMessage()` para evitar filtrar JWTs o trazas internas.
3. **Cancelación y timeouts:** Soporte nativo de `AbortSignal` y timeout por defecto (`15 000 ms`), acompañado del hook `useApiRequest` que aborta peticiones obsoletas al desmontar o re-ejecutar.
4. **Cero credenciales en cookies/URL:** Las llamadas usan `credentials: "omit"` y nunca serializan tokens o datos privados en query strings.

## 3. Aislamiento de sesión por pestaña (D02)

### Por qué NO usar cookies compartidas
En Next.js es común migrar la autenticación hacia cookies (`HttpOnly` o `document.cookie`), pero las cookies pertenecen al **origen completo** y se comparten automáticamente entre todas las pestañas abiertas del navegador. Eso rompería la especificación D02 vigente en Flutter Web, donde un usuario o evaluador puede mantener cuentas independientes en pestañas distintas sin pisar la sesión de otra pestaña.

### Diseño implementado (`src/lib/auth/tab-session-store.ts`)
Se replica exactamente el contrato de `app_movil/lib/core/services/browser_session_store.dart`:

1. **Almacén aislado por pestaña:** El JWT se guarda únicamente dentro de `window.sessionStorage` bajo la clave `uam.session.v2` en formato `{ v: 2, binding, jwt }`.
2. **Enlace criptográfico por pestaña (`window.name`):** Se genera un identificador aleatorio de 24 bytes (codificado en Base64URL de 32 caracteres vía `crypto.getRandomValues`) y se guarda una marca **sin credenciales** en `window.name` (`uam.session.v2:<binding>`).
3. **Invalidación previa al borrado:** Al escribir o cerrar sesión (`clear()`), se limpia primero `window.name` y se verifica su borrado antes de eliminar `sessionStorage`. Si un registro residual en `sessionStorage` no coincide exactamente con `window.name`, se descarta y se invalida la sesión.
4. **Retiro de claves heredadas:** Se limpian claves legacy en `localStorage` sin migrar ni reutilizar tokens antiguos, y sin afectar las claves de `web_admin` (`uam_admin_token`, `uam_admin_user`).

### Implicación para SSR y Middleware en M02
- Dado que `sessionStorage` y `window.name` residen exclusivamente en el navegador y no se envían en cabeceras HTTP automáticas de navegación SSR, los **Server Components** renderizan únicamente cascarones públicos o estados de carga iniciales.
- La verificación de sesión activa (`GET /api/auth/me` con `Authorization: Bearer <token>`), los guardias de rol (`STUDENT`, `ALUMNI`, `COMPANY`) y el manejo de `401` / `403` (`PASSWORD_CHANGE_REQUIRED`, `COMPANY_NOT_ENABLED`) se ejecutarán en capa cliente (`SessionProvider` en M02) antes de revelar rutas privadas.
- Para mitigar riesgos XSS sobre `sessionStorage`, `next.config.ts` aplica `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin` y `Content-Security-Policy` restrictiva (`frame-ancestors 'none'; object-src 'none'; base-uri 'self'`), además de prohibir cualquier almacenamiento de tokens en `localStorage` o URLs.


## 4. Contratos reales de autenticación auditados en `backend_api` (M02-A)

### 4.1 Endpoints utilizados en M02-A
1. `POST /api/auth/login` (`auth: "none"`)
   - Solicitud: `{ email: string, password: string }` (el backend normaliza `email` a minúsculas y recorta espacios).
   - Respuesta `200`:
     ```ts
     {
       success: true,
       data: {
         token: string, // JWT HS256 con { userId, role, authVersion }, expiración 1d
         requiresEmailVerification: boolean,
         verificationRequestId: string | null,
         requiresRegistrationReview: boolean,
         mustChangePassword: boolean,
         user: {
           id: string,
           email: string,
           role: "ADMIN" | "STUDENT" | "ALUMNI" | "COMPANY",
           approvalStatus: "PENDING" | "APPROVED" | "REJECTED",
           verified: boolean,
           emailVerified: boolean,
           canApply: boolean,
           profilePictureUrl: string | null,
           firstName: string | null,
           lastName: string | null
         }
       },
       message: string
     }
     ```
   - Respuestas de error reales:
     - `400`: correo o contraseña vacíos.
     - `401`: credenciales inválidas o usuario inexistente (`"Credenciales inválidas."`).
     - `403`: empresa `PENDING` (`"Tu cuenta de empresa está pendiente de aprobación..."`) o `REJECTED` (`"Tu solicitud de empresa fue rechazada..."`).
     - `429`: límite de tasa en `/api/auth/*` (`authLimiter`).
2. `GET /api/auth/me` (`auth: "required"`)
   - Valida el JWT vigente contra PostgreSQL (`verifyToken` comprueba firma, expiración `exp`, existencia del usuario, `authVersion === user.authVersion`, estado `APPROVED` para `COMPANY`, y luego `getMe` recalcula `mustChangePassword`, `approvalStatus`, `verified`, `emailVerified`, `canApply`, `requiresEmailVerification` y `requiresRegistrationReview`).
   - Errores reales de sesión:
     - `401 AUTH_REQUIRED`: falta encabezado `Authorization: Bearer <token>`.
     - `401 INVALID_SESSION`: JWT malformado, expirado o manipulado.
     - `401 SESSION_REVOKED`: `authVersion` del token ya no coincide con la versión en base de datos.
     - `401 INVALID_TOKEN_PURPOSE`: token emitido solo para revisión de registro y no para sesión general.
     - `403 COMPANY_NOT_ENABLED`: la cuenta empresarial dejó de estar en `APPROVED`.
     - `403 PASSWORD_CHANGE_REQUIRED`: la cuenta tiene `mustChangePassword = true` y solicita una ruta privada restringida.
3. Endpoints provisionales de comprobación de autorización por rol en M02-A:
   - Participante (`STUDENT` | `ALUMNI`): `GET /api/profile/student` protegido por `verifyToken` + `requireParticipant`.
   - Empresa (`COMPANY`): `GET /api/company/profile` y `GET /api/company/dashboard` protegidos por `verifyToken` + `requireCompany`.

## 5. Ciclo de sesión histórico de M02

1. **Hidratación segura en Next.js App Router:** El proveedor inicia en estado `restoring` tanto en SSR como en el primer render cliente, sin leer `window.sessionStorage` durante SSR ni mostrar datos previos mientras restaura la pestaña activa.
2. **Validación real contra el servidor al restaurar:** Si `tabSessionStore.read()` devuelve un JWT, primero verifica su formato y expiración local (`exp`) sin asumir autoridad; inmediatamente valida con `GET /api/auth/me` y solo entonces pasa a `authenticated`. Si el JWT ya expiró localmente o el servidor responde `401`/`403`, limpia `tabSessionStore` en esta única pestaña y expone un motivo explícito (`expired`, `revoked`, `disabled`, `password_change_required`, etc.).
3. **Serialización y guardas generacionales:** Todas las transiciones (`signIn`, `restoreSession`, `refreshSession`, `signOut`) incrementan un contador monotónico de generación (`operationEpochRef`) y cancelan solicitudes previas mediante `AbortController`. Cualquier respuesta tardía cuya generación no coincida con la activa se descarta silenciosamente, evitando que una petición rezagada sobrescriba un cierre de sesión o cambio de cuenta en la misma pestaña.
4. **Aislamiento D02:** El cierre de sesión (`signOut`) invalida primero `window.name` y borra `sessionStorage` en esta pestaña únicamente, aborta consultas en curso y limpia el estado en memoria sin tocar `localStorage`, cookies ni otras pestañas abiertas.

### D02 vigente desde SEC-02

El cierre confirmado revoca en Express la sesión individual de esa pestaña o dispositivo. El apartado anterior conserva el comportamiento histórico evaluado en la primera regresión web. Cada inicio crea una sesión persistida en PostgreSQL. El middleware contrasta su propietario, rol, vigencia y versión global de cuenta en las peticiones protegidas. Los JWT antiguos sin identidad de sesión requieren un nuevo acceso al activar esta revisión.

El access token dura 15 minutos para limitar la vigencia de una credencial copiada. Una renovación válida amplía la ventana de inactividad hasta siete días, con un límite absoluto de treinta días desde el acceso inicial. Este compromiso permite regresar durante la semana académica y exige autenticación periódica. El cambio de authVersion invalida todas las sesiones anteriores de la cuenta.

Express genera un secreto aleatorio de 256 bits para renovar y conserva su huella SHA-256. La rotación utiliza un bloqueo de fila en PostgreSQL compartido por todas las instancias. Durante diez segundos un segundo uso del token consumido obtiene 409 sin emitir otro par. Después de esa ventana el servidor revoca esa sesión. La pérdida de la respuesta de rotación puede exigir un nuevo acceso. El mantenimiento de WEB-01B elimina hasta cien sesiones por lote cuando han pasado siete días desde su expiración absoluta. Sus huellas se eliminan por cascada. Si el servidor falla al cerrar la sesión, los clientes permiten reintentar.

La web llama a su propio servidor Next.js para iniciar, renovar y cerrar la sesión. El servidor custodia el refresh token mediante cookie HttpOnly, Secure y SameSite=Strict restringida a /api/session. Los POST exigen el origen exacto y la cabecera X-UAM-Session. Las llamadas ordinarias a Express usan Bearer. Los proyectos separados requieren HTTPS, una URL de Express confiable, UAM_SESSION_ORIGIN con el origen HTTPS del portal y orígenes CORS explícitos para cada cliente autorizado. La validación local cubre loopback. El despliegue deberá comprobar sus dominios definitivos.

## 6. Matriz de rutas públicas, protegidas y preparadas para M02-B

- `/role-selection` (`AUTH-01`): pública; selector institucional de acceso.
- `/login` (`AUTH-02`): pública; login exclusivo de participantes (`STUDENT`, `ALUMNI`). Rechaza cuentas `COMPANY` o `ADMIN` antes de persistir sesión.
- `/company-login` (`AUTH-03`): pública; login exclusivo de empresas (`COMPANY`). Rechaza cuentas `STUDENT`, `ALUMNI` o `ADMIN` antes de persistir sesión.
- `/student-dashboard` (provisional M02-A): protegida; exige sesión válida con rol `STUDENT` o `ALUMNI`.
- `/company-dashboard` (provisional M02-A): protegida; exige sesión válida con rol `COMPANY`.
- `/route-denied`: vista explícita de acceso denegado por rol o estado de cuenta sin exponer información de otro rol.
- `/register`, `/company-register`, `/forgot-password`: destinos informativos preparados para M02-B sin simular formularios ni lógica inexistente.
