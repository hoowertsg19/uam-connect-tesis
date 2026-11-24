# PostgreSQL local con credenciales DPAPI

El perfil local de Windows, cuando está activo, se carga desde `%LOCALAPPDATA%\UAMConnect\postgres-local.json`. El perfil contiene rutas de herramientas y del depósito protegido. Las contraseñas se leen desde DPAPI con la cuenta de Windows que creó el depósito y se usan en memoria. La conexión anterior de `backend_api/.env` se conserva para recuperación.

Desde `backend_api`, ejecuta estos comandos en terminales separadas según corresponda.

| Proceso | Comando | Rol PostgreSQL |
| --- | --- | --- |
| API de desarrollo | `npm run dev` | `uam_connect_runtime` |
| Worker | `npm run notification:worker` | `uam_connect_worker` |
| Estado de migraciones | `npm exec -- prisma migrate status` | `uam_connect_migrator` |
| Verificar el respaldo Custom en memoria | `npm run postgres:backup -- --check` | `uam_connect_backup` |
| Generar un respaldo portátil cifrado | `npm run postgres:backup` | `uam_connect_backup` |

El perfil se aplica a la base local `bolsa_trabajo` en el puerto `5432`. El worker usa el correo y push configurados localmente cuando se inicia para operación normal. Las pruebas se ejecutan con datos sintéticos y transportes simulados. Desde `app_movil`, ejecuta `flutter run -d <deviceId>`. Si el dispositivo necesita una dirección explícita de la API, añade `--dart-define=API_BASE_URL=http://<IP-local-del-PC>:5000/api/`.

## Respaldo y recuperación

- Para crear un respaldo, introduce y confirma la contraseña portátil en la entrada oculta de la terminal. El comando escribe el archivo cifrado y `recover.cjs` en una carpeta protegida fuera de Git. Conserva la contraseña en tu gestor y guarda una copia del respaldo en una ubicación bajo tu control.
- Para validar el archivo en otro equipo, ejecuta `node recover.cjs database.pgcustom.scrypt-gcm --verify` con un `pg_restore` compatible en el PATH o en `PG_RESTORE_BIN`. Para restaurar, crea una instancia y una base aisladas con nombre `uam_restore_<nombre>`, configura la conexión de esa instancia y ejecuta `node recover.cjs database.pgcustom.scrypt-gcm --restore uam_restore_<nombre>`. Usa una contraseña PostgreSQL mediante el mecanismo local de autenticación de `pg_restore`.
- Para revertir la selección de roles, detén la API y el worker, conserva el perfil local renombrándolo a `postgres-local.disabled.json` y vuelve a arrancar con los comandos habituales. Comprueba `/api/ready`. La recuperación usa la conexión anterior de `.env` y requiere autorización para cualquier cambio posterior de `LOGIN`.

## Pendientes de M05.3

1. Coordinar la rotación de `postgres` con SistemaPOS, los responsables de `laventecita` y `sgap`, y pgAdmin.
2. Verificar el estado de las demás credenciales potencialmente expuestas y rotar las que correspondan.
3. Aprobar la propiedad de los objetos exactos que deba alterar la siguiente migración. `migrate status` funciona con el rol independiente. El paso de DDL sobre objetos existentes requiere evaluar su propiedad.
4. Verificar la recuperación de las imágenes antes de retirar Cloudinary.
5. Confirmar los avatares con una cuenta de pruebas en Android físico.
