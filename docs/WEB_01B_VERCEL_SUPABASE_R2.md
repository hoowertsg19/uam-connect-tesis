# UAM Connect · WEB-01B · Vercel, Supabase y Cloudflare R2

## Arquitectura

`app_web` y `web_admin` son proyectos Next.js independientes en Vercel. Consumen por HTTPS el mismo Express publicado como una función Node.js. El API usa Supavisor en modo transacción para PostgreSQL. Supabase Cron llama dos endpoints privados del mismo API con `pg_net`. Los bytes de los documentos viven en Cloudflare R2. Las imágenes siguen usando el adaptador R2 existente. La configuración Docker de [WEB-01](WEB_01_BACKEND_SUPABASE_PREPARACION.md) continúa disponible para desarrollo y recuperación.

La función ofrece el mismo prefijo `/api` sin arrancar un listener propio. En local sigue disponible el arranque de Express. El API conserva JWT, revocación por `authVersion`, roles, CIF textual de ocho dígitos, dominio `@uamv.edu.ni`, validación del padrón, reglas de empresas y pasantías. Se conserva el cierre del registro cuando `PRIVACY_POLICY_APPROVED=false`. El modo de tesis impide activar privacidad aprobada, campos privados, IA o push por error de configuración. El lado de Vercel mantiene CORS de orígenes HTTPS exactos y `no-store` en la API.

Los límites de IP, autenticación, y operaciones por usuario usan contadores atómicos PostgreSQL en Vercel. El identificador se guarda como HMAC y los contadores caducados se eliminan en lotes. Se reutiliza `SystemSetting` con prefijos reservados, por lo que PostgreSQL mantiene las 35 migraciones. Los contadores de OTP y la lógica de bloqueo de sesión siguen controlados por el código existente.

## Recursos verificados en lectura

| Recurso | Observación |
| --- | --- |
| GitHub | El repositorio `hoowertsg19/uam-connect` es privado y declara `main` como rama predeterminada. Su identificación no publica los cambios locales. |
| Supabase | La cuenta conectada reportó instancias PostgreSQL 17, sin un proyecto identificado para UAM Connect. Queda pendiente confirmar la referencia, región, plan y conexiones de un proyecto exclusivo de tesis. |
| Cloudflare R2 | La cuenta contiene `uam-connect-private` y `uam-connect-public`. Los dominios públicos administrados de ambos buckets estaban desactivados y el inventario reportó cero dominios personalizados. El acceso efectivo, las políticas CORS y los permisos de claves S3 requieren una comprobación autorizada. Los documentos pueden utilizar el bucket privado de UAM Connect si su propósito de tesis se confirma. |
| Vercel | La CLI identificó un único equipo visible de plan Hobby y dos proyectos ajenos a UAM Connect. No se identificaron los tres proyectos ni se verificó el plan de UAM. Revisar el equipo correcto antes de vincular raíces o activar previews. |

Estas consultas fueron de lectura. El ensayo de empaquetado usa un enlace de proyecto ficticio dentro de un contenedor local.

## Express, Prisma y conexiones

