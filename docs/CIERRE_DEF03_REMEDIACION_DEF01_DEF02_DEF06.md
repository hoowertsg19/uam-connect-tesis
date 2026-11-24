# Cierre local de DEF-03 y remediación de DEF-01, DEF-02 y DEF-06

## DEF-03 en PostgreSQL habitual

La inspección de solo lectura confirmó `bolsa_trabajo` en `127.0.0.1:5432`. El historial inicial contiene 24 migraciones aplicadas con el mismo checksum que el repositorio y ninguna ejecución inconclusa. `public."Job"."requirements"` aún tiene `NOT NULL` y valor predeterminado vacío. `JobVersion.requirements` sigue siendo obligatorio. Las restricciones de cupos y las relaciones consultadas están validadas.

El rol previsto es `uam_connect_migrator`. Los cuatro roles de UAM Connect son independientes y ninguno es superusuario. `Job` y `_prisma_migrations` pertenecen a `postgres` y el rol migrador no es miembro del propietario. El respaldo en modo de comprobación, con `uam_connect_backup`, verificó en memoria un archivo Custom con 27 tablas. El modo de comprobación no guarda el archivo. No se localizó un respaldo portátil recuperable en la salida habitual del procedimiento.

La comparación con Prisma usando solo lectura y el rol de ejecución confirmó el cambio de nulabilidad esperado. También propone retirar claves foráneas compuestas y otras restricciones registradas mediante SQL manual en las migraciones históricas. El resultado de esa comparación es diagnóstico. El procedimiento de aplicación usa la migración versionada, cuyas únicas instrucciones son:

```sql
ALTER TABLE "Job"
  ALTER COLUMN "requirements" DROP NOT NULL,
  ALTER COLUMN "requirements" DROP DEFAULT;
```

**Estado operativo.** Falta autorización explícita, un respaldo persistente recuperable y una ejecución controlada por un rol autorizado a alterar la tabla y registrar la migración. Si la autorización cubre exclusivamente DEF-03, el lote de Prisma debe contener las 24 migraciones ya registradas y DEF-03, porque la nueva migración de DEF-01 es independiente. Tras la aplicación se debe reconfirmar el historial y las restricciones. La prueba de escritura habitual requiere una ventana y un registro autorizado. La persistencia, la edición y RN-10 quedaron comprobados contra un PostgreSQL desechable. [Migración DEF-03](../backend_api/prisma/migrations/20261119000000_def03_nullable_job_requirements/migration.sql)

## Remediación implementada

| Defecto | Estado anterior | Corrección | Evidencia |
|---|---|---|---|
| DEF-01 | El cotejo OTP y la resolución administrativa guardaban datos de la fuente en JSON sin una referencia comprobada en `ActivityLog`. | Se cruza el CIF exacto, el correo verificado, el rol y el estado activo con el Excel y con la fila histórica. Si falta o difiere la fila, se conserva el resultado de enlace en la bitácora. La bitácora conserva la versión y el hash de la fuente. La nueva clave foránea protege las escrituras nuevas y mantiene las referencias históricas existentes. | PostgreSQL verificó referencias de estudiantes y egresados, rechazo de enlaces inexistentes, duplicado de CIF, OTP otorgado una sola vez, repetición administrativa, rollback de auditoría y reintento. |
| DEF-02 | La sustitución aceptaba PDF multipart. El mismo endpoint rechazaba un CV ya guardado. | El endpoint acepta `{cvDocumentId}` o `multipart` con `cv`. Ambos requieren una postulación propia y `PENDING`. Se valida propietario y tipo PDF. Reutilizar la referencia evita crear otro objeto. Un reintento inmediato con el mismo documento o con el mismo PDF y nombre conserva un solo evento. Next y Flutter Web ofrecen el CV del perfil. | HTTP con reintentos concurrentes, documento ajeno o incorrecto, sesión revocada, estado final y descarga privada. M05.4 verifica ambos modos y la pérdida de respuesta después de una sustitución multipart. |
| DEF-03 | Implementado y probado en base aislada. En la base habitual permanece `NOT NULL`. | Preparación de la migración, verificación de historial, destino, permisos y respaldo. | Consulta de solo lectura en la instancia habitual y regresión con escritura en PostgreSQL desechable. |
| DEF-06 | Contraste insuficiente en las siete rutas de CP-19. Dos selectores sin nombre accesible y un enlace de cuenta con nombre distinto de su texto visible. | Se oscurecieron los colores de texto y acción, se nombraron los filtros y el enlace de cuenta pasó a usar su contenido como nombre accesible. | Auditoría en Chrome a 390 y 1440 px. Las pruebas manuales con NVDA siguen pospuestas por decisión del usuario. |

