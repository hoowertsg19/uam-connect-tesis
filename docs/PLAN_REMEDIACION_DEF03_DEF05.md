# Remediación de DEF-03, DEF-04 y DEF-05

## Resumen ejecutivo

La auditoría reprodujo los tres defectos en el backend del árbol de trabajo. DEF-03 estaba parcialmente corregido porque el envío directo rechazaba capacidades inválidas. Los borradores aún las ajustaban antes de guardarlas. DEF-04 y DEF-05 se reprodujeron al inspeccionar las consultas que los controladores entregaban a Prisma.

La remediación aplica la validación en el servicio de vacantes, los filtros en las consultas del backend y el mismo alcance de empresa a los reportes JSON, XLSX y PDF. Las escrituras y migraciones de verificación se ejecutan en PostgreSQL desechable con datos sintéticos.

## Bloque A · DEF-03 · Vacantes

- El servicio compartido valida los cupos y el límite en borradores y envíos. Acepta enteros entre 1 y 100 cupos y entre 1 y 500 postulaciones, con límite al menos igual a los cupos. Conserva los valores predeterminados para campos omitidos en una creación. En una edición conserva el valor previo de los campos omitidos.
- El borrador conserva requisitos ausentes como `NULL`. La migración cambia solo la columna `Job.requirements`. El envío todavía exige título, descripción y requisitos con contenido, además de los demás campos de RN-10. El snapshot de revisión y `JobVersion.requirements` conservan la exigencia de requisitos.
- Una ubicación remota vacía se conserva como `NULL`. Los borradores históricos con requisitos vacíos se pueden cargar y corregir. Los literales históricos como «Remoto» se conservan porque la base no distingue cuáles los introdujo la empresa.
- El wizard valida capacidad al guardar y al avanzar. Ante un valor inválido conserva los datos y lleva el foco al primer campo de capacidad con error.

Fuentes y archivos principales [servicio](../backend_api/src/services/vacancyService.js) · [esquema](../backend_api/prisma/schema.prisma) · [migración](../backend_api/prisma/migrations/20261119000000_def03_nullable_job_requirements/migration.sql) · [wizard y serialización](../app_web/src/features/company/vacancies).

## Bloque B · DEF-04 · Catálogo e historial

- `GET /api/participants/jobs/catalog?companyProfileId=…` aplica igualdad exacta en las vacantes y en el recuento de postulaciones. La búsqueda, la visibilidad y la paginación operan sobre el conjunto seleccionado. Next conserva el ID en la consulta del catálogo.
- `GET /api/company/jobs/:jobId/applications?status=…` y `GET /api/participants/applications?status=…` aplican un estado de postulación válido en Prisma, conservan autorización y mantienen los formatos de respuesta. Ordenan por fecha de postulación descendente, con desempate por ID.
- El CIF es el identificador institucional de ocho dígitos del estudiante o egresado. Los dos listados de postulaciones devuelven 400 ante ese parámetro. La búsqueda del directorio administrativo conserva su contrato y sus ceros iniciales.

Fuentes y archivos principales [catálogo](../backend_api/src/services/jobCatalogService.js) · [empresa](../backend_api/src/controllers/companyController.js) · [participante](../backend_api/src/controllers/participantController.js) · [validación de filtros](../backend_api/src/utils/queryFilters.js) · [cliente Next](../app_web/src/features/participant/job-catalog-api.ts).

## Bloque C · DEF-05 · Reportes

- `GET /api/admin/reports`, `/api/admin/reports/export` y `/api/admin/reports/jobs` aceptan `companyProfileId`. También aceptan el alias histórico `companyId`. Si ambos parámetros identifican empresas distintas, devuelven 400.
- El alcance de empresa llega a las consultas de oportunidades, perfiles empresariales y postulaciones con eventos. Las lecturas de cada solicitud usan una instantánea común de PostgreSQL. Los períodos conservan sus criterios por grupo y la zona horaria de Managua.
- El panel ofrece un selector paginado reutilizando el listado administrativo. La descarga usa el mismo filtro aplicado en pantalla. El identificador de empresa figura en ambos archivos.

