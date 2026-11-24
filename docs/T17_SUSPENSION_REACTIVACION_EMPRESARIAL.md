# T17 · Suspensión y reactivación empresarial

Desde **Administración → Empresas → Expediente**, una cuenta administradora activa puede consultar el estado, el historial y el impacto operativo de la decisión. La confirmación exige un motivo de 5 a 1000 caracteres. El historial muestra la fecha, el administrador, el motivo, el estado previo y posterior y la revisión. Cada decisión genera un aviso interno a la empresa y un evento en la bitácora general.

## Modelo, reglas y permisos

`CompanyProfile.approvalStatus` conserva el resultado de la revisión institucional. `operationStatus` distingue `ENABLED` y `SUSPENDED`, `operationRevision` controla las decisiones concurrentes y `lastSuspendedAt` conserva la última fecha de suspensión. Solo las empresas aprobadas pueden completar transiciones entre esos estados. `CompanyOperationEvent` guarda cada decisión y su identificador de reintento. La migración aditiva es `20261121010000_t17_company_operations`.

La API verifica el estado operativo en PostgreSQL para cada solicitud empresarial protegida, incluidas las rutas antiguas. Una cuenta suspendida conserva sesión, avisos, la consulta del perfil y su historial T16 a través de la API. Flutter y Next.js muestran las acciones de consultar avisos, actualizar el estado y cerrar la sesión. La habilitación se actualiza al retomar el uso o mediante consulta periódica. El backend aplica el bloqueo inmediatamente.

Una transacción registra el cambio de estado, la auditoría y el aviso. Los motivos quedan en el expediente administrativo. El mensaje del buzón omite dichos motivos y su entrega interna es independiente de SMTP. Un reintento con la misma clave, acción, revisión, motivo y administrador devuelve el mismo evento con el estado vigente. Una referencia reutilizada para otro contenido o una revisión obsoleta devuelve 409.

Los bloqueos se adquieren en el orden empresa, vacante y postulación cuando corresponden. Al competir la suspensión y la aceptación, la primera operación que adquiere el bloqueo de la empresa determina el orden. Una aceptación que se ejecuta después de una suspensión confirmada devuelve `403 COMPANY_SUSPENDED` y deja la postulación y sus reservas tal como estaban.

## Vacantes, pasantías y compatibilidad

Al suspender se activa `Job.reactivationReviewRequired` en las vacantes abiertas o pausadas. La barrera evita su publicación y nuevas postulaciones en catálogo, recomendaciones, guardados y enlaces directos. Los guardados conservan el elemento y lo muestran como no disponible. La empresa reactivada puede pausar o iniciar la revisión material de una vacante, editarla y enviarla por el flujo existente. Solo una aprobación institucional posterior quita la barrera. La moderación tampoco puede publicar una vacante mientras la empresa esté suspendida.

Se conservan las versiones de vacantes, estados de postulaciones, pasantías pendientes de inicio, activas, completadas y canceladas, resultados laborales y reportes. La lista administrativa de pasantes distingue los activos de empresas suspendidas para seguimiento mediante T07. Una revisión T16 puede resolverse explícitamente en administración aun durante una suspensión. Su decisión no cambia la habilitación y reactivar no resuelve expedientes de identidad. Los campos operativos están protegidos en T15 y la aprobación de identidad conserva su propia revisión. El sector T14 se conserva.

## Contratos HTTP

| Método y ruta | Respuesta |
| --- | --- |
| `GET /api/company/operation-status` | `approvalStatus`, `operationStatus`, `operationRevision`, `lastSuspendedAt` y `canOperate`. |
| `GET /api/admin/workspace/companies/:id/operation-status` | Estado, impacto, último motivo de suspensión e historial privado. Acepta el cursor `before` devuelto como `nextBefore`. |
| `PATCH /api/admin/workspace/companies/:id/operation-status` | Recibe `{ target, revision, requestKey, reason }`. Devuelve estado vigente, identificador de operación y `replayed`. |

