# T03 · Padrón institucional multicarrera

## Bloque A · Modelo aditivo

`AcademicProgram` identifica cada programa por su código institucional. `AcademicEnrollment` asocia el código a un único `InstitutionalRecord` y prohíbe repetir ese par. `AcademicEnrollmentObservation` registra el nombre y el estado informados, la fila de Excel y la versión del padrón. Guardar el nombre en la observación permite reconstruir cómo se denominaba el programa en cualquier versión. Las claves foráneas protegen las matrículas y observaciones frente a eliminaciones que dejarían referencias huérfanas.

La migración agrega tres tablas, un enum y sus restricciones. Las columnas y filas existentes, incluido `ActivityLog.institutionalRecordId`, permanecen disponibles. Los datos anteriores sin código quedan pendientes de conciliación. La migración no infiere códigos, matrículas ni estados a partir de nombres históricos. [Esquema Prisma](../backend_api/prisma/schema.prisma) · [Migración aditiva](../backend_api/prisma/migrations/20261120000000_t03_academic_enrollments/migration.sql)

## Bloque B · Importación y compatibilidad

El Excel conserva la hoja **Padron**, con una fila de proyección heredada por CIF. La universidad proporciona esa proyección explícitamente en cada versión. Los consumidores antiguos siguen recibiendo el mismo `major` y estado singular definido en esa hoja. El orden de las matrículas y los cambios en sus estados no eligen una carrera principal.

La hoja opcional **Matriculas** usa los encabezados `cif`, `programCode`, `programName` y `academicStatus`. Admite varias filas para el mismo CIF con códigos distintos. El CIF se escribe como texto de ocho dígitos, y el código conserva el texto y las mayúsculas proporcionados por la fuente. Se aceptan los estados provisionales de T01 `ACTIVE`, `ALUMNI`, `GRADUATED` e `INACTIVE`. La UAM debe confirmar el catálogo de códigos, los nombres y el vocabulario oficial antes de preparar una carga institucional.

- Se rechaza todo el lote si una matrícula carece de proyección en **Padron**, si se repite un par CIF–código, si un mismo código tiene nombres contradictorios dentro de la versión o si hay un estado ajeno al contrato.
- Si un CIF codificado tiene un correo institucional histórico que contradice el del lote, la activación devuelve las filas que requieren conciliación y conserva la versión vigente. Un CIF de **Padron** sin matrículas codificadas conserva la proyección heredada y se contabiliza como pendiente.
- Un CIF codificado reutiliza su registro institucional. Si aún carece de registro, se crea la referencia mínima con CIF, correo y datos heredados requeridos. Los registros institucionales existentes, las cuentas y los perfiles conservan sus valores y vínculos.
- La activación registra versión, hash y recuentos. Reimportar el mismo archivo reutiliza la versión y las matrículas por sus claves únicas, y registra la operación de activación. Una versión posterior agrega observaciones. La ausencia de una matrícula en esa versión mantiene su observación histórica y evita inferir una baja.
- `GET /api/admin/institutional-records?includeAcademic=true` devuelve `enrollments` y `reconciliationRequired` en las filas de la página. La respuesta predeterminada conserva los campos y los recuentos por persona. La carga añade `enrollmentCount` y `pendingReconciliation` al resultado administrativo. [Importador](../backend_api/src/services/institutionalRosterService.js) · [Activación y consulta](../backend_api/src/services/institutionalRosterSource.js)

El ensayo aplica la línea base de 26 migraciones, carga un perfil y una referencia de auditoría sintéticos y aplica T03 con un rol propietario de la base desechable sin privilegios de superusuario. El uso posterior de una cuenta de ejecución separada requiere verificar sus permisos sobre las tablas añadidas antes de habilitar importaciones codificadas. Las identidades sin códigos requieren datos de referencia aprobados para su conciliación. [Pruebas de T03](../backend_api/tests/t03_academic_roster.test.js)

**Resultado del ensayo.** Prisma reconoció 27 de 27 migraciones. Repetir el despliegue en la base desechable dejó cero pendientes. La comparación antes y después de T03 conservó las mismas diferencias históricas entre Prisma y las claves foráneas SQL. El ensayo HTTP preservó la FK validada de ActivityLog, el perfil anterior, las respuestas heredadas y la versión vigente ante un lote rechazado. Pasaron 42 pruebas y fallaron 0. La base habitual quedó fuera del ensayo.
