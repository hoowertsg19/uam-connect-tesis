# T12 · Horarios académicos y disponibilidad laboral

## Modelo y reglas

`ParticipantWeeklySchedule` pertenece al perfil del participante. Contiene una revisión para toda la semana y dos indicadores independientes para declarar y compartir la disponibilidad. `ParticipantScheduleBlock` identifica cada bloque de clase o intervalo laboral. `AcademicScheduleDocument` guarda la referencia y los metadatos del PDF vigente.

La semana usa días del 1 al 7, de lunes a domingo, y minutos locales de `America/Managua`. La API usa `HH:mm`, entre `00:00` y `23:59`. Los intervalos son semiabiertos y tienen duración positiva. Se admiten dos bloques adyacentes. Las clases vigentes se comprueban conjuntamente entre todas las matrículas y contra los intervalos laborales guardados. Los intervalos laborales también se comprueban entre sí. Los límites por cuenta son 112 bloques de clase y 56 intervalos laborales.

La asociación académica usa el identificador de matrícula de T05 y su clave compuesta de T03. Cuando hay una matrícula activa verificada, se requiere elegir la carrera. Los perfiles históricos sin matrícula verificada pueden registrar un horario manual y conservan la carrera de su perfil como etiqueta. El período es opcional y solo se ofrece si la matrícula tiene un período disponible en la observación institucional vigente.

La disponibilidad puede quedar sin completar, declararse sin intervalos o declararse con uno o varios intervalos por día. Las empresas reciben intervalos solo si la persona activa el permiso de compartir y existe una postulación propia que sigue autorizada. Retirar la postulación elimina el acceso. Se conserva el campo histórico de disponibilidad general del perfil.

## Contrato HTTP

Todos los cambios reciben `X-Schedule-Revision` con la revisión leída y devuelven la semana actualizada. Una revisión obsoleta devuelve `409 SCHEDULE_REVISION_CONFLICT`. La validación de conflictos y las escrituras se confirman en una sola transacción. El historial de auditoría registra la acción y la fecha, con acceso restringido a los datos operativos.

| Método | Ruta | Datos |
| --- | --- | --- |
| GET | `/api/profile/student/schedule` | Revisión, matrículas, clases, disponibilidad y metadatos del PDF propio. |
| POST | `/api/profile/student/schedule/classes` | `day, start, end, active` y opcionales `enrollmentId, title, period`. |
| PATCH / DELETE | `/api/profile/student/schedule/classes/:blockId` | Edita o elimina un bloque propio. |
| GET / PUT | `/api/profile/student/schedule/availability` | Consulta o guarda `declared, shared, intervals[]`. Los intervalos existentes conservan su ID cuando se envía. |
| PUT / DELETE | `/api/profile/student/schedule/document` | Adjunta o sustituye con el campo multipart `file`, o retira el PDF. |
| GET | `/api/profile/student/schedule/document/download` | Descarga privada del PDF propio. |
| GET | `/api/company/applications/:applicationId/availability` | `timeZone` y `availability`. `availability` es `null` si no se comparte, `[]` si se declaró que no hay intervalos, o una lista de `day, start, end`. |

La API usa `400` para entrada inválida, `401` para sesión inválida, `403` para rol no autorizado, `404` para recurso inexistente o ajeno, `409` para solapamiento o revisión obsoleta, `413` para exceso de tamaño, `415` para formato distinto de PDF y `503` para almacenamiento temporalmente indisponible.

## PDF y privacidad

El PDF opcional se valida estructuralmente con el validador de T11 y conserva el límite de 5 MiB. El objeto usa un identificador propio bajo el adaptador local privado o Supabase Storage, según la configuración existente. El diario compartido de cargas protege los objetos referenciados y permite reintentar la limpieza después de una sustitución, retirada o fallo. La base de datos guarda metadatos y huella SHA-256.

El PDF y los nombres de asignaturas se consultan exclusivamente desde la sesión del titular. Los expedientes de empresa muestran solo la disponibilidad expresamente compartida, con hora local de Managua. El resumen no incluye matrícula, asignaturas, PDF ni datos de rendimiento académico. El horario funciona como información del participante y no interviene en decisiones automáticas de postulación o contratación.

El contrato de bloques permite que T13 presente propuestas en el futuro. Su persistencia seguirá requiriendo confirmación del titular, la revisión vigente y las mismas validaciones temporales.

## Archivos

| Área | Archivos |
| --- | --- |
| Prisma | `backend_api/prisma/schema.prisma` y `backend_api/prisma/migrations/20261120050000_t12_participant_weekly_schedule/migration.sql`. |
| Backend | `backend_api/src/services/participantSchedule.js`, `backend_api/src/controllers/participantScheduleController.js`, `backend_api/src/routes/profileRoutes.js`, `backend_api/src/routes/companyRoutes.js`, `backend_api/src/middlewares/uploadMiddleware.js` y `backend_api/src/utils/cvStorage.js`. |
| Next.js | `app_web/src/features/participant/weekly-schedule.tsx`, `app_web/src/features/participant/student-profile-page.tsx`, `app_web/src/features/company/declared-availability.tsx` y `app_web/src/features/company/applicants-views.tsx`. |
| Flutter | `app_movil/lib/features/student/presentation/widgets/weekly_schedule.dart`, `app_movil/lib/features/student/presentation/pages/student_profile_tab.dart`, `app_movil/lib/features/company/presentation/pages/company_applicant_detail_screen.dart`, `app_movil/lib/features/company/presentation/widgets/company_applicant_workspace.dart` y `app_movil/lib/core/services/cv_selection.dart`. |
| Pruebas | `backend_api/tests/participant_schedule.test.js`, `app_web/tests/e2e/run-t12-e2e.mjs` y `app_movil/test/weekly_schedule_test.dart`. |
