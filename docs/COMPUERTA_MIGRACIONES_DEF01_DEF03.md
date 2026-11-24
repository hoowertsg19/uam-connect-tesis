# Compuerta de autorización · DEF-01 y DEF-03

## Destino y estado de Prisma

El destino confirmado por conexiones de solo lectura es PostgreSQL **18.3**, host `127.0.0.1`, puerto `5432` y base `bolsa_trabajo`. Prisma CLI **7.10.1** reconoce 26 migraciones en el repositorio. La base tiene **24 aplicadas**, todas con checksum coincidente, y dos pendientes. El historial carece de ejecuciones interrumpidas. Los cuatro roles de UAM Connect autenticaron en modo de solo lectura y ninguno tiene atributo de superusuario. Con `uam_connect_runtime`, la API ejecutó Prisma y devolvió HTTP 200 en `/api/health` y `/api/ready`. Se preservaron los cambios locales existentes.

[Catálogo e historial](../app_web/output/def0305/def-final-preflight.log) · [Prisma Migrate Status](../app_web/output/def0305/def-final-prisma-status.log) · [API de solo lectura](../app_web/output/def0305/def-final-readiness.log)

## Respaldo y restauración

| Comprobación | Resultado |
|---|---|
| Respaldo persistente | `C:\Users\hower\AppData\Local\UAMConnect\Backups\portable-local-def-final-OjeSLN\database.pgcustom.scrypt-gcm` |
| Fecha UTC | 2026-11-20 01:24:11.260 |
| SHA-256 del archivo cifrado | `0f43a13c09969f90627f7a46b14565d58214775bf7c12854f6d084b72201a3d2` |
| Formato y protección | PostgreSQL Custom, cifrado del procedimiento portátil scrypt/AES-GCM, clave envuelta con DPAPI CurrentUser y ACL protegida. Se creó un directorio exclusivo mediante nombre aleatorio. |
| Restauración | **PASS** en PostgreSQL Windows 18.3 desechable, loopback puerto 9223, con el mismo locale `Spanish_Spain.1252`. Un proceso separado abrió la copia de disco con DPAPI y restauró con `pg_restore --create --exit-on-error`. El clúster desechable se retiró al terminar. |
| Comparación | Coincidieron los propietarios y ACL de los objetos comparados, 302 columnas, 89 restricciones distintas de las restricciones `NOT NULL` representadas en las columnas, 70 índices, ocho enumeraciones, la extensión y las huellas SHA-256 de las **528 filas en 27 tablas**. |

La copia abarca la base PostgreSQL y sus referencias a objetos externos. La comparación verificó los valores almacenados de esas referencias mediante las huellas por tabla. Los objetos de Cloudflare R2 residen en su propio almacén. El respaldo y su clave envuelta quedaron fuera del repositorio.

[Evidencia de restauración](../app_web/output/def0305/def-final-restore-result.json) · [Procedimiento de respaldo y prueba aislada](../app_web/output/def0305/def-final-backup.cjs)

## SQL exacto y orden

**1. DEF-03 · `20261119000000_def03_nullable_job_requirements`**

```sql
ALTER TABLE "Job"
  ALTER COLUMN "requirements" DROP NOT NULL,
  ALTER COLUMN "requirements" DROP DEFAULT;
```

`Job.requirements` conserva actualmente `NOT NULL` y el valor predeterminado `''`. La operación cambia los metadatos de la columna. Los datos almacenados, las restricciones de capacidad, las relaciones y los índices de vacantes quedan conservados por el SQL. `JobVersion.requirements` sigue siendo obligatorio. PostgreSQL toma un bloqueo `ACCESS EXCLUSIVE` en `Job`, incluso cuando el cambio es breve. [Archivo de migración](../backend_api/prisma/migrations/20261119000000_def03_nullable_job_requirements/migration.sql)

**2. DEF-01 · `20261119010000_def01_activity_log_institutional_record`**

```sql
-- Se protege la referencia nueva sin reescribir la bitácora histórica.
ALTER TABLE "ActivityLog"
  ADD CONSTRAINT "ActivityLog_institutionalRecordId_fkey"
  FOREIGN KEY ("institutionalRecordId") REFERENCES "InstitutionalRecord"("id")
  ON DELETE SET NULL ON UPDATE CASCADE NOT VALID;
```