Fuentes y archivos principales [constructor P8](../backend_api/src/controllers/adminController.js) · [exportación](../backend_api/src/services/operationalReportExport.js) · [cliente](../web_admin/lib/apiClient.ts) · [pantalla](../web_admin/app/dashboard/reportes/page.tsx).

## Matriz de pruebas y aceptación

| Defecto | Estado de auditoría | Corrección y criterio de aceptación | Verificación | Prioridad |
|---|---|---|---|---|
| DEF-03 | Parcialmente corregido | Capacidad inválida devuelve 400 en creación, guardado o envío y no modifica el borrador. La ubicación remota y los requisitos ausentes se conservan como nulos. El envío válido registra su snapshot. | Unitarias, HTTP con lectura directa en PostgreSQL, wizard M06 | Alta |
| DEF-04 | Defecto reproducible | Empresa exacta antes de paginar, estado en ambos listados y aislamiento para empresa, estudiante y egresado. | HTTP con nombres coincidentes, páginas consecutivas, sesión revocada, documentos privados y regresión M05/M06 | Media |
| DEF-05 | Defecto reproducible | Los seis grupos, la vista y ambas exportaciones reflejan la misma empresa para una fixture fija. Los permisos de administración se conservan. | HTTP, lectura real de XLSX y PDF, selector y descargas en Chrome | Media |

La prueba [remediation_def03_def05_postgres.test.js](../backend_api/tests/remediation_def03_def05_postgres.test.js) usa fixtures sintéticas propias. Ejecutarla junto con `catalog_postgres.test.js` y `authorization_http_postgres.test.js` mediante `npm run test:integration:local --` desde `backend_api`, con `DATABASE_URL` de un clúster desechable de loopback. Para incluir el navegador, compilar `web_admin` con `NEXT_PUBLIC_API_URL=http://127.0.0.1:5059/api`, arrancarlo en loopback y proporcionar su origen en `UAM_DEF_ADMIN_WEB_URL`. La prueba redirige las solicitudes del navegador al servidor HTTP de la fixture.

### Ejecución verificada

| Comprobación | Resultado |
|---|---|
| Backend con `npm test` | 185 aprobadas, 0 fallidas y 21 omitidas por configuración de la suite base |
| PostgreSQL desechable | Tres suites aprobadas. El escenario dirigido verificó los tres defectos y el filtro y las descargas del panel en Chrome |
| Next participante y empresa | 123 unitarias aprobadas, typecheck, lint y build correctos |
| Panel administrativo | 59 unitarias aprobadas, typecheck, lint y build correctos. Next.js 16.4.4 emitió un aviso de seguridad. La compilación pasó al reintentar |
| M05.2, M05.3 y M05.4 | E2E aprobados para catálogo, comparación, perfil, CV privado, postulaciones, retiro y recuperación |
| M06.1 | 12 flujos E2E aprobados, incluido el borrador con capacidad inválida y el comparador |
| Flutter | 13 pruebas de compatibilidad del comparador, editor y vista previa aprobadas. El primer intento agotó el espacio temporal de la unidad C y se reejecutó con el directorio temporal en D |

Evidencia de navegador [M06.1](../app_web/output/playwright/m06/resultado.json) · [M05.4](../app_web/output/playwright/m05-4/resultado.json).

## Secuencia, recuperación y autorizaciones

La remediación prioriza A por el efecto de los borradores en el envío a revisión. B y C son independientes y se integran con sus clientes respectivos. B y C se pueden revertir retirando primero el uso de los filtros en los clientes. Para revertir A, suspender primero las escrituras nulas y comprobar compatibilidad con la versión anterior del lector. Restaurar `NOT NULL` sobre filas con valores nulos requiere un tratamiento explícito de esas filas.

Aplicar la migración en una base real requiere autorización independiente. Ampliar el acceso empresarial al CIF requiere una decisión de negocio y de permisos separada.
