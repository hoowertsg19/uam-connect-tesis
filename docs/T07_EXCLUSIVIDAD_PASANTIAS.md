# T07 · Exclusividad y ciclo de pasantías

## Bloque A · PostgreSQL, Prisma y backend

`InternshipClassification` distingue pasantías curriculares y no curriculares por versión publicada. La clasificación la aprueba administración con motivo y bitácora. La versión publicada conserva su clasificación y una corrección posterior requiere publicar otra versión. Las versiones históricas sin clasificación conservan sus valores originales.

`InternshipPlacement` vincula postulación, titular y matrícula. El estado de la postulación sigue su flujo actual. El compromiso tiene su propio ciclo, fechas de reserva, inicio y resolución, y fecha de solicitud de cancelación. La aceptación, el compromiso, el cupo, el evento y la notificación se escriben en una transacción. Las operaciones toman candados en orden **vacante → postulación → cuenta** cuando corresponde. Los índices únicos parciales de PostgreSQL garantizan una reserva abierta por cuenta y por identidad institucional. Otro índice impide repetir la pasantía curricular de una matrícula completada. Los empleos ordinarios siguen disponibles. [Modelo Prisma](../backend_api/prisma/schema.prisma) · [Migración aditiva](../backend_api/prisma/migrations/20261120020000_t07_internship_lifecycle/migration.sql) · [Reglas de exclusividad](../backend_api/src/services/internshipService.js)

La reserva empieza en `ACCEPTED_PENDING_START`. Administración registra el inicio `ACTIVE` y la finalización `COMPLETED`, o resuelve la cancelación justificada `CANCELLED`. La empresa puede solicitar cancelación. Hasta resolverla, la reserva sigue vigente. Si administración rechaza la solicitud, se conserva la reserva y la solicitud queda auditada. La cancelación tampoco reescribe el estado de postulación. El cupo histórico de la vacante sigue el conteo preexistente de postulaciones aceptadas.

Las aceptaciones antiguas quedan en la cola de conciliación y bloquean nuevos compromisos mientras su situación siga indeterminada. Administración puede registrar un compromiso confirmado con matrícula verificada y tipo explícito, o documentar que el caso carece de compromiso vigente. El historial de postulación se conserva. [Controlador e integración](../backend_api/src/controllers/internshipController.js)

| Contrato | Comportamiento |
|---|---|
| `GET /api/participants/jobs/:jobId` | Cuando T07 está activa, las pasantías devuelven elegibilidad, matrículas y, para el propio participante, el enlace al seguimiento si existe un bloqueo. |
| `POST /api/participants/jobs/:jobId/apply` y `POST /api/applications` | Aceptan `internshipEnrollmentId` en JSON y multipart. Se vincula a la intención de envío. Si hay una sola matrícula verificada el servidor puede inferirla. Si hay varias exige elegir o devuelve HTTP 409 con indicación de actualizar el cliente. |
| `GET /api/participants/applications` y `GET /api/participants/applications/:applicationId/internship` | Proyectan el estado propio del compromiso y la selección académica pendiente, con control de titularidad. |
| `PUT /api/participants/applications/:applicationId/internship-enrollment` | Vincula una matrícula elegible a una candidatura propia que sigue pendiente o en revisión. |
| `GET /api/company/jobs/:jobId/applications` y `GET /api/company/applications/:applicationId/internship` | El expediente propio indica elegibilidad y estado. Un conflicto ajeno no expone datos de otra empresa. |
| `PATCH /api/company/applications/:applicationId/status` y `PATCH /api/applications/:applicationId/status` | La aceptación también reserva la pasantía. Un reintento sobre la misma aceptación devuelve el compromiso existente. Un conflicto retorna HTTP 409. |
| `POST /api/company/applications/:applicationId/internship/cancellation-request` | Registra un motivo y deja la resolución pendiente sin liberar la reserva. |
| `GET /api/admin/internships/availability` | Informa si la capacidad está habilitada. |
| `GET /api/admin/internships?mode=commitments\|historical\|classification` y `GET /api/admin/internships/:applicationId` | Compromisos, casos históricos y versiones pendientes de clasificación. El detalle autorizado incluye el motivo de cancelación si existe. |
| `PUT /api/admin/internship-classifications/:versionId` | Clasificación explícita con motivo. |
| `POST /api/admin/internships/:applicationId/decision` | Iniciar, finalizar, aprobar o rechazar cancelación, o conciliar caso histórico con motivo. |

## Bloque B · Flutter, Next.js y administración

El participante elige la matrícula en el flujo de postulación. Una reserva abierta impide nuevas postulaciones a pasantías y el detalle enlaza al seguimiento. El reclutador consulta elegibilidad y compromiso en el expediente, conserva la revisión y puede enviar una solicitud justificada. En el panel administrativo **Vacantes → Gestionar pasantías** aparecen los compromisos, la conciliación y las versiones por clasificar cuando la capacidad está habilitada.

- **Flutter** [Detalle de vacante](../app_movil/lib/features/student/presentation/pages/student_job_detail_screen.dart) · [Seguimiento de pasantía](../app_movil/lib/features/student/presentation/widgets/internship_panel.dart) · [Expediente empresarial](../app_movil/lib/features/company/presentation/pages/company_applicant_detail_screen.dart)
- **Next.js** [Postulación](../app_web/src/features/participant/job-application.tsx) · [Seguimiento de pasantía](../app_web/src/features/participant/internship.tsx) · [Expediente empresarial](../app_web/src/features/company/applicants-views.tsx)
- **Panel administrativo** [Gestión de pasantías](../web_admin/app/dashboard/pasantias/page.tsx) · [Acceso desde vacantes](../web_admin/components/admin/internship-management-link.tsx)

### Verificación local y condiciones de activación

- **Backend.** 49 pruebas aprobadas y 2 omitidas. Incluye la integración T07 en PostgreSQL 18, con dos conexiones esperando simultáneamente por la misma cuenta y exactamente un HTTP 200 y un HTTP 409. Regresión de postulaciones, vacantes, padrón, identidad, perfiles y acceso por CIF. Las suites de integración independientes de T03 y T05 quedaron omitidas. [Prueba de concurrencia](../backend_api/tests/internship_http_postgres.test.js)
- **Flutter.** 34 pruebas aprobadas y análisis focalizado sin hallazgos. [Pruebas de interfaz](../app_movil/test/internship_ui_test.dart)
- **Next.js.** 55 pruebas aprobadas. Typecheck y lint focalizado correctos. [Pruebas de interfaz](../app_web/tests/unit/internship-lifecycle.test.tsx)
- **Panel administrativo.** Typecheck y lint focalizado correctos. Los permisos y decisiones administrativas también se ejercitaron desde HTTP contra PostgreSQL desechable.

Prisma validó el esquema y aplicó las 29 migraciones en la instancia desechable, incluidas T03, T06 y T07. La base habitual quedó intacta. La capacidad permanece apagada con `INTERNSHIP_LIFECYCLE_ENABLED=false`. La activación fuera del entorno de prueba requiere aplicar la cadena de migraciones autorizada, comprobar permisos del rol de ejecución, clasificar versiones institucionales y atender la cola histórica. La verificación de clientes se realizó con pruebas automatizadas de componentes, junto con la integración HTTP real. Queda pendiente la validación visual en navegador y dispositivo.