La restricción aplica a las referencias nuevas o modificadas y conserva las filas históricas. La consulta previa encontró cero referencias institucionales existentes y cero huérfanas. Se reutiliza la clave primaria de `InstitutionalRecord.id`. La migración no crea un índice en la tabla de bitácora. `NOT VALID` evita escanear la tabla histórica durante el alta de la clave. PostgreSQL toma `SHARE ROW EXCLUSIVE` en ambas tablas. [Archivo de migración](../backend_api/prisma/migrations/20261119010000_def01_activity_log_institutional_record/migration.sql) · [Bloqueos de ALTER TABLE en PostgreSQL 18](https://www.postgresql.org/docs/18/sql-altertable.html)

## Permisos y ejecución propuesta

`postgres` es el propietario actual de `public."Job"`, `public."ActivityLog"`, `public."InstitutionalRecord"` y `public."_prisma_migrations"`. `uam_connect_migrator` puede leer y registrar el historial de Prisma, pero carece de propiedad sobre las tablas afectadas y de `REFERENCES` sobre el registro institucional. La propuesta es **una sesión DBA puntual, autenticada como el propietario existente `postgres`, con el destino fijado a esta base**. La sesión se usa únicamente para las dos migraciones autorizadas. El procedimiento no requiere transferencias de propiedad ni concesiones. La conexión ordinaria sigue usando los cuatro roles actuales.

Tras la autorización, verificar de nuevo host, puerto, base, propietario, checksum del respaldo y lista exacta de migraciones. Usar `prisma migrate deploy` 7.10.1 con una configuración temporal específica para el propietario, tomando la autenticación de esa sesión y fijando `search_path` en `public`. El lote incluirá exclusivamente las migraciones autorizadas y el historial ya aplicado. Ejecutar durante una ventana sin escrituras, con límite de espera del bloqueo. Registrar por separado el resultado de cada migración.

## Comprobaciones y recuperación

- Aceptación estructural. Prisma debe reconocer las dos entradas aplicadas. Verificar `Job.requirements` nullable y sin valor predeterminado, `JobVersion.requirements` obligatorio y la nueva FK con `ON DELETE SET NULL`, `ON UPDATE CASCADE` y `convalidated=false` según el SQL aprobado.
- Integridad. Comparar tablas, huellas por tabla, índices, restricciones, propietarios y ACL. El historial de Prisma debe sumar dos filas. Las únicas diferencias funcionales esperadas son la nulabilidad y el valor predeterminado de `Job.requirements` y la nueva FK. Confirmar cero referencias huérfanas y volver a ejecutar `/api/health` y `/api/ready` en modo de solo lectura.
- Fallo. Detener el lote y consultar el catálogo y el historial antes de repetir. Si Prisma registra una ejecución fallida, mantener la evidencia y determinar qué DDL quedó confirmado. Para recuperar los datos, usar el respaldo verificado en una instancia aparte. Una restauración o reversión sobre la base habitual necesita autorización propia. Restituir `NOT NULL` también requiere revisar cualquier fila nula creada después del cambio.

## Estado de los seis defectos en la compuerta

| Defecto | Implementación | Migración | Pruebas | Estado final de esta etapa |
|---|---|---|---|---|
| DEF-01 | Relación institucional y bitácora implementadas | Pendiente en la base habitual | Integridad referencial, idempotencia y rollback ya aprobados en desechable | Implementado, pendiente de migración |
| DEF-02 | Sustitución por PDF y CV existente | Sin migración | Resultado previo conservado | Corregido y verificado |
| DEF-03 | Validación, nulos y RN-10 implementados | Pendiente en la base habitual | Persistencia, HTTP 400 y wizard ya aprobados en desechable | Implementado, pendiente de migración |
| DEF-04 | Filtros de catálogo y postulaciones | Sin migración | Resultado previo conservado | Corregido y verificado |
| DEF-05 | Filtros de reportes y exportaciones | Sin migración | Resultado previo conservado | Corregido y verificado |
| DEF-06 | Accesibilidad administrativa | Sin migración | Resultado previo de axe conservado | Corregido y verificado |

La intervención en `bolsa_trabajo` de esta etapa fue de solo lectura. La única restauración se efectuó en el clúster desechable. Los cambios de archivos se limitan a este informe y las evidencias locales bajo `app_web/output/def0305`. Los resultados funcionales previos están en el [informe de remediación](./CIERRE_DEF03_REMEDIACION_DEF01_DEF02_DEF06.md).
