# DEF-03 y DEF-01 · Resultado de la ejecución autorizada

## Base habitual

La autorización cubrió la sesión DBA puntual como `postgres`, las migraciones DEF-03 y DEF-01 en ese orden, y la validación puntual de la clave foránea de DEF-01 si el ensayo aislado era satisfactorio.

PostgreSQL exigió autenticación para la conexión de `postgres`. El cliente local no tenía una sesión DBA autenticada disponible. Las dos migraciones y la validación quedaron pendientes en la base habitual. Los cuatro perfiles de aplicación existentes autenticaron con sus roles propios en modo de solo lectura.

| Verificación previa | Resultado |
|---|---|
| Destino | PostgreSQL 18.3 en `127.0.0.1:5432/bolsa_trabajo` |
| Historial | 24 migraciones aplicadas. Las únicas pendientes son `20261119000000_def03_nullable_job_requirements` y `20261119010000_def01_activity_log_institutional_record`. Los checksums de los dos archivos coinciden con los autorizados. |
| Protección del respaldo | SHA-256 `0f43a13c09969f90627f7a46b14565d58214775bf7c12854f6d084b72201a3d2`. ACL protegida y clave DPAPI del usuario de Windows. |
| Integridad de origen | El esquema, los objetos, los permisos y las huellas de todas las tablas coinciden con el respaldo aprobado. Coinciden también los valores almacenados de las referencias a R2 incluidos en esas huellas. |
| Ventana | Cero conexiones de cliente adicionales durante la consulta de preflight. Se debe repetir el control inmediatamente antes de ejecutar. |
| Referencias institucionales | Cero huérfanas. |
| API | `/api/health` y `/api/ready` devolvieron HTTP 200 con Prisma y `uam_connect_runtime` bajo transacciones de solo lectura. |

[Autorización y SQL exacto](./COMPUERTA_MIGRACIONES_DEF01_DEF03.md) · [Comparación de huellas y ventana](../app_web/output/def0305/def-final-authorized-preflight.log) · [Perfiles y API](../app_web/output/def0305/def-final-authorized-readiness.log)

## Pruebas y estado consolidado

El respaldo se abrió nuevamente desde disco con DPAPI y se restauró en PostgreSQL Windows 18.3 aislado, puerto 46264. Coincidieron las huellas de 528 filas en 27 tablas y la estructura anterior a las migraciones.

En ese clúster, Prisma aplicó DEF-03 y DEF-01 en el orden autorizado y reconoció 26 migraciones. Pasó la sentencia exacta `ALTER TABLE public."ActivityLog" VALIDATE CONSTRAINT "ActivityLog_institutionalRecordId_fkey";`. Se observó `ShareUpdateExclusiveLock` en `ActivityLog` y `RowShareLock` en `InstitutionalRecord`, con límite de espera de cinco segundos. Quedaron cero huérfanos, la FK validada, `Job.requirements` nullable y `JobVersion.requirements` obligatorio. Las huellas de datos de aplicación, los índices, los propietarios y los permisos se conservaron. [Restauración y ensayo aislado](../app_web/output/def0305/def-final-migration-rehearsal.json)

Pasaron nueve pruebas focalizadas de padrón institucional, OTP y validación de vacantes. [Salida de pruebas](../app_web/output/def0305/def-final-focused-tests.log)

| Defecto | Estado en desarrollo local |
|---|---|
| DEF-01 | Implementado. Migración y validación de clave foránea pendientes en la base habitual. |
| DEF-02 | Corregido y verificado. Evidencia previa conservada. |
| DEF-03 | Implementado. Migración pendiente en la base habitual. |
| DEF-04 | Corregido y verificado. Evidencia previa conservada. |
| DEF-05 | Corregido y verificado. Evidencia previa conservada. |
| DEF-06 | Corregido y verificado. Evidencia previa conservada. |

La ejecución necesita una sesión DBA temporal de `postgres` habilitada por el mecanismo local de autenticación. Los roles de aplicación carecen de la propiedad de las tablas afectadas. Todas las conexiones de esta etapa a la base habitual fueron de solo lectura. Las escrituras del ensayo ocurrieron en el clúster desechable.

## Cierre posterior a la aplicación autorizada

La ejecución manual aplicó DEF-03 y DEF-01 en ese orden en `127.0.0.1:5432/bolsa_trabajo`. Prisma terminó con código 0 y la clave foránea de `ActivityLog` quedó validada. El `EPERM` del informe apareció al eliminar la copia temporal de Prisma después de la comprobación de integridad. El verificador reprodujo el error de `rm` en modo de solo lectura. Ejecutar Prisma desde el directorio padre permitió que la limpieza posterior terminara. Un fallo de limpieza futuro quedará registrado como aviso. [Aplicación manual](../app_web/output/def0305/def-authorized-5fdf3f5b-9d18-4443-a3db-60c8a8bb465a.json) · [Reproducción de `EPERM`](../app_web/output/def0305/def-authorized-0db9c4ad-3631-471a-962c-093e0aadabf2.json)

La comprobación final de solo lectura terminó con `PASS`. Prisma reconoció 26 de 26 migraciones, con checksums verificados y cero referencias huérfanas. `Job.requirements` admite `NULL` y `JobVersion.requirements` sigue siendo obligatorio. Las huellas de filas y referencias R2, índices, permisos y demás objetos comprobados coinciden con el respaldo salvo los cambios de esquema autorizados. Los cuatro roles se autenticaron por separado y `/api/health` y `/api/ready` respondieron HTTP 200 con el rol de ejecución de solo lectura. Pasaron las nueve pruebas focalizadas y la prueba aislada de manejo de `EPERM`. [Verificación final](../app_web/output/def0305/def-authorized-67d9dfa5-db02-4f1c-a8f8-81e94b85e618.json)

DEF-01 y DEF-03 quedan cerrados en la base habitual local. Se conserva la evidencia de cierre de DEF-02, DEF-04, DEF-05 y DEF-06. La conservación de las referencias R2 se comprobó en PostgreSQL. La auditoría manual con NVDA sigue pospuesta. [Evidencia de DEF-02 y DEF-06](./CIERRE_DEF03_REMEDIACION_DEF01_DEF02_DEF06.md) · [Evidencia de DEF-04 y DEF-05](./PLAN_REMEDIACION_DEF03_DEF05.md)

**DEFECTOS HISTÓRICOS DEF-01 A DEF-06 CERRADOS PARA DESARROLLO LOCAL.**
