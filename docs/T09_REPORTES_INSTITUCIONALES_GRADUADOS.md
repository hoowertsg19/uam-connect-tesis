# T09 · Pasantías y contratación

Disponible en **Administración → Reportes → Pasantías y contratación**. Requiere las migraciones existentes hasta T08 y los flags `INTERNSHIP_LIFECYCLE_ENABLED=true`, `INTERNSHIP_EMPLOYMENT_ENABLED=true` e `INSTITUTIONAL_INTERNSHIP_REPORTS_ENABLED=true`. El flag del reporte está desactivado de forma predeterminada.

## Contrato administrativo

Las rutas requieren sesión vigente y rol `ADMIN`. Devuelven `Cache-Control: private, no-store`.

| Ruta GET | Respuesta |
| --- | --- |
| `/api/admin/reports/internships/availability` | `{ success, data: { enabled } }` |
| `/api/admin/reports?section=internships` | Envelope administrativo con filtros efectivos, opciones, definiciones, totales y desgloses por código de carrera, ID de empresa y mes civil |
| `/api/admin/reports/export?section=internships&format=pdf` | PDF institucional con los mismos filtros, cifras y definiciones |
| `/api/admin/reports/export?section=internships&format=xlsx` | Libro Excel con valores numéricos, filtros y definiciones |

`startDate` y `endDate` son límites inclusivos e independientes, en formato `AAAA-MM-DD` de Managua. Se pueden combinar con `companyProfileId`, `programCode`, `status`, `outcome` y `kind`. El estado admite `ACCEPTED_PENDING_START`, `ACTIVE`, `COMPLETED`, `CANCELLED` y `HISTORICAL`. El resultado admite `HIRED`, `NOT_HIRED` y `PENDING`. El tipo admite `CURRICULAR` y `NON_CURRICULAR`. Los filtros de estado y resultado se evalúan sobre sus valores vigentes. Una selección incompatible produce cero coincidencias. Un parámetro inválido devuelve `400`, una sesión ausente, revocada o vencida devuelve `401`, y un rol no autorizado devuelve `403`. La consulta y la exportación devuelven `404` con el bloque desactivado.

El JSON contiene `timezone`, `generatedAt`, `filters`, `appliedFilters`, `filterOptions`, `notes`, `metrics`, `totals` y `breakdown`. `totals.period` corresponde a eventos y `totals.current` a la situación al consultar. `byCareer` y `byCompany` incluyen ambos conjuntos; `byMonth` solo incluye eventos. Cada descarga lee su propia instantánea de PostgreSQL en una transacción de solo lectura y lectura repetible. Si se corrige un resultado entre consultas, las cifras reflejarán la revisión vigente en cada una.

## Diccionario para seguimiento de graduados

Correspondencia funcional de los campos confirmados en UAM Connect. Los nombres de esta sección describen conceptos del reporte. La correspondencia con encabezados, orden y formato de una plantilla oficial queda para cuando el área de graduados la proporcione.

| Concepto | Fuente confirmada y uso |
| --- | --- |
| Empresa | `Application.jobId → Job.companyProfileId`. Se identifica por `CompanyProfile.id` y se presenta con su nombre, incluso cuando otra empresa usa un nombre similar. |
| Carrera | `InternshipPlacement.programCode` vinculado a `AcademicEnrollment`. El nombre se toma de la observación institucional más reciente disponible. |
| Período | Fecha civil de cada evento en `America/Managua`, con agrupación mensual opcional. El período académico del padrón tiene su propio significado. |
| Pasantía aceptada e iniciada | Un compromiso se identifica con `InternshipPlacement.applicationId`. Aceptación por `reservedAt` e inicio por `startedAt`. |
| Pasantía finalizada y cancelada | `endedAt` registra el evento del estado terminal vigente. `COMPLETED` suma finalizaciones y `CANCELLED` suma cancelaciones. Si la cancelada tuvo inicio, suma también su inicio en la fecha correspondiente. |
| Activa y pendiente de inicio | Estados vigentes `ACTIVE` y `ACCEPTED_PENDING_START`. Los filtros de fecha civil se aplican al bloque de eventos. |
| Contratación y no contratación | Mayor número de revisión de `InternshipEmploymentRevision` por compromiso finalizado. `HIRED` usa `hiredOn`, una fecha civil. `NOT_HIRED` usa `decidedAt` convertido a hora de Managua. Las correcciones sustituyen el resultado visible y conservan las revisiones previas en T08. |
| Resultado pendiente | Compromiso `COMPLETED` sin revisión laboral. Se cuenta en la instantánea actual. |
| Personas y matrículas | Identidades institucionales distintas y pares distintos de identidad y código de carrera entre los compromisos del universo consultado. Los totales generales se calculan de nuevo sobre ese universo. La clave de la persona se usa internamente. |
| Históricas sin conciliar | Postulaciones de pasantía aceptadas pendientes según T07, con la versión fijada cuando exista. El desglose las muestra en «Sin conciliación académica» y el indicador histórico las cuenta por separado. |

Se informa el conteo de resultados asociados a pasantías registradas en UAM Connect. El reporte no calcula una tasa institucional ni confirma el estado laboral de toda la población graduada. Los archivos contienen exclusivamente cifras agregadas y etiquetas de filtro.

### Ejemplo sintético

Una persona ficticia realiza una pasantía curricular en el programa de prueba **SYN-T09-A** para Empresa QA Norte en enero, y más adelante otra en **SYN-T09-B** para Empresa QA Norte II en febrero. El total de compromisos es **2**, el de personas únicas **1** y el de matrículas únicas **2**. Si la primera pasantía tiene una revisión vigente `NOT_HIRED` y la segunda una `HIRED`, la distribución vigente muestra un resultado de cada tipo. Los programas y empresas del ejemplo son ficticios.

## Prueba focalizada

`backend_api/tests/institutional_internship_report_postgres.test.js` requiere PostgreSQL 18 en un puerto loopback distinto de 5432, una base desechable vacía llamada `uam_t09_<8 hex>`, su propietario de pruebas sin rol de superusuario `t09_owner`, y la cadena de 30 migraciones existentes aplicada en esa base. Definir `RUN_T09_DATABASE_TESTS=1`, `T09_TEST_DATABASE_URL` con esa conexión y `T09_TEST_ROSTER_DIR` dentro del espacio desechable. Desde `backend_api` ejecutar `node --test tests/institutional_internship_report_postgres.test.js`. El test importa un padrón sintético, consulta HTTP con los permisos reales y extrae las cifras de ambos archivos para compararlas con el JSON.
