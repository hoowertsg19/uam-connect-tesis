# Operación del piloto

Estado: preparación local. Estos archivos no contratan servicios, no publican un dominio, no instalan el timer y no acreditan las pruebas con usuarios o siete días de disponibilidad.

## Distribución

En un VPS Linux, Caddy recibe HTTPS y dirige `/api/*` a Express, `/app/*` al build estático Flutter y el resto al panel Next. La API y el trabajador tienen red interna; sólo Caddy publica 80/443. PostgreSQL y el bucket privado de CV se configuran como servicios externos. El Excel institucional permanece en un volumen privado del servidor; PostgreSQL conserva su versión y SHA-256, sin copiar las filas del padrón. El trabajador procesa correos y reconciliación de archivos aunque nadie abra el panel. Flutter web se sirve como archivos estáticos, sin otro proceso; Android/iOS utilizan la misma API HTTPS.

El servidor y los proveedores pueden cobrar. Los archivos Docker no incluyen un VPS, dominio, SMTP ni cuenta Supabase. El ejemplo de desarrollo usa PostgreSQL y Mailpit locales; los mensajes dirigidos a correos sintéticos quedan en Mailpit, nunca acreditan acceso al correo real de un participante.

## Configuración y arranque

Antes de crear el stack, compilar desde `app_movil`: `flutter build web --release --base-href=/app/ --dart-define=API_BASE_URL=https://HOST_REAL/api/`. El bind de Compose es de sólo lectura y rechaza un directorio build inexistente; no despliega automáticamente una compilación de prueba con URL ficticia. Probar `/app/`, recarga, rutas y Safari en el dominio destino. Mantener API/panel/app bajo el mismo origen evita ampliar CORS por comodidad.

Consultar [PRIVACIDAD_PILOTO.md](PRIVACIDAD_PILOTO.md): configuración incompleta mantiene cerrado el registro. La página pública ya no es un aviso estático que se deba editar por separado.

Ejecutar `npm run pilot:preflight` en el entorno candidato con variables suministradas de forma privada. No carga `.env` ni envía peticiones; comprueba sólo configuración y presencia de qpdf, y emite códigos/booleanos sin secretos. Salida 2 indica faltantes. Salida 0 no acredita DNS, permisos reales del bucket, entrega SMTP, worker, restauración ni dispositivos: completar esas aceptaciones antes de abrir usuarios.

1. Proporcionar un dominio y DNS del VPS, contactos reales del piloto y política de privacidad aprobada. Completar fuera del repositorio los nombres de `infra/.env.pilot.example`; proteger el archivo con permisos 0600. Generar secretos JWT y OTP distintos. Mantener desactivados `AI_EXTERNAL_ENABLED` y `AI_MATCH_ENABLED`.
2. Crear bucket privado en Supabase. Conservar la clave de servicio sólo en API/trabajador, nunca `NEXT_PUBLIC_*` ni Flutter. Configurar SMTP TLS. Cloudinary es opcional para fotos de perfil; los CV usan el bucket privado, no Cloudinary.
3. Disponer de Docker Engine y Compose. Validar sin mostrar los secretos: `docker compose --env-file /etc/uam-connect/pilot.env -f docker-compose.pilot.yml config --quiet`.
4. Construir las imágenes y ejecutar Compose desde la carpeta del proyecto. El servicio `migrate` debe terminar correctamente antes de iniciar API y trabajador. Respaldar una instalación existente antes de migrarla; ejecutar los diagnósticos/backfill de documentos heredados antes de habilitar sus registros. No fabricar hashes ni versiones para resolver datos incompletos.
5. Comprobar `/api/health` (proceso) y `/api/ready` (base accesible). El trabajador escribe `notification-worker.json`; su healthcheck exige un ciclo reciente sin fallos en cola, alertas y reconciliación. Un contenedor saludable no acredita envío SMTP: revisar estados de correo.
6. Crear la primera cuenta con `scripts/create-admin.js`, proporcionando `BOOTSTRAP_DATABASE_URL`, `ADMIN_EMAIL` y `ADMIN_INITIAL_PASSWORD` por un canal privado (contraseña fuerte de al menos 12 caracteres). El script no carga `.env`, no eleva cuentas existentes con otro rol y no restablece contraseñas. Exige cambiar la clave al ingresar. Acceder como coordinador y activar el Excel mediante el panel. La falta de fuente activa o su alteración bloquea las verificaciones. Los CIF no se convierten en cuentas automáticamente.
7. Compilar Flutter con la URL HTTPS y firma de distribución configurada. Las compilaciones de depuración y los certificados de prueba no son un lanzamiento público.

