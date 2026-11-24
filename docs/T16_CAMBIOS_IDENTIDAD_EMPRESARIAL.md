# T16 · Revisión de cambios de identidad empresarial

Dentro de **Perfil empresarial** en Flutter y Next.js, la empresa puede solicitar una modificación, comparar los valores, seguir el expediente y retirar una solicitud pendiente. La edición ordinaria T15 usa sus controles y contrato existentes. El apartado **Administración → Empresas → Solicitudes de modificación** presenta pendientes e historial, permite comparar los valores al solicitar, vigentes y propuestos, e identifica a la cuenta solicitante y a quien resolvió. Ambas decisiones requieren motivo y confirmación.

## Política y persistencia

La política T15 centraliza los campos críticos `companyName`, `nif` y `contactName`. T16 acepta exclusivamente esos campos. Los nombres admiten Unicode NFC y texto plano. El NIF/RUC admite los dos formatos que ya aparecen en el registro Flutter y Next.js. La validación exige un valor distinto para cada campo seleccionado. Los motivos contienen de 3 a 1000 caracteres de texto plano.

`CompanyIdentityChange` conserva identificadores de empresa, solicitante y responsable de la decisión, revisión de referencia, valores anteriores y propuestos, motivos, fechas y estado. La migración aditiva `20261121000000_t16_company_identity_changes` crea la tabla y el enum, claves foráneas e índices. El índice parcial único por empresa impide dos pendientes incluso si otra aplicación intenta escribir directamente. Una clave de envío de 32 dígitos hexadecimales es única para cada empresa y permite repetir la misma petición con seguridad incluso si se perdió la respuesta. Reutilizar esa clave con otros datos devuelve conflicto.

| Estado | Resultado |
| --- | --- |
| `PENDING` | Identidad vigente conservada. Puede retirarla su solicitante o resolverla un administrador activo autorizado. |
| `APPROVED` | Los campos se aplican juntos y aumenta la revisión T15. |
| `REJECTED` | Se conserva la identidad y queda disponible el motivo administrativo. |
| `CANCELLED` | Se conserva la identidad y el retiro permanece en el historial. |

Las rutas de empresa conservan el guard de sesión, el rol y la habilitación existentes. Derivan la empresa del vínculo único `CompanyProfile.userId`. El panel exige rol ADMIN y `AdminProfile.isActive`. La operación comprueba nuevamente el estado del revisor y deniega la autorrevisión.

La aprobación serializa operaciones del mismo perfil. La API compara con los valores anteriores únicamente los campos de identidad solicitados. Una edición ordinaria de T15 puede incrementar la revisión mientras la solicitud está pendiente. Si cambió un valor de identidad solicitado, la aprobación devuelve 409. El revisor puede rechazar el expediente y la empresa puede presentar uno nuevo. Al aplicar un NIF, se comparan las identificaciones existentes con mayúsculas y separadores normalizados. Dos aprobaciones T16 con la misma identificación se serializan. La política actual de altas empresariales se conserva.

## HTTP

| Actor | Rutas |
| --- | --- |
| Empresa | `GET` y `POST /api/company/profile/identity-changes`, `GET /api/company/profile/identity-changes/:id`, `POST /api/company/profile/identity-changes/:id/cancel`. |
| Administración | `GET /api/admin/workspace/companies/identity-changes`, `GET /api/admin/workspace/companies/identity-changes/:id`, `POST /api/admin/workspace/companies/identity-changes/:id/decision`. |

La creación envía `{ requestKey, revision, proposed, reason }`. Para decidir se envía `{ decision, reason }`. Las listas usan `page`, `limit` y `status`. La lista empresarial incluye el identificador del expediente pendiente cuando existe. Los endpoints devuelven 400 para entrada inválida, 401 para sesión inválida, 403 para falta de permisos, 404 para expediente ajeno o inexistente, 409 para conflicto y 422 para datos incompatibles.

## Auditoría y avisos

Las operaciones registran empresa, cuenta, expediente, nombres de campos y revisión en `ActivityLog`. Los valores de identidad y motivos permanecen en el expediente autorizado. La decisión, el cambio de perfil, la auditoría y el aviso interno se confirman en una sola transacción. El aviso genérico llega al buzón empresarial, enlaza con su perfil y carece de identificaciones legales. La decisión queda disponible con SMTP desactivado. El contenido y las referencias históricas de vacantes, postulaciones y pasantías se conservan.

## Archivos

- Backend · `backend_api/prisma/schema.prisma`, `backend_api/prisma/migrations/20261121000000_t16_company_identity_changes/migration.sql`, `backend_api/src/services/companyProfilePolicy.js`, `backend_api/src/services/companyIdentityChanges.js`, `backend_api/src/routes/companyRoutes.js`, `backend_api/src/routes/adminRoutes.js`.
- Next.js · `app_web/src/features/company/identity-changes.tsx`, `app_web/src/features/company/profile-page.tsx`, `app_web/src/features/company/notifications-api.ts`.
- Flutter · `app_movil/lib/features/company/presentation/widgets/company_identity_changes.dart`, `app_movil/lib/features/company/presentation/pages/company_profile_screen.dart`, `app_movil/lib/features/company/presentation/pages/company_notifications_screen.dart`.
- Administración · `web_admin/app/dashboard/empresas/page.tsx`, `web_admin/components/admin/company-identity-review.tsx`, `web_admin/lib/apiClient.ts`.
- Pruebas · `backend_api/tests/company_identity_changes.test.js`, `backend_api/tests/company_identity_changes_postgres.test.js`, `backend_api/tests/company_profile_edit_postgres.test.js`, `app_movil/test/company_identity_changes_test.dart`, `app_web/tests/e2e/run-company-identity-e2e.mjs`.

## Verificación local

- PostgreSQL 18 desechable, datos sintéticos y 34 migraciones verificadas. El paso de la migración 33 a la 34 preservó una empresa de prueba preexistente. La base habitual quedó fuera del procedimiento.
- Diez pruebas focalizadas de lógica, HTTP y concurrencia, y doce de regresión T14 y T15. La integración T16 también compara las filas históricas T07 y T08 y los totales del reporte institucional T09 antes y después de una aprobación. Un fallo simulado del proveedor SMTP comprueba que la decisión y el aviso interno no dependen del correo.
- Chromium verifica creación, aprobación, rechazo, cancelación y recuperación ante una decisión concurrente entre Next.js y Web Admin. El perfil se comprueba con teclado y a 320, 390, 768, 1024 y 1440 px.
- Flutter · 14 pruebas de solicitud, reintento, retirada, sesión y perfil. Análisis estático y compilaciones Web y Android de depuración completadas.

Las verificaciones físicas generales se reservan para T18–T20.