La migración de DEF-01 usa `NOT VALID` para proteger las referencias nuevas preservando posibles filas históricas. La prueba intenta insertar una referencia inexistente y obtiene una infracción real de clave foránea. La habilitación de esta garantía en la base habitual necesita autorización propia. [Migración DEF-01](../backend_api/prisma/migrations/20261119010000_def01_activity_log_institutional_record/migration.sql) · [Pruebas HTTP de DEF-01 y DEF-02](../backend_api/tests/remediation_def01_def02_postgres.test.js)

## Resultados de verificación

- Backend. 11 unitarias focalizadas y cuatro suites HTTP o de integración aprobadas. La suite conjunta adicional de DEF-03 a DEF-05 y CP-19 también pasó.
- Next participante. 20 unitarias y las regresiones M05.4 y M06 pasaron. Typecheck, lint y build correctos.
- M07. Chromium 157, Firefox 159 y WebKit 27.2 aprobaron la regresión de navegación, con 11 redirecciones HTTP 307 verificadas. [Resultado M07](../app_web/output/playwright/m07/navegadores.json)
- Flutter. 17 pruebas focalizadas de contratos, sesión, historial y documentos privados aprobadas. Compilación web JavaScript aprobada. La comprobación opcional de Wasm informó incompatibilidades en `flutter_secure_storage_web`.
- Panel administrativo. 59 unitarias, lint y build correctos. El build incluyó comprobación TypeScript. El navegador verificó credenciales incorrectas, inicio de sesión administrativo válido, filtro académico por teclado y descargas bajo el filtro empresarial.
- CP-19. Las 14 combinaciones de ruta y anchura terminaron sin violaciones de axe, con foco alcanzable por Tab y sin desborde horizontal. La primera repetición detectó dos problemas residuales en el enlace de cuenta y el aviso de error. Ambos se corrigieron y se volvió a ejecutar la auditoría completa. [Evidencia inicial](../app_web/output/def0305/cp19-before.log) · [Evidencia final](../app_web/output/def0305/cp19-final.log)

## Next.js

`web_admin` pasó de Next.js 16.4.4 a 16.4.6. La versión 16.4.5 corrigió siete avisos de severidad moderada que afectan caché, optimización de imágenes y manejo de respuestas o cabeceras en ciertos modos de ejecución. 16.4.6 conserva esas correcciones. La actualización fue de parche en la misma rama y la compilación pasó. La exportación administrativa usa Express y pasó en navegador y con lectura de XLSX/PDF. [Correcciones 16.4.5](https://github.com/vercel/next.js/releases/tag/v16.4.5) · [Versión 16.4.6](https://github.com/vercel/next.js/releases/tag/v16.4.6)

## Reproducción y archivos

- Backend y Prisma. `auditService.js`, `institutionalRosterSource.js`, `securityChallengeService.js`, `adminController.js`, `participantController.js`, `schema.prisma` y la migración de DEF-01. Ejecutar `npm run test:integration:local -- remediation_def01_def02_postgres.test.js registration_review_postgres.test.js catalog_postgres.test.js authorization_http_postgres.test.js` desde `backend_api`, con un PostgreSQL de loopback desechable.
- Next participante. `applications-api.ts`, `replace-application-cv.tsx` y `run-m05-4-e2e.mjs`. Ejecutar la regresión M05.4 con el clúster desechable y un validador PDF real. [Resultado M05.4](../app_web/output/playwright/m05-4/resultado.json)
- Flutter. `student_applications_provider.dart`, `student_application_detail_screen.dart`, `v2_participant_applications.dart` y `student_session_race_test.dart`. La prueba de cambio de cuenta comprueba el JSON de referencia y el multipart original.
- Panel administrativo. `app/globals.css`, `app/page.tsx`, `app/dashboard/layout.tsx`, `app/dashboard/usuarios/page.tsx`, `package.json` y `package-lock.json`. Para la auditoría, compilar con `NEXT_PUBLIC_API_URL=http://127.0.0.1:5059/api`, arrancar el panel en loopback e indicar su origen mediante `UAM_DEF_ADMIN_WEB_URL`. Ejecutar `remediation_def03_def05_postgres.test.js` con `UAM_DEF_A11Y=final`. Escanea login, dashboard, usuarios, empresas, vacantes, reportes y actividad. El resultado automatizado está limitado a las rutas y estados probados.
