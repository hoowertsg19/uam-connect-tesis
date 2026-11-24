# UAM Connect · WEB-01 · Backend y Supabase para la tesis

La preparación aplica exclusivamente a una demostración académica cerrada con datos ficticios. Express conserva la autenticación JWT, los permisos y las reglas de negocio. PostgreSQL reside en Supabase cuando se autorice el proyecto. `app_web` y `web_admin` pueden alojarse en Vercel y llamar al mismo API por HTTPS.

## Hospedaje del API y del worker

Vercel detecta un proyecto Express y lo empaqueta como una función Node.js. El export de Express, el enrutamiento `/api` y un Prisma Client reutilizado por proceso son compatibles con ese modelo. El backend completo requiere además preservar estos contratos:

| Componente | Requisito comprobado |
| --- | --- |
| CV, horarios y carga de padrón | Aceptan hasta 5 MiB por archivo. El límite predeterminado de Vercel Functions es 4.5 MB para solicitud y respuesta. Multipart añade bytes a la solicitud. Hay una opción de 20 MiB en beta para ciertas configuraciones, que no se usa como requisito de esta entrega. |
| Procesamiento de archivos | El perfil de hospedaje conserva `qpdf`, `sharp` y la validación de formatos existente. El padrón y los archivos locales necesitan persistencia. Las funciones disponen de un directorio temporal efímero. |
| Worker | El proceso usa un ciclo de 5 s, alertas y reconciliación periódicas y un archivo de estado. El cierre del proceso espera el ciclo activo. Los reclamos del outbox usan PostgreSQL. Cron o el tiempo posterior a una respuesta no mantienen vivo el proceso actual. |
| Rate limiting | Express mantiene límites por IP y por usuario en memoria. La topología de tesis usa una réplica del API detrás de un único proxy TLS. Un despliegue con varias réplicas exigiría revisar la estrategia de límites. |

Se eligió una sola máquina Linux con Docker Compose, dos contenedores del mismo artefacto Node.js 22 y Caddy en el host. Es suficiente un host Linux existente o una VM pequeña con disco persistente. El API publica el puerto solo en loopback. El worker tiene su propia conexión a PostgreSQL y usa los mismos volúmenes privados de CV, padrón y estado. Caddy aplica una lista de IP de evaluadores. Cloudflare puede resolver el DNS del API en modo DNS only. El proxy de Cloudflare quedaría para una revisión posterior de la cadena de proxy y de las reglas de acceso. No se necesita Redis, otro PostgreSQL ni un servicio adicional para las tareas del worker.