- `backend_api/vercel.json` configura el constructor Other, `npm ci`, `npm run build:vercel` y una función con duración máxima de 60 s. Seleccionar Node.js 22 y memoria estándar de 2 GB con Fluid Compute en el proyecto. Elegir región cercana a la instancia Supabase autorizada. `/api/health` distingue que Express responde. `/api/ready` comprueba PostgreSQL, la configuración de R2 y el binario qpdf en ejecución serverless. La conectividad de R2 con permisos reales se prueba además con un objeto sintético después de autorización.
- `DATABASE_URL` usa el pool compartido Supavisor en modo transacción, puerto 6543, usuario del estilo `web01_runtime.<ref>` y `sslmode=verify-full`. Tomar el host real del diálogo Connect. Usar la CA pertinente si la cadena no está en el almacén de confianza. Se reutiliza un pool `pg` por instancia, con cuatro conexiones por defecto y mínimo de dos, adquisición acotada, conexiones ociosas de 5 s y vida de 90 s. El paquete oficial de Vercel libera conexiones ociosas al suspender la instancia. La función no abre y cierra un Prisma Client por petición.
- Reservar `MIGRATION_DATABASE_URL` para Prisma CLI en una sesión separada. Usar el puerto 5432 directo o en modo sesión para migraciones y respaldo. El rol migrador posee las tablas. El rol runtime tiene DML de aplicación sin DDL ni acceso al historial Prisma. El endpoint Cron comparte el pool runtime del servicio Express y requiere un secreto distinto. El rol de respaldo conserva lectura. Usar Data API desactivada en Supabase y aplicar el esquema de permisos de [WEB-01](WEB_01_BACKEND_SUPABASE_PREPARACION.md), incluidos los permisos de `SystemSetting` para el runtime. Express sigue siendo la autoridad de identidad y permisos.
- Las escrituras de postulaciones, historial, cupos y pasantías conservan sus transacciones e idempotencia. Los diarios de archivo existen antes de guardar el objeto. El servidor libera conexiones en suspensión y mantiene capacidad para la conexión del diario de carga mientras la transacción de negocio está activa. Supervisar el total real de conexiones al aumentar concurrencia o instancias. [Pool en Vercel](https://vercel.com/docs/functions/functions-api-reference/vercel-functions-package), [Supavisor y conexiones](https://supabase.com/docs/guides/database/connecting-to-postgres), [pool Prisma](https://www.prisma.io/docs/orm/v7/prisma-client/setup-and-configuration/databases-connections/connection-pool).

## Lotes de Cron

| Lote | Operación |
| --- | --- |
| `POST /api/internal/jobs/outbox` | Reclama hasta cinco correos mediante la consulta atómica existente con `SKIP LOCKED`. Conserva reintentos, leasing de cada aviso y deduplicación por clave. En tesis con `MAIL_MODE=disabled`, los correos quedan bloqueados sin entrega. Las notificaciones internas siguen disponibles. |
| `POST /api/internal/jobs/maintenance` | Revisa una página de hasta cuatro vacantes con cursor persistido, conserva el resumen semanal, reconcilia hasta dos archivos y depura hasta 200 contadores vencidos. Reutiliza servicios Node. La demostración admite hasta 20 administradores para procesar avisos periódicos dentro del lote. |
| Exclusión y registro | Se registra resultado resumido por lote en PostgreSQL y en logs. Un lease de 75 s evita dos ejecuciones del mismo tipo. Una interrupción deja el lease vencer. `busy` es un resultado válido de una invocación concurrente. El lote que falla responde 503 con estado genérico. El cliente del programador solo reintenta con las políticas existentes. |

Probar **15 s** para outbox si el `pg_cron` de la instancia exclusiva admite expresiones en segundos y **1 min** para mantenimiento. Cinco correos por ejecución implican hasta 20 por minuto al ritmo propuesto, antes de considerar fallos y concurrencia. Una cola vacía tiene hasta 15 s adicionales por calendario, más la latencia de red y procesamiento. Con un minuto, el retraso programado puede alcanzar 60 s antes de procesar, con retraso adicional si hay cola. Esto cambia la percepción de avisos y de OTP cuando se autorice correo real. Para tesis el correo sigue desactivado y se usan cuentas sintéticas preprovisionadas. Consultar la versión de `pg_cron` y `pg_net` y ensayar cadencias solo después de autorización. [Supabase Cron](https://supabase.com/docs/guides/cron), [pg_net y Vault](https://supabase.com/docs/guides/functions/schedule-functions).

Una vez autorizado, el operador guarda `uam_web01b_api` y `uam_web01b_cron` en Vault. En Vercel se configura el mismo secreto Cron sin usar variables públicas. Plantilla para el lote outbox, con el destino HTTPS ya verificado en Vault:

```sql
SELECT cron.schedule('uam-web01b-outbox', '15 seconds', $job$
  SELECT net.http_post(
    url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'uam_web01b_api')
      || '/api/internal/jobs/outbox',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'uam_web01b_cron')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 55000
  );
$job$);
```

Duplicar únicamente la definición del horario para `uam-web01b-maintenance`, con `* * * * *` y su ruta `/api/internal/jobs/maintenance`. Confirmar la respuesta del request en `pg_net` y el estado por lote antes de considerar operativa la agenda. Encender los trabajos durante la preparación o ventana de tesis autorizada. La definición de un trabajo en Cron confirma que se encoló la llamada, por lo que la respuesta HTTP debe monitorizarse aparte.

## Archivos R2 y concurrencia

1. La web solicita `POST /api/files/stage` con sesión. El API verifica rol, tamaño máximo de 5 MiB, campo y ruta de destino permitidos. Genera una clave aleatoria bajo `quarantine/`, registra el intento y firma método, tamaño, tipo y precondición `If-None-Match: *`. La URL y el ticket duran 180 s.
2. El navegador sube el archivo a R2. El cliente manda el Blob con tamaño conocido, tipo `application/octet-stream` y precondición. Conserva el JWT solo para Express. El ticket queda ligado a identidad, versión de sesión, método, ruta y campo.
3. En la ruta de CV, horario, padrón o postulación, Express reclama el ticket una sola vez, lee como máximo 5 MiB, valida longitud y pasa los bytes a la validación original de formato y contenido. Los binarios válidos de documentos se escriben con una nueva clave condicional bajo `documents/`. El padrón usa una clave por SHA-256 bajo `rosters/`; la lectura comprueba el mismo hash. Se conserva el diario de PostgreSQL y la referencia activa se confirma transaccionalmente. La cuarentena no se usa en descargas.
4. La tarea de mantenimiento elimina claves de cuarentena caducadas y objetos huérfanos sin referencias. Aplicar además una regla R2 de eliminación de un día exclusivamente al prefijo `quarantine/`. Los objetos aprobados e históricos quedan fuera de esa regla. El adaptador local y el anterior adaptador Supabase permanecen en el repositorio por compatibilidad de desarrollo. El despliegue Vercel exige R2.
5. Las descargas conservan los controles existentes de titular, empresa y administrador. La web recibe después de autorizar una URL GET de 45 s, realiza su propia petición a R2 sin cookies ni Bearer y verifica tamaño, MIME y SHA-256 cuando hay metadatos. El enlace concede acceso hasta expirar. Usar un bucket privado sin acceso público y conservar los objetos como adjuntos. La API conserva el comportamiento binario anterior. El transporte web directo requiere el flag del cliente. Los clientes antiguos que envíen binarios a Vercel siguen sujetos al límite del cuerpo HTTP de la plataforma.

Esta ruta permite enviar archivos de 5 MiB incluso cuando la aplicación Vercel utiliza el límite predeterminado de 4.5 MB. Activar `NEXT_PUBLIC_UAM_R2_FILES=true` en ambas webs de Vercel. Las cargas de imágenes siguen utilizando los flujos existentes. Los reportes masivos generados en una sola respuesta siguen sujetos al límite de Vercel y quedan como verificación de capacidad para un volumen superior al conjunto sintético de tesis. [Límites Functions](https://vercel.com/docs/functions/limitations), [firmas R2](https://developers.cloudflare.com/r2/api/s3/presigned-urls/), [escrituras condicionales R2](https://developers.cloudflare.com/r2/api/s3/conditional-operations/).

### PDF

El build descarga el binario oficial qpdf 12.4.2 para Linux, verifica SHA-256, verifica `--version` y empaqueta el ejecutable y las bibliotecas en `vendor/qpdf/runtime.json`. La función prepara el ejecutable una vez por instancia en su directorio temporal. La validación conserva `qpdf --check` y el tiempo máximo existente. El PDF se escribe temporalmente en `/tmp` y se elimina al terminar cada análisis. En producción el PDF falla cerrado si falta la validación. El ejecutable externo recibe un entorno reducido sin los secretos de la aplicación. El ensayo Linux aceptó el PDF válido y rechazó un PDF con tabla xref inválida. [Distribuciones oficiales qpdf](https://github.com/qpdf/qpdf/releases/tag/v12.4.2), [imagen de build y herramientas de Vercel](https://vercel.com/docs/builds/build-image).

## Variables privadas y configuración de los tres proyectos

| Ámbito | Variables o ajustes |
| --- | --- |
| API Vercel, raíz `backend_api` | Other, Node.js 22, Fluid Compute estándar de 2 GB. Scripts y duración en `vercel.json`. Elegir región al confirmar Supabase. |
| API, sesión, datos y seguridad | `DATABASE_URL`, `DATABASE_POOL_MAX` opcional, `JWT_SECRET`, `OTP_SECRET`, `UAM_CRON_SECRET` independientes. `CORS_ORIGIN` con los dos orígenes HTTPS exactos, `FRONTEND_URL`, `SUPPORT_EMAIL` de laboratorio y `PARTICIPANT_CIF_LOGIN` según el recorrido a mostrar. |
| API, modo tesis | `PRIVACY_POLICY_APPROVED=false`, `PRIVATE_PERSONAL_PROFILE_ENABLED=false`, `MAIL_MODE=disabled`, `PUSH_ENABLED=false`, `AI_EXTERNAL_ENABLED=false`, `AI_MATCH_ENABLED=false`, `ACADEMIC_SCHEDULE_AI_ENABLED=false`. Mantener apagadas las funciones condicionadas que no correspondan al conjunto sintético. |
| API, documentos | `CV_STORAGE_DRIVER=r2`, `R2_ACCOUNT_ID`, `R2_DOCUMENT_BUCKET`, `R2_DOCUMENT_ACCESS_KEY_ID`, `R2_DOCUMENT_SECRET_ACCESS_KEY`, `R2_DOCUMENT_ENDPOINT` si corresponde. Las claves quedan restringidas al bucket privado. |
| API, imágenes | `IMAGE_STORAGE_PROVIDER=r2`, `R2_ACCOUNT_ID`, `R2_ENDPOINT` si corresponde, `R2_PRIVATE_BUCKET`, `R2_PRIVATE_ACCESS_KEY_ID`, `R2_PRIVATE_SECRET_ACCESS_KEY`, `R2_PUBLIC_BUCKET`, `R2_PUBLIC_ACCESS_KEY_ID`, `R2_PUBLIC_SECRET_ACCESS_KEY`. El backend sigue entregando imágenes a través de sus contratos existentes. |
| `app_web` y `web_admin` | Crear o reutilizar un proyecto por raíz y seleccionar el preset Next.js. Usar `NEXT_PUBLIC_API_URL=https://<api-autorizado>/api`, `NEXT_PUBLIC_UAM_R2_FILES=true` y, en `app_web`, `NEXT_PUBLIC_PARTICIPANT_CIF_LOGIN` sincronizado. No hay claves privadas en Next.js. Marcar ambos previews como demostración con datos ficticios y controlar el acceso de revisores. |
| Operación | `MIGRATION_DATABASE_URL` y conexión de backup solo en sesión del operador. Cargar claves por gestor de secretos, fuera de Git y de argumentos o logs. |

Configurar el CORS del bucket privado con los orígenes exactos de ambas webs, métodos `GET` y `PUT`, encabezados `Content-Type` e `If-None-Match`. El navegador fija `Content-Length` con el tamaño del Blob. Exponer `ETag`, `Content-Length`, `Content-Type` o `Content-Disposition` según la lectura necesaria. Configurar una expiración CORS corta durante validación. Mantener apagados r2.dev y los dominios públicos del bucket documental. Usar el dominio S3 del bucket en las URLs firmadas. Caddy y los volúmenes de WEB-01 quedan fuera de la topología Vercel. [CORS de R2](https://developers.cloudflare.com/r2/buckets/cors/).

## Respaldo, cuentas de laboratorio y siguiente paso

1. **Confirmar proyecto Supabase exclusivo y autorización.** Aplicar el preflight de [WEB-01](WEB_01_BACKEND_SUPABASE_PREPARACION.md) en una sesión de lectura comprobando TLS, versión, roles, esquema e inventario. Desactivar Data API. Tomar respaldo previo de PostgreSQL con SHA-256 y verificar restauración aislada. Si hay objetos de tesis existentes, copiar los prefijos privados y las imágenes R2 al almacenamiento cifrado de respaldo del operador con un acceso S3 de lectura. Cotejar los hashes con `CvDocument`, `AcademicScheduleDocument` e `InstitutionalRosterVersion`. Mantener el corte consistente con el acceso y Cron pausados. La herramienta anterior de backup local no reconstruye objetos R2.
2. **Aplicar las 35 migraciones una vez y ejercer los permisos.** Usar migrador directo o sesión 5432 y rol runtime de DML; comprobar `prisma migrate status` e integridad. Crear cuentas de demostración separadas con credenciales aleatorias por invitado y datos ficticios. Para el administrador, el bootstrap existente usa `BOOTSTRAP_DATABASE_URL` explícita y exige cambio de contraseña inicial. Para participantes, provisionar cuentas de prueba con nombre ficticio, correos reservados para la demo dentro de `@uamv.edu.ni` y CIF únicos de ocho dígitos. Cargar una copia XLSX sintética con correspondencia CIF, rol y correo en la ruta administrativa R2. Las pruebas incluyen fixtures STUDENT, ALUMNI, ADMIN y COMPANY. El alta pública permanece cerrada y la prueba de registro completo se ejecuta únicamente con el consentimiento ficticio de la suite aislada. Para empresa, utilizar una organización ficticia aprobada por el operador de tesis según el flujo existente.
3. **Verificar R2 y publicar solo previews controlados tras autorización.** Confirmar privacidad del bucket, claves y CORS. Validar con un objeto ficticio la firma del tamaño, la carga de más de 4.5 MB, rechazo de documento inválido, acceso cruzado rechazado y descarga autorizada. Publicar primero el API, verificar health y readiness por HTTPS y confirmar que acceso por JWT y llamada Cron autenticada funcionan. Una protección de Preview en el API debe permitir las llamadas legítimas de navegador y Supabase sin enviar al frontend ningún secreto de bypass.
4. **Conectar las dos webs y habilitar Cron de forma controlada.** Verificar orígenes exactos, redirecciones de sesión, login por rol, subida/descarga y un lote recurrente con reintentos. Activar después el segundo trabajo. Medir duración, conexiones y consumo en la ventana acordada. No mover datos reales ni habilitar T10, IA o envíos externos durante la tesis.

## Límites y costos

- **Vercel.** Verificar el plan real antes de habilitar las tres vistas. La documentación vigente de Hobby publica un millón de invocaciones, cuatro horas de CPU activa y 360 GB-h de memoria al mes. La memoria estándar es 2 GB. En Pro los excesos pueden facturarse y deben revisarse con el titular. El perfil conserva la duración explícita de 60 s y el límite predeterminado de 4.5 MB; omite la beta de 20 MiB que requiere memoria de 4 GB. Dos trabajos a 15 s y 60 s generan unas 300 invocaciones por hora, o 216 mil en 30 días si se dejan activos de forma permanente. Limitar la agenda a la ventana de demostración. [Hobby](https://vercel.com/docs/plans/hobby), [uso de Functions](https://vercel.com/docs/functions/usage-and-pricing), [beta de carga](https://vercel.com/changelog/vercel-functions-now-support-request-bodies-up-to-20mib).
- **Supabase.** Free publica 500 MB para base y un máximo de dos proyectos activos. Verificar capacidad y conexiones de Supavisor en el proyecto destinado a tesis y la disponibilidad de Cron y Vault. Realizar respaldo lógico independiente y confirmar el estado previo a la demostración. [Precios Supabase](https://supabase.com/pricing), [respaldo](https://supabase.com/docs/guides/platform/backups).
- **R2.** La capa gratuita de almacenamiento Standard publica 10 GB-mes, un millón de operaciones clase A y diez millones clase B mensuales. La salida de datos R2 no tiene cargo de egress. La carga de un documento implica escritura en cuarentena, validación y escritura definitiva. La lectura directa evita duplicar transferencia por Vercel. Revisar en la cuenta el consumo de los buckets ya existentes antes de activar. [Precios R2](https://developers.cloudflare.com/r2/pricing/).

## Cambios y comprobaciones

| Área | Archivos |
| --- | --- |
| Función Vercel y binario | `backend_api/api/uam-entry.js`, `backend_api/vercel.json`, `backend_api/scripts/build-vercel.cjs`, `backend_api/package.json`, `backend_api/package-lock.json`, `.gitignore`. |
| API y ejecución | `backend_api/src/index.js`, `backend_api/src/config/prisma.js`, `backend_api/src/config/serverlessRuntime.js`, `backend_api/src/middlewares/operationLimits.js`, `backend_api/src/middlewares/postgresRateStore.js`. |
| Lotes | `backend_api/src/services/scheduledJobs.js`, `backend_api/src/services/notificationOutboxService.js`. |
| Documentos | `backend_api/src/services/r2Documents.js`, `backend_api/src/services/fileStaging.js`, `backend_api/src/services/institutionalRosterSource.js`, `backend_api/src/utils/cvStorage.js`, `backend_api/src/middlewares/uploadMiddleware.js`, `backend_api/src/middlewares/rosterUploadMiddleware.js`, `backend_api/src/controllers/scheduleExtractionController.js`. |
| Clientes y entorno | `app_web/src/lib/api/client.ts`, `app_web/src/lib/api/r2-transfer.ts`, `web_admin/lib/apiClient.ts`, las tres plantillas `.env.example`. |
| Pruebas | `backend_api/tests/web01b_serverless.test.js`, `backend_api/tests/application_notifications_postgres.test.js`, `app_web/tests/unit/r2-transfer.test.ts`, `web_admin/tests/roster_client.test.mjs`. |
| Documentación | Este informe y el grafo local de código actualizado. |

| Nivel | Resultado observado |
| --- | --- |
| Backend unitario | 242 aprobadas, 0 fallidas y 39 omitidas por sus requisitos de entorno. Una ejecución concurrente anterior agotó el tiempo del validador PDF local. La repetición completa pasó y, tras el ajuste final del paquete qpdf, la suite focalizada pasó 10 pruebas con una integración omitida. |
| PostgreSQL 17 desechable | 35 migraciones aplicadas. WEB-01B Express y archivo 6, seguridad y registro sintético 11, autorización HTTP 1, catálogo de vacantes, postulaciones e historial 14 y avisos de postulaciones 7. La integración WEB-01B comprobó recuperación del padrón, descarga autorizada, acceso cruzado, revocación, concurrencia de lotes y limpieza. Se usó un almacenamiento de objetos simulado para esos recorridos. |
| PostgreSQL 18 desechable | 35 migraciones aplicadas. Pasantías HTTP 1 y operaciones de empresas T17 8. |
| Build Vercel local | Vercel CLI 66.6.0 en Amazon Linux 2023 generó una función Node.js 22 x64 de 60 s y la reescritura de rutas anidadas. El paquete materializado según el manifiesto pesó 56.492.740 bytes sin comprimir. Su qpdf 12.4.2 aceptó un PDF válido y rechazó otro con xref inválida. |
| Permisos y restauración | Los grants de WEB-01 pasaron en PostgreSQL 17. El runtime tiene DML de `SystemSetting` y carece de DDL y acceso a `_prisma_migrations`. Se comprobaron restricciones de worker, respaldo, `anon` y `authenticated`. Se restauró un dump sintético con SHA-256 y coincidieron el historial de 35 migraciones y las huellas de usuarios, del padrón y de los CV. |
| Linux local | Express respondió a `/api/health` con 200. El ensayo dio 200 de readiness con PostgreSQL disponible y 503 sin conexión. El navegador Chromium completó un PUT CORS real de 5 MiB contra un servidor local sin reenviar JWT. |
| `app_web` | 153 pruebas unitarias, typecheck, lint y build de Next.js. Incluye transporte directo, preservación de sesión y verificación de integridad. |
| `web_admin` | 69 pruebas, typecheck, lint y build de Next.js. El ensayo de la carga de padrón verifica que el navegador solo envía el JWT al API. |
| Integraciones externas | Inventario de solo lectura. El URL firmado se construyó con el SDK real. La autenticación TLS de Supavisor, el recorrido real de R2 y la llamada programada de Cron requieren un entorno externo autorizado. |
| Auditoría de dependencias | Cuatro avisos en el backend, 3 altos y 1 bajo, también presentes al auditar el lockfile de HEAD previo a WEB-01B. Los paquetes reportados fueron `@prisma/config`, `effect`, `prisma` y `fast-xml-parser`. |

## Veredicto

**COMPLETADO CON PENDIENTES EXTERNOS.** Express serverless, las dos webs, PostgreSQL, los lotes y la validación con qpdf quedaron implementados y verificados localmente. El transporte R2 pasó las pruebas de contrato, aislamiento y tamaño con objetos simulados. La prueba de objetos contra el bucket real queda pendiente.

Para completar la validación externa se necesita identificar y autorizar el equipo de Vercel y el proyecto Supabase de tesis, comprobar TLS y el pool con el rol runtime, verificar CORS y permisos de R2 con un archivo sintético y medir el plan y la cadencia de Cron. La preparación mantiene la política institucional sin aprobación, los flags privados apagados y los flujos de demostración con datos sintéticos. Las 35 migraciones solo se aplicaron en bases desechables. Esta fase termina con el informe, los cambios locales y la evidencia en `output/web01b-evidence-2ed1b5ea5/`.
