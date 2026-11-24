# T06 · Rendimiento académico y consentimiento

## Bloque A · Padrón, datos y autorización

La migración aditiva conserva las matrículas y el historial de T03. Cada observación puede guardar un promedio decimal, código de escala y período académico. La versión y la fila del padrón conservan la procedencia. PostgreSQL exige que los tres campos estén presentes juntos o sean nulos. Un cero es un promedio válido cuando la escala aprobada lo permite.

La hoja **Matriculas** admite `gradeValue`, `gradeScaleCode` y `gradeAcademicPeriod` como columnas opcionales. Activar un lote con promedios exige `ACADEMIC_ENROLLMENTS_ENABLED=true`, `ACADEMIC_GRADES_ENABLED=true` y una configuración de escalas aprobadas. `ACADEMIC_GRADE_SCALES` acepta un objeto JSON que asigna a cada código sus límites `min` y `max` como decimales textuales. Una configuración vacía, inválida o sin el código del lote bloquea la carga. El archivo anterior sigue vigente ante rechazo. El código no incluye escalas oficiales de ejemplo. [Validación de escalas](../backend_api/src/services/academicGradePolicy.js) · [Importador](../backend_api/src/services/institutionalRosterService.js) · [Activación](../backend_api/src/services/institutionalRosterSource.js)

El consentimiento vincula matrícula, postulación y empresa destinataria. La postulación identifica al participante. Cada concesión o revocación efectiva guarda su fecha y un evento de auditoría. La acción es idempotente y se serializa por postulación. La titularidad, la versión vigente y los permisos empresariales se comprueban en servidor. El consentimiento permite consultar el **promedio vigente** de esa matrícula para la postulación indicada. La persona puede revocar un permiso aunque la matrícula se omita del padrón posterior. [Modelo](../backend_api/prisma/schema.prisma) · [Migración](../backend_api/prisma/migrations/20261120010000_t06_verified_academic_grades/migration.sql) · [Controlador](../backend_api/src/controllers/academicGradeController.js)

| Contrato | Comportamiento |
|---|---|
| `GET /api/profile/student/academic-enrollments` | T05 agrega el promedio verificado de cada matrícula, o `null`, cuando T06 está habilitada. |
| `GET /api/profile/student/academic-enrollments/:id/grade-consents` | Lista las postulaciones y su estado para la matrícula. `all` lista las autorizaciones vigentes del titular. |
| `PUT /api/profile/student/academic-enrollments/:id/grade-consents/:applicationId` | `{granted: true}` concede y `{granted: false}` revoca. |
| `POST /api/company/jobs/:jobId/academic-grades/query` | Solo la empresa dueña. Acepta `applicationIds` opcional y filtro `{scaleCode, academicPeriod, minimum}` en el cuerpo JSON. Autoriza cada fila antes de comparar el valor, contar o paginar. `total` cuenta matrículas autorizadas coincidentes. |
| `GET /api/admin/institutional-records?includeAcademic=true` | Reutiliza el padrón administrativo para mostrar estado verificado, escala, período y fila de origen. |

Las consultas académicas usan `private, no-store`. Los listados generales, perfiles públicos y exportaciones actuales conservan sus campos. La comparación explícita consulta únicamente las postulaciones seleccionadas en Next.js. Un filtro numérico exige la misma escala y el mismo período. Las escalas distintas se muestran individualmente, sin conversiones ni un orden conjunto por valor.

## Bloque B · Flutter, Next.js y administración

En **Formación académica**, ambos clientes muestran el promedio o su ausencia. Al seleccionar una carrera se pueden autorizar o revocar postulaciones. **Autorizaciones vigentes** permite retirar un permiso histórico. El expediente de empresa ofrece una consulta bajo demanda con actualización explícita. Next.js también la ofrece en la comparación de candidatos. El panel administrativo amplía la fila existente del padrón para mostrar el origen.

- **Backend** [Perfil académico](../backend_api/src/controllers/academicEnrollmentsController.js) · [Rutas de perfil](../backend_api/src/routes/profileRoutes.js) · [Rutas empresariales](../backend_api/src/routes/companyRoutes.js) · [Candidaturas empresariales](../backend_api/src/controllers/companyController.js) · [Configuración de ejemplo](../backend_api/.env.example)
- **Flutter** [Modelo académico](../app_movil/lib/features/student/providers/academic_enrollments_provider.dart) · [Perfil](../app_movil/lib/features/student/presentation/pages/student_profile_tab.dart) · [Consentimiento](../app_movil/lib/features/student/presentation/widgets/academic_grade_consents.dart) · [Consulta empresarial](../app_movil/lib/features/company/presentation/widgets/authorized_grades.dart) · [Modelo de candidato](../app_movil/lib/features/company/data/company_applicant_model.dart) · [Expediente móvil](../app_movil/lib/features/company/presentation/pages/company_applicant_detail_screen.dart) · [Expediente web](../app_movil/lib/features/company/presentation/widgets/company_applicant_workspace.dart)
- **Next.js** [Formación](../app_web/src/features/participant/academic-enrollments.tsx) · [Consentimiento](../app_web/src/features/participant/academic-grade-consents.tsx) · [Consulta empresarial](../app_web/src/features/company/authorized-grades.tsx) · [Candidaturas](../app_web/src/features/company/applicants-api.ts) · [Expediente](../app_web/src/features/company/applicants-views.tsx) · [Comparación](../app_web/src/features/company/candidate-comparison.tsx)
- **web_admin** [Cliente del padrón](../web_admin/lib/apiClient.ts) · [Vista de usuarios](../web_admin/app/dashboard/usuarios/page.tsx)
- **Pruebas** [PostgreSQL y HTTP](../backend_api/tests/academic_grades.test.js) · [Flutter](../app_movil/test/academic_enrollments_test.dart) · [Next.js](../app_web/tests/unit/academic-grades.test.tsx)

La activación del piloto queda condicionada a los códigos, rangos y períodos oficiales, y a comprobar los permisos del rol de ejecución sobre las tablas nuevas. La capacidad y la configuración de escalas quedan apagadas por defecto.

## Verificación local

| Componente | Resultado final |
|---|---|
| Backend | 40 aprobadas, 0 fallidas y 2 omitidas. Incluye integración HTTP con PostgreSQL para T06 y regresiones de identidad, acceso por CIF, padrón y compatibilidad con T05. Las dos omitidas son las integraciones independientes de T03 y T05 que requieren sus propias bases desechables. |
| Flutter | 21 aprobadas y análisis estático de los ocho archivos sin hallazgos. Incluye formación, revocación, consulta empresarial, navegación y regresiones de vistas empresariales. |
| Next.js | 39 aprobadas en cinco archivos. Typecheck y lint focalizado correctos. |
| Panel administrativo | 5 aprobadas. Typecheck correcto. |
| PostgreSQL 18 desechable | Línea base con T03 más T06: 28 migraciones registradas. La segunda ejecución de Prisma no encontró pendientes. La prueba comprobó la clave foránea histórica validada, el registro de auditoría previo, la restricción de integridad del promedio y la preservación de versiones del padrón. |

Las escrituras de prueba se hicieron con datos sintéticos en PostgreSQL desechable. La base habitual quedó intacta. Queda pendiente la validación visual en navegador y dispositivo con la capacidad habilitada. **Veredicto: APROBADO CON OBSERVACIONES.**
