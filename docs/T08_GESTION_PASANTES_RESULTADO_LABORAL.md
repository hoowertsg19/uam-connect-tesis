# T08 · Gestión de pasantes y resultado laboral

## Bloque A · PostgreSQL, Prisma y API

`InternshipEmploymentRevision` guarda el resultado inicial y las correcciones como revisiones sucesivas de una pasantía T07. La clave primaria vincula postulación y revisión. La última revisión es el resultado vigente y la ausencia de revisiones se representa con `null`. Las claves foráneas vinculan el compromiso, la empresa y la cuenta responsable. PostgreSQL exige un compromiso `COMPLETED`, una fecha de contratación para `HIRED` y que esa fecha y el cargo sean nulos para `NOT_HIRED`. La revisión inicial corresponde a `COMPANY` y las correcciones a `ADMIN` con motivo. [Modelo Prisma](../backend_api/prisma/schema.prisma) · [Migración](../backend_api/prisma/migrations/20261120030000_t08_internship_employment/migration.sql)

La empresa propietaria y habilitada registra directamente el resultado inicial. Para `HIRED` se exige una fecha entre el día local de finalización y hoy, según el calendario de Nicaragua. El cargo es opcional. Para `NOT_HIRED` se guarda el instante de decisión. Administración corrige un resultado existente con motivo y la última revisión que consultó. Ambas operaciones usan los candados de vacante y postulación de T07. El resultado y el evento de auditoría se guardan juntos. Repetir el mismo registro o corrección devuelve el resultado vigente sin insertar otra revisión. Un valor inicial diferente o una revisión obsoleta reciben HTTP 409. El historial guarda anterior, nuevo, responsable, fecha y motivo. La empresa ve el rol del responsable y administración puede consultar su identificador. [Reglas y autorización](../backend_api/src/services/internshipEmployment.js)

| Contrato | Comportamiento |
|---|---|
| `GET /api/company/internships?status=&page=` | Lista los compromisos propios y los casos históricos pendientes. Acepta los cuatro estados T07 o `HISTORICAL`. Para ver todos se omite `status`. |
| `GET /api/company/internships/:applicationId` | Expediente propio con nombre permitido, vacante, matrícula vinculada, tipo, fechas, resultado e historial. |
| `PUT /api/company/internships/:applicationId/employment` | Registro inicial. Acepta `{status:"HIRED", hiredOn, position?}` o `{status:"NOT_HIRED"}`. |
| `GET /api/admin/internships/:applicationId/employment` | Consulta administrativa del mismo expediente, con la cuenta responsable por revisión. |
| `PUT /api/admin/internships/:applicationId/employment` | Corrección auditada con `{expectedRevision, reason, result}`. |
| `GET /api/company/dashboard` y `GET /api/admin/internships` | Anuncian la capacidad cuando está habilitada. La cola administrativa señala pasantías activas de empresas que dejaron de estar habilitadas. |

T08 activa sus consultas solo con `INTERNSHIP_LIFECYCLE_ENABLED=true` e `INTERNSHIP_EMPLOYMENT_ENABLED=true`. El segundo flag queda apagado por defecto. La migración es aditiva y conserva las postulaciones, sus eventos, cupos, reservas y resultados históricos independientes. Las pasantías históricas ambiguas siguen pendientes de conciliación T07 y la migración no infiere resultados de contratación.

- [Controlador T08](../backend_api/src/controllers/internshipEmploymentController.js) · [Rutas empresariales](../backend_api/src/routes/companyRoutes.js) · [Rutas administrativas](../backend_api/src/routes/adminRoutes.js) · [Configuración](../backend_api/.env.example)
- [Capacidad del dashboard](../backend_api/src/controllers/companyController.js) · [Seguimiento administrativo](../backend_api/src/controllers/internshipController.js)

## Bloque B · Flutter, Next.js y administración

En ambas aplicaciones, **Inicio → Mis pasantes** abre el listado filtrable. El detalle muestra el compromiso, la matrícula, las fechas y el historial laboral. Para un compromiso finalizado sin resultado, el formulario solicita confirmación. El mensaje de éxito aparece después de la respuesta del servidor. Se reutilizan las sesiones, las rutas protegidas y el diseño empresarial existente. Las acciones de inicio, finalización y cancelación siguen en la gestión T07.

En **Vacantes → Gestionar pasantías**, administración puede consultar resultados de compromisos finalizados, abrir el historial y corregir con motivo. La gestión activa de empresas no habilitadas aparece destacada en la cola existente. El seguimiento del participante conserva el alcance de T07. Los indicadores, gráficas y exportaciones quedan para T09.

- **Flutter** [Pantalla y formulario](../app_movil/lib/features/company/presentation/pages/company_internships_screen.dart) · [Datos](../app_movil/lib/features/company/data/company_internship.dart) · [Navegación](../app_movil/lib/core/router.dart) · [Acceso desde el dashboard](../app_movil/lib/features/company/presentation/pages/company_dashboard_screen.dart) · [Contrato del dashboard](../app_movil/lib/features/company/data/company_dashboard_model.dart)
- **Next.js** [Espacio empresarial](../app_web/src/features/company/internships-page.tsx) · [Ruta](../app_web/src/app/company-internships/page.tsx) · [Acceso desde el dashboard](../app_web/src/features/company/dashboard-page.tsx) · [Contrato del dashboard](../app_web/src/types/company.ts)
- **Administración** [Cola T07](../web_admin/app/dashboard/pasantias/page.tsx) · [Resultado y correcciones](../web_admin/components/admin/internship-employment.tsx)
- **Pruebas** [Reglas laborales](../backend_api/tests/internship_employment.test.js) · [HTTP y PostgreSQL](../backend_api/tests/internship_employment_postgres.test.js) · [Flutter](../app_movil/test/internship_employment_test.dart) · [Next.js](../app_web/tests/unit/internship-employment.test.tsx)

### Verificación local

| Componente | Resultado final |
|---|---|
| Backend | 41 aprobadas. Incluye la integración HTTP de T08 con sesiones revocadas, titularidad, tipos de resultado, auditoría y restricciones PostgreSQL. En las dos carreras de registro y corrección hubo un HTTP 200 y un HTTP 409, con una sola revisión nueva en cada caso. |
| Regresión T07 | 2 aprobadas en otra instancia desechable, incluida la carrera de aceptación entre dos empresas. La actualización posterior a T08 conservó las huellas de postulaciones, compromisos y bitácora. La tabla laboral empezó vacía. |
| Flutter | 37 aprobadas y análisis focalizado sin hallazgos. |
| Next.js | 34 aprobadas. Typecheck y lint focalizado correctos. |
| Administración | 5 aprobadas. Typecheck y lint focalizado correctos. La consulta, la corrección y el seguimiento de empresas no habilitadas se probaron por HTTP. |
| PostgreSQL 18.3 desechable | 30 migraciones aplicadas, Prisma válido y segunda ejecución sin pendientes. Pruebas con rol de base sin privilegios de superusuario. |

El conjunto focalizado terminó con cero fallos y cero omisiones. La comprobación física en navegador y dispositivo quedó fuera de esta corrida automatizada. La base habitual `127.0.0.1:5432/bolsa_trabajo` quedó intacta. La activación en otros entornos queda sujeta a la cadena de migraciones y a la autorización correspondiente. **Veredicto T08 · COMPLETADO.**