La configuración local se levanta con `docker-compose.dev.yml`; sólo publica puertos en 127.0.0.1. Mailpit queda en 127.0.0.1:8025 y SMTP en la red privada de Compose. Es una configuración de datos sintéticos.

## Correo y fallos

Configuración temporal de la demo aprobada: [Gmail SMTP](GMAIL_DEMO.md). Resend continúa como proveedor del diseño de despliegue propuesto. `npm run mail:verify` comprueba autenticación sin enviar mensajes ni procesar colas.


`MAIL_MODE=local|smtp|disabled` es el único selector. `smtp` exige configuración válida; `disabled` o configuración ausente deja el mensaje `BLOCKED`, nunca `SENT`. El trabajador toma lotes con `FOR UPDATE SKIP LOCKED`, lease de 120 segundos y lotes máximos de cinco que comienzan inmediatamente y hasta cinco intentos con esperas de 1/5/15/60 minutos. No adjunta CV y no registra códigos o contraseñas. El payload de seguridad se cifra en la cola y se elimina al confirmar el envío.

El acuse SMTP indica aceptación por el servidor SMTP; no prueba lectura ni entrega final en la bandeja del destinatario. Si el trabajador cae después de que SMTP acepte y antes de guardar `SENT`, puede reintentar el mensaje; la entrega es al menos una vez. No se promete entrega exactamente una vez ante ese fallo.

## Respaldo y recuperación

Herramientas: `backend_api/scripts/backup-restore.js`, `backup-storage.js` y `scheduled-backup.js`. No cargan `.env` automáticamente y no imprimen credenciales. El operador debe proporcionar variables mediante un almacén privado. Para el modo de host se requieren Node compatible, paquetes de `backend_api` y `pg_dump`/`pg_restore` de versión compatible con PostgreSQL. En el host Linux, `INSTITUTIONAL_ROSTER_DIR` debe apuntar al directorio real del volumen de Excel; `CV_LOCAL_DIR` al volumen local cuando se use ese driver. Consultar los puntos de montaje con `docker volume inspect` sin cambiar permisos de los datos.

El respaldo detiene temporalmente API y trabajador mediante Compose y reinicia sólo los que estaban activos. Genera volcado personalizado del esquema de aplicación `public`, Excel, objetos y manifiesto con SHA-256, tamaños, conteos y referencias de documentos. `manifest.json` sólo aparece al completar la comprobación de todos los componentes. Un directorio sin ese manifiesto es un respaldo incompleto. Guardar la huella `manifestSha256` que devuelve el comando en un registro independiente y confiable.

Ejemplo de respaldo, con variables privadas ya cargadas:

```sh
node backend_api/scripts/backup-restore.js --mode backup --directory /var/backups/uam/SNAPSHOT-NUEVO --compose-file /opt/uam-connect/docker-compose.pilot.yml --env-file /etc/uam-connect/pilot.env --confirm-maintenance
```

Para restaurar se exige una base vacía, directorios vacíos y un bucket privado vacío si aplica. No sobreescribe destinos existentes. Sólo después de comprobar que `public` no contiene tablas, vistas, secuencias, tipos ni funciones, `pg_restore --clean --if-exists` recrea ese esquema vacío para resolver el esquema predeterminado que trae una base nueva. Proporcionar los secretos originales por separado: no se incluyen en el respaldo. Verificar primero el hash del manifiesto contra el registro independiente:

```sh
node backend_api/scripts/backup-restore.js --mode restore --directory /var/backups/uam/SNAPSHOT --expected-manifest-sha256 HASH-DEL-REGISTRO-CONFIABLE --compose-file /opt/uam-connect/docker-compose.pilot.yml --env-file /etc/uam-connect/restore.env --confirm-maintenance
```