Las rutas mantienen el envoltorio habitual. Los códigos HTTP incluyen 400 para entrada inválida, 401 para sesión revocada, 403 para falta de permiso o empresa suspendida, 404 para empresa inexistente en administración y 409 para transición incompatible o concurrente. El detalle público de una vacante afectada devuelve 404 con un mensaje neutral. Una nueva postulación rechazada por la barrera devuelve `409 JOB_NOT_OPEN`.

## Archivos

- Prisma · `backend_api/prisma/schema.prisma`, `backend_api/prisma/migrations/20261121010000_t17_company_operations/migration.sql`.
- Backend · `src/middlewares/authMiddleware.js`, `src/routes/adminRoutes.js`, `src/routes/companyRoutes.js`, `src/controllers/adminController.js`, `src/controllers/companyController.js`, `src/controllers/companyProfileController.js`, `src/controllers/internshipController.js`, `src/controllers/jobController.js`, `src/controllers/participantController.js`, `src/services/companyOperations.js`, `src/services/companyOperationPolicy.js`, `src/services/companyProfilePolicy.js`, `src/services/companyIdentityChanges.js`, `src/services/companyCommunity.js`, `src/services/jobCatalogService.js`, `src/services/jobIntegrityService.js`, `src/services/vacancyService.js`, `src/services/publicCompanyProfile.js`, `src/services/publishedJob.js`, `src/services/internshipService.js`, `src/services/internshipEmployment.js`.
- Flutter · `app_movil/lib/core/router.dart`, `lib/features/company/data/company_job_model.dart`, `lib/features/company/presentation/widgets/company_operation_gate.dart`, `lib/features/company/presentation/pages/company_vacancies_screen.dart`, `lib/features/student/data/student_saved_job_model.dart`, `lib/features/student/presentation/pages/student_saved_jobs_tab.dart`.
- Next.js · `app_web/src/features/auth/components/protected-route-guard.tsx`, `src/features/company/operation-gate.tsx`, `src/features/company/vacancies/api.ts`, `src/features/company/vacancies/types.ts`, `src/features/company/vacancies/vacancy-list-view.tsx`.
- Web Admin · `web_admin/lib/apiClient.ts`, `web_admin/components/admin/case-detail.tsx`, `web_admin/components/admin/management-list.tsx`, `web_admin/components/admin/company-operation-card.tsx`.
- Pruebas · `backend_api/tests/company_operations.test.js`, `backend_api/tests/core_jobs.test.js`, `backend_api/tests/core_apply.test.js`, `backend_api/tests/public_company_profile.test.js`, `app_movil/test/company_operation_gate_test.dart`, `app_web/tests/unit/company-operation-gate.test.tsx`, `app_web/tests/e2e/run-company-operations-e2e.mjs`.

## Validación de la migración

PostgreSQL 18 desechable aplicó las 35 migraciones con un propietario sintético sin privilegios de superusuario. Una segunda base de la misma instancia aplicó las primeras 34, recibió una empresa y una vacante sintéticas y después aplicó T17. Las huellas de los campos preexistentes fueron idénticas antes y después de la actualización.

Las comprobaciones aprobaron 239 pruebas en la suite general backend, con 37 omitidas por requerir activación explícita. En ejecuciones focalizadas aprobaron 23 pruebas T17 y de vacantes, y 22 regresiones T14–T16. Se verificó la conservación de pasantías y resultados T07/T08 y los totales T09 antes y después de la suspensión. Next.js aprobó 147 pruebas y Web Admin 67. Chromium cubrió suspensión, reactivación, historial, privacidad del aviso y cinco anchos de pantalla. Flutter aprobó 36 pruebas focalizadas y de regresión.

La base habitual quedó fuera del procedimiento. Las pruebas físicas generales corresponden a T18–T20.