Documentación de hospedaje. [Express en Vercel](https://vercel.com/docs/frameworks/backend/express), [límite predeterminado](https://vercel.com/docs/functions/limitations), [opción beta de payload](https://vercel.com/docs/errors/function_payload_too_large), [sistema de archivos de Functions](https://vercel.com/docs/functions/runtimes), [proxy inverso de Caddy](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy).

## Comportamiento de seguridad

- El API entrega JWT en el cuerpo y los clientes envían `Authorization: Bearer …`. Se conserva la invalidación por `authVersion`, la separación de cuentas y la política `Cache-Control: private, no-store` en `/api`. El backend no emite una cookie de sesión.
- El API de demostración queda limitado a las IP de los evaluadores y las vistas de ambos clientes deben identificarse claramente como **Demostración de tesis · datos ficticios · sin operación institucional**. Usar vistas Preview protegidas en Vercel y conceder acceso solo a evaluadores. Comprobar también el acceso al dominio principal de cada proyecto, ya que el alcance de protección depende del plan. [Protección de despliegues](https://vercel.com/docs/deployment-protection).
- La configuración de tesis fija `PRIVACY_POLICY_APPROVED=false` y mantiene cerrados todos los registros públicos. Conserva la regla institucional `@uamv.edu.ni` para estudiantes y egresados, CIF textual de ocho dígitos con ceros iniciales y los controles del padrón. Se mantienen desactivados correo real, push, IA externa y campos personales sensibles.
- Las cuentas para exponer la demostración se provisionan con autorización en la base exclusiva, en una sesión controlada. Usar CIF y nombres ficticios, direcciones institucionales reservadas para prueba sin entrega de correo, empresas ficticias y contraseñas aleatorias por persona. Para administración se puede usar el bootstrap existente `backend_api/scripts/create-admin.js` con `ADMIN_EMAIL`, `ADMIN_INITIAL_PASSWORD`, `ADMIN_FIRST_NAME` y `ADMIN_LAST_NAME` privados y el cambio inicial de contraseña. Para participantes y empresas, preparar fixtures controlados con los estados de cuenta y perfil requeridos y comprobarlos en la base desechable. La prueba automatizada de alta sí usa consentimiento y padrón ficticios en su laboratorio, con OTP simulado. El público de la demostración usa las cuentas provisionadas.
- Las rutas de archivos continúan autorizadas por el backend. Iniciar con `CV_STORAGE_DRIVER=local` y volúmenes privados simplifica el piloto de tesis. El adaptador Supabase privado existe y requiere comprobar el bucket y su autorización antes de usarlo. El objeto de CV no debe contar con una URL pública. El padrón local necesita volumen incluso con ese adaptador. Se deshabilita la Data API de Supabase para evitar publicar las tablas Prisma.

## Configuración de base de datos y entorno

Conservar las 35 migraciones de `backend_api/prisma/migrations`. La revisión no encontró extensiones ni funciones exclusivas de PostgreSQL 18 requeridas por esa cadena. La versión efectiva se consulta en el proyecto autorizado. No confundir una prueba de PostgreSQL 17 de código abierto con una validación de Supavisor, TLS o permisos de un proyecto alojado.

| Variable o ajuste | Uso y destinatario |
| --- | --- |
| `DATABASE_URL` | URL privada de `web01_runtime` para el API y de `web01_worker` para el worker. Conexión directa 5432 si existe ruta IPv6 viable. Para IPv4, usar Supavisor en modo sesión, puerto 5432. Tomar host y sufijo de usuario de **Connect** del proyecto. En Supavisor el usuario es `<rol>.<ref>`. |
| `MIGRATION_DATABASE_URL` | URL privada de `web01_migrator` en la sesión del operador. Prisma CLI la toma del entorno del proceso antes de cargar dotenv. Preferir directa 5432 o sesión 5432 por IPv4. No usar 6543 de transacción para migrar o respaldar. El fallback de desarrollo permanece en `DATABASE_URL` y conserva el mecanismo local de Windows. |
| TLS PostgreSQL | Activar exigencia de SSL y validar identidad del servidor. Para API/worker con `pg`, usar `sslmode=verify-full` y la CA pertinente si el endpoint lo requiere, mediante `sslrootcert` o `NODE_EXTRA_CA_CERTS` en un archivo de solo lectura. Para Prisma Migrate, usar `sslmode=require&sslaccept=strict` y, si procede, `sslcert` con ruta a la CA, conforme al conector CLI. Para herramientas PostgreSQL nativas usar `PGSSLMODE=verify-full` y `PGSSLROOTCERT` cuando corresponda. La CA y la validación deben corresponder al endpoint elegido. |
| `DATABASE_POOL_MAX` | Capacidad del pool `pg` por proceso. Valor inicial para una réplica de cada servicio, 4 para API y 2 para worker. Confirmar capacidad real de PostgreSQL y de Supavisor antes de subirlos. El adaptador tiene un límite de 5 s para adquirir conexión. |
| `JWT_SECRET`, `OTP_SECRET` | Dos secretos independientes y aleatorios, por ejemplo 32 bytes cada uno representados en hexadecimal. Solo en el almacén privado del API. El worker también exige `OTP_SECRET` en producción y puede usar una clave de demostración independiente mientras `MAIL_MODE=disabled`. Si más adelante se autoriza enviar OTP, el worker deberá compartir la clave OTP del API para descifrar su outbox. |
| `CORS_ORIGIN`, `FRONTEND_URL`, `SUPPORT_EMAIL` | API. Lista separada por comas de dos orígenes HTTPS exactos, URL de la aplicación participante y contacto controlado. Especificar dominio y puerto si aplica, sin rutas en CORS. Sin comodines ni direcciones de Preview no aprobadas. |
| `PARTICIPANT_CIF_LOGIN` | Habilitar explícitamente en el API si la demostración presenta el acceso por CIF. Sincronizar con `NEXT_PUBLIC_PARTICIPANT_CIF_LOGIN` de `app_web`. |
| `CV_STORAGE_DRIVER` | `local` explícito en ambos procesos para la puesta en marcha inicial. La configuración Compose monta rutas privadas y fija `PDF_VALIDATION_MODE=qpdf`. Para migrar a Supabase Storage, los dos procesos requieren `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` y `SUPABASE_CV_BUCKET` privados y el mismo bucket. |
| `THESIS_API_ENV_FILE`, `THESIS_WORKER_ENV_FILE`, `THESIS_API_PORT` | Interpolación local de Compose. Archivos privados separados para cada servicio, fuera del repositorio y del contexto de construcción. Puerto externo a Docker opcional, por defecto 5000 sobre loopback. Si cambia, alinear el upstream del proxy. |
| `THESIS_API_HOST`, `THESIS_REVIEWER_CIDRS` | Servicio Caddy del host. Nombre DNS del API y redes autorizadas separadas por espacios. Establecer cada rango explícitamente y probar desde dentro y fuera de la lista. |
| `NEXT_PUBLIC_API_URL` | En ambos proyectos Vercel, URL pública HTTPS del API terminada en `/api`. La variable se integra al construir Next.js. Credenciales PostgreSQL, OTP, JWT y claves de almacenamiento permanecen exclusivamente en el backend o en la sesión de operación. |

El navegador y Flutter consumen Express. No se requiere inicializar Supabase Auth, instalar su SDK en los clientes ni dar permisos de base de datos a `anon` o `authenticated`. En una fase posterior, mantener HTTPS en el API desde ambos dominios Vercel y revisar el contrato CORS con `OPTIONS`, autorización, JSON y multipart. La protección de Vercel controla el acceso a las vistas. La lista del proxy protege el API independientemente del navegador.

Documentación de base de datos. [Conexiones Supabase](https://supabase.com/docs/guides/database/connecting-to-postgres), [SSL Supabase](https://supabase.com/docs/guides/platform/ssl-enforcement), [Prisma y Data API](https://supabase.com/docs/guides/database/prisma), [Prisma 7](https://www.prisma.io/docs/guides/upgrade-prisma-orm/v7), [pool Prisma 7](https://www.prisma.io/docs/orm/v7/prisma-client/setup-and-configuration/databases-connections/connection-pool), [TLS en Prisma y pg](https://www.prisma.io/postgres/ssl-connection-error).

## Procedimiento externo después de autorización

### 1. Identificar proyecto, conectar en lectura y respaldar

1. Identificar por nombre, referencia, región y titular un proyecto exclusivo para la tesis. Obtener autorización expresa antes de crear roles, conceder permisos, migrar o sembrar. La cuenta conectada no mostró un proyecto identificado para UAM Connect. Solo se consultaron metadatos de proyectos.
2. Verificar estado, conectividad directa o de sesión, exigencia de SSL y capacidad. Configurar Data API desactivada antes de crear tablas. Mantener el bucket separado y privado solo si se elige Storage. Desde una estación del operador, configurar `PGHOST`, `PGPORT=5432`, `PGDATABASE=postgres`, `PGUSER`, `PGSSLMODE=verify-full` y CA según endpoint, usando contraseña interactiva o un medio protegido. Confirmar las propiedades, sin imprimir URI ni contraseña:

   ```bash
   psql -X -W -v ON_ERROR_STOP=1 -c '\conninfo'
   psql -X -W -v ON_ERROR_STOP=1 -c 'BEGIN READ ONLY; SELECT current_database(), current_user, current_setting($$server_version_num$$); SELECT to_regclass($$public."_prisma_migrations"$$), to_regclass($$public."User"$$); SELECT tablename FROM pg_tables WHERE schemaname=$$public$$ ORDER BY 1; ROLLBACK;'
   ```

   Una tabla de aplicación, historial existente, objetos de origen incierto o un destino distinto obligan a detener el procedimiento de base nueva y revisar el proyecto.
3. Antes de cualquier migración, sacar una copia lógica de `public` con `pg_dump` de versión compatible, usando el rol autorizado de lectura o el administrador a cargo del proyecto vacío. Elegir `DUMP` como ruta de un archivo nuevo en almacenamiento privado cifrado. Guardar manifiesto SHA-256 e inventario. Si hay objetos de Storage o de los volúmenes, respaldarlos aparte y asociarlos al mismo corte. Conservar también la definición de roles y permisos fuera del dump sin copiar sus secretos. [Respaldo de Supabase](https://supabase.com/docs/guides/platform/backups).

   ```bash
   umask 077
   pg_dump -W --format=custom --schema=public --no-owner --no-acl --file="$DUMP"
   sha256sum "$DUMP" > "$DUMP.sha256"
   sha256sum --check "$DUMP.sha256"
   pg_restore --list "$DUMP"
   ```

   Restaurar primero en una base desechable **distinta**, con `PGHOST`, puerto, usuario y base de ese laboratorio comprobados en otra sesión. Conservar el esquema `public` estándar del destino y excluir su orden de creación del índice de restauración. Cotejar inventario y conteos.

   ```bash
   pg_restore --list "$DUMP" > "$DUMP.toc"
   awk '!/^[0-9]+; [0-9]+ [0-9]+ SCHEMA - public /' "$DUMP.toc" > "$DUMP.restore.list"
   pg_restore --use-list="$DUMP.restore.list" --single-transaction --exit-on-error --no-owner --no-acl --dbname="$PGDATABASE" "$DUMP"
   ```

   Si falla respaldo, hash, restauración o identidad del destino, detenerse antes de migrar. Mantener API y worker detenidos durante el corte.

### 2. Crear roles y aplicar las migraciones una vez

1. En el proyecto confirmado, el administrador crea `web01_migrator`, `web01_runtime`, `web01_worker` y `web01_backup` con contraseñas distintas desde su gestor de secretos. Los cuatro roles son `LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS` sin membresías amplias. En `public`, dar `USAGE, CREATE` al migrador y solo `USAGE` a los otros tres. Revocar `CREATE` de `PUBLIC`, `anon` y `authenticated` en ese esquema de tesis. Configurar `default_transaction_read_only=on` para backup. Comprobar que el migrador será dueño de las tablas que crea. Este paso corresponde al operador del proyecto y no es una migración Prisma.
2. En `backend_api`, inyectar `MIGRATION_DATABASE_URL` desde el gestor privado en la sesión de operación. Confirmar host del proyecto, puerto 5432, usuario migrador y esquema `public`. Comprobarla con `psql` antes de ejecutar Prisma. Mantener `RUN_DATABASE_TESTS` ausente. Con `npm ci` completado y el artefacto revisado:

   ```bash
   (
     set -eu
     : "${MIGRATION_DATABASE_URL:?Falta la URL verificada del migrador}"
     : "${WEB01_PROJECT_REF:?Falta la referencia aprobada}"
     : "${WEB01_MIGRATION_HOST:?Falta el host de Connect}"
     test "${RUN_DATABASE_TESTS:-0}" != 1
     node <<'NODE'
   const uri = new URL(process.env.MIGRATION_DATABASE_URL);
   const ref = process.env.WEB01_PROJECT_REF;
   const host = process.env.WEB01_MIGRATION_HOST;
   const direct = host === `db.${ref}.supabase.co`;
   const pool = host.endsWith('.pooler.supabase.com');
   const user = direct ? 'web01_migrator' : `web01_migrator.${ref}`;
   const keys = [...uri.searchParams.keys()];
   if (new Set(keys).size !== keys.length || !/^[a-z0-9]+$/.test(ref) || (!direct && !pool)
       || uri.protocol !== 'postgresql:' || uri.hostname !== host
       || (uri.port || '5432') !== '5432' || uri.pathname !== '/postgres'
       || uri.username !== user || (uri.searchParams.get('schema') || 'public') !== 'public'
       || uri.searchParams.get('sslmode') !== 'require' || uri.searchParams.get('sslaccept') !== 'strict'
       || [...uri.searchParams.keys()].some(key => !['schema', 'sslmode', 'sslaccept', 'sslcert'].includes(key))) {
     throw new Error('El destino de migración no coincide con la configuración autorizada.');
   }
   NODE
     npx --no-install prisma migrate deploy
     npx --no-install prisma migrate status
   )
   ```

   Confirmar las 35 migraciones locales y aplicadas, cero pendientes y cero fallidas. Si Prisma falla, detenerse y revisar el estado. No ejecutar reset, db push, resolución artificial del historial ni cambios sobre otros esquemas.
3. Como propietario de tablas, aplicar el archivo de permisos usando la misma conexión confirmada con `psql -X -W -v ON_ERROR_STOP=1 -f scripts/web01-thesis-grants.sql`. Revisar que `web01_runtime` no pueda crear tablas ni leer `_prisma_migrations`, que `web01_worker` no lea contraseñas ni migraciones y que la Data API siga apagada. El rol de respaldo puede leer el esquema de aplicación. Las concesiones cubren los objetos actuales, por lo que deben revisarse al añadir una futura migración. Retirar `MIGRATION_DATABASE_URL` de la sesión al terminar y nunca asignarla en Compose.

### 3. Validar en el host antes de abrir a evaluadores

1. Preparar archivos de entorno privados, con permisos limitados al servicio y fuera de Git. Usar el mismo driver de documentos en API y worker. Configurar Caddy con nombre DNS y allowlist, mantener el puerto 5000 fuera de internet, y confirmar el proxy único. Desde la raíz del repositorio:

   ```bash
   docker compose -f docker-compose.thesis.yml config --quiet
   docker compose -f docker-compose.thesis.yml build backend
   docker compose -f docker-compose.thesis.yml up -d --no-build --wait
   curl -fsS http://127.0.0.1:5000/api/health
   curl -fsS http://127.0.0.1:5000/api/ready
   docker compose -f docker-compose.thesis.yml exec -T backend qpdf --version
   docker compose -f docker-compose.thesis.yml exec -T worker node scripts/check-worker-health.js
   ```

2. Ejecutar `caddy validate --adapter caddyfile --config infra/Caddyfile.thesis` con las variables que utilizará el servicio. Al activar TLS, probar `/api/health` y `/api/ready` desde una IP permitida y respuesta 403 desde fuera. Confirmar preflight para ambos orígenes Vercel y ausencia de autorización CORS para un tercero. Probar login de una cuenta ficticia por portal, acceso privado del CV, rechazo al cambiar de cuenta y registro público cerrado. Probar una carga PDF con el binario qpdf, descargar y comparar bytes. Vigilar estado del worker y que los correos permanezcan bloqueados.
3. Solo después de estas verificaciones conectar las dos vistas de Vercel mediante `NEXT_PUBLIC_API_URL`. Usar cuentas ficticias, evitar analítica con identificadores y borrar el entorno según el acuerdo de la tesis. Ante 503 de readiness, TLS no verificable, acceso por fuera de la lista o publicación de datos, mantener fuera de acceso a los evaluadores y diagnosticar. Los volúmenes de documentos quedan incluidos en la custodia y respaldo del host.

## Cambios

| Archivo | Cambio |
| --- | --- |
| `backend_api/Dockerfile` | Se incluye el módulo importado por `prisma.config.ts` antes de generar y el contrato académico requerido por Express al iniciar. Se genera Prisma sin URL de base y la imagen conserva CA y qpdf. |
| `backend_api/prisma.config.ts`, `backend_api/src/config/prisma.js`, `backend_api/.env.example` | Separación de la URL CLI, pool ajustable, tiempo de conexión acotado y configuración documentada. |
| `docker-compose.thesis.yml`, `infra/Caddyfile.thesis` | API privado en loopback, worker continuo, volúmenes y acceso de tesis limitado por IP. |
| `backend_api/scripts/web01-thesis-grants.sql`, `.gitignore` | Permisos revisables para runtime, worker y respaldo sobre las tablas actuales. |
| `docs/WEB_01_BACKEND_SUPABASE_PREPARACION.md` | Decisión de hosting, entorno, autorización, respaldo y procedimiento. |

## Evidencia de verificación

| Verificación | Resultado final |
| --- | --- |
| Suite general del backend | `npm test` con 241 aprobadas, 38 omitidas por configuración y 0 fallidas. Incluye las pruebas unitarias del worker. |
| PostgreSQL 18 desechable | `prisma generate`, `prisma validate`, las 35 migraciones y estado al día. Once pruebas HTTP de identidad, padrón ficticio, registro, OTP, recuperación y decisiones empresariales. Una suite adicional de autorización aprobó 25 comprobaciones de sesión, roles y documentos. La URL CLI de laboratorio prevaleció incluso con una URL de migración simulada hacia otra base en el entorno, y el pool inválido se rechazó al iniciar. |
| PostgreSQL 17 y Docker Linux | La imagen de Node.js 22.23.5 compiló y arrancó con Express, Prisma, `sharp` y `qpdf` 12.3.2. La imagen contenía el contrato académico y carecía de `/app/.env`. Las 35 migraciones aprobaron con rol distinto del runtime. La configuración Compose y los permisos de runtime, worker y `anon` pasaron las aserciones. |
| API en configuración de producción de tesis | `/api/health` y `/api/ready` dieron 200. Al detener PostgreSQL se conservó health 200 y ready dio 503. Pasaron CORS para los dos orígenes, rechazo de un tercero, login con CIF textual, empresa aprobada y pendiente, privacidad cerrada, exclusión de cookie de sesión, revocación de JWT y límite HTTP 429. Un PDF sintético se cargó con qpdf y se descargó con bytes idénticos, `no-store`, `nosniff` y rechazo sin sesión. |
| Worker de producción | Arrancó en su contenedor con permisos propios. El heartbeat pasó. El outbox dejó el correo bloqueado por configuración y se reconcilió una carga huérfana en el volumen compartido. |
| Respaldo y restauración | `pg_dump` con rol de respaldo, SHA-256 verificado y restauración transaccional en otra base PostgreSQL 17. Se restauraron el historial de 35 migraciones y tres cuentas ficticias. La restauración conservó el esquema `public` estándar mediante el índice de archivos. |
| Caddy | Configuración válida. La IP fuera de la lista recibió 403 y la IP autorizada alcanzó la rama de proxy en el laboratorio. TLS y accesibilidad pública quedan para el host autorizado. |

Las primeras ejecuciones detectaron dos omisiones de empaquetado. Se corrigieron el módulo que Prisma importa al generar y el contrato académico que Express necesita al arrancar. También se ajustaron los datos y la secuencia del ensayo de revocación, rate limit, limpieza y restauración. La ejecución final completa de Compose concluyó con código 0.

Evidencia local en [output/web01-evidence-9143c05f06](../output/web01-evidence-9143c05f06). Las bases, los volúmenes de laboratorio, los tokens y los secretos sintéticos se retiran al terminar. La base habitual `127.0.0.1:5432/bolsa_trabajo` queda fuera del procedimiento.

## Requisitos pendientes y veredicto

**PREPARADO para validación externa autorizada.** El API y el worker arrancaron en la arquitectura seleccionada y se verificaron sobre PostgreSQL desechable. Para aplicar el procedimiento externo faltan un proyecto Supabase exclusivo identificado y autorizado, la comprobación de TLS y roles de ese proyecto, el respaldo previo y el host Linux con dominio HTTPS y rango de evaluadores. Quedan pendientes la prueba con Supavisor y las conexiones de los dos clientes Vercel. El límite de 5 MiB y el worker continuo quedan cubiertos por los contenedores. El registro de la demostración permanece cerrado con la privacidad institucional pendiente. WEB-01 termina con preparación local.