La configuración de restauración debe apuntar a los destinos nuevos; no reutilizar silenciosamente la URL/bucket del origen. El proceso rechaza alteración de archivos, rutas inseguras, enlaces simbólicos, archivos sin inventario y destinos ocupados; después compara conteos y referencias. Ante fallo deja el destino detenido por consistencia (revisar servicios antes de abrirlo), preserva el origen y requiere corregir o preparar otro destino vacío. No borra automáticamente lo parcialmente restaurado.

Los respaldos contienen datos privados: permisos 0700/0600 son locales y no sustituyen cifrado del disco ni de la copia externa. Antes de transportarlos, cifrarlos con la herramienta institucional aprobada y conservar una copia fuera del VPS con acceso restringido. Las claves deben recuperarse por un canal separado. Practicar la restauración y medir RTO/RPO; un snapshot recién creado no prueba la política diaria.

Se incluyen unidades de ejemplo `infra/systemd/uam-backup.service` y `.timer` (02:00 y 14:00 Managua). Revisar rutas y crear `/etc/uam-connect/backup.env` privado con `BACKUP_ROOT`, `PILOT_COMPOSE_FILE`, `PILOT_ENV_FILE`, configuración DB/Storage y rutas de volumen. Instalar y habilitar en el servidor sólo después de verificar un respaldo y una restauración. Comprobar `last-success.json` y alertar si no hay respaldo verificado en 24h. La instalación del timer y la copia externa siguen pendientes del servidor real.

## CP17: carga

`node backend_api/scripts/load-pilot.js --scenario SCENARIO.json --output RESULTADO-NUEVO.json` usa por defecto 20 sesiones distintas, 180 segundos de calentamiento y 900 de medición. Mezcla 70 % consultas, 20 % detalle y 10 % escrituras válidas. El escenario privado contiene tokens y no debe publicarse ni agregarse al repositorio. Contrato:

```json
{"baseUrl":"https://dominio-del-piloto","version":"revision-probada","users":[{"token":"TOKEN-SINTETICO","queries":[{"path":"/api/participants/jobs?page=1&limit=20","expectedStatus":200}],"details":[{"path":"/api/participants/jobs/ID","expectedStatus":200}],"writes":[{"path":"/api/profile/student","method":"PATCH","body":{"preferredCity":"Managua"},"expectedStatus":200}]}]}
```

Proporcionar `LOAD_DATABASE_URL` de la base sintética para comprobar conteos SQL (1.000 ofertas, 300 cuentas y 3.000 postulaciones); sin comprobación el informe no marca protocolo completo. El script informa p50/p95, estados y errores por operación; los umbrales son consultas ≤2 s, escrituras sin archivos ≤3 s y errores inesperados ≤1 %. Una ejecución abreviada sólo verifica la herramienta. Registrar hardware, revisión, servicios concurrentes y restricciones de datos.

## CP20: disponibilidad

Ejecutar `monitor-pilot.js` desde otro equipo con reloj sincronizado, guardando JSONL en un directorio privado:

```sh
node backend_api/scripts/monitor-pilot.js --url https://dominio-del-piloto/api/ready --output sondeos-NUEVO.jsonl --version REVISION --minutes 10080
```

Sondea cada minuto con timeout de 10 s. Acepta `--maintenance ventanas.json` con períodos anunciados `{start,end}` en ISO 8601. El resumen conserva S, F y U: ausencia de muestra es desconocida, nunca éxito; disponibilidad mínima=S/N y cobertura=(S+F)/N. Para recuperar un resumen tras interrupción: `--summarize sondeos.jsonl`. No marcar siete días hasta completar el intervalo real; cambios de versión requieren una ventana nueva o declarar el alcance.

## Evidencia local

`outputs/cierre_demo_ejecucion/ops-verification.json` registra el simulacro sintético de SQL concurrente, Mailpit y restauración. Las auditorías npm finales se guardan en la misma carpeta. Las pruebas locales no acreditan DNS, certificados públicos, entrega SMTP real, Storage remoto, copia externa, instalación del timer ni medición continua del piloto.


## Resultados y límites de esta ejecución

Consultar `outputs/cierre_demo_ejecucion/CIERRE_IMPLEMENTACION.md` y la matriz CP. La prueba de carga original conserva el error de instrumentación200/201 y tiene un análisis derivado explícito; ambos archivos se mantienen. Para endpoints con más de un estado de éxito permitido puede usarse `expectedStatuses:[200,201]`. Nunca agregar4xx/5xx como éxito de operaciones válidas.
