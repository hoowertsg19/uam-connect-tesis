# T10 · Información personal privada

**Mi perfil → Información personal** permite a estudiantes y egresados consultar, corregir y retirar datos privados. El registro inicial de Flutter y Next.js también ofrece las opciones de etnicidad y discapacidad cuando el almacenamiento cifrado está disponible. La cuenta, el CIF, el padrón, la formación académica y la ubicación preferida para trabajar conservan sus contratos.

## Contrato y validaciones

| Campo | Regla |
| --- | --- |
| `identityNumber` | Cédula opcional como texto, de 3 a 40 caracteres una vez retirados los espacios exteriores. Acepta letras ASCII, dígitos, espacios, punto, guion y barra. Conserva ceros iniciales. La API no presupone un formato nicaragüense. |
| `originCountry` | País de procedencia opcional, declarado con código ISO 3166-1 alfa-2. |
| `nationality` | Nacionalidad opcional declarada de forma independiente, con código ISO 3166-1 alfa-2. La selección es una declaración de la persona, sin verificación documental en T10. |
| `passportNumber` | Texto con la misma validación básica de documentos. Se exige al guardar una nacionalidad distinta de `NI`. Un cambio a `NI` o a nacionalidad sin indicar requiere retirar el pasaporte en la misma actualización. El país de procedencia no interviene en esta regla. |
| `departmentCode` y `municipalityCode` | Opcionales para procedencia `NI`. El municipio requiere su departamento o región oficial. Se conservan los códigos como texto. Los cambios incompatibles requieren retirar o sustituir los valores explícitamente. |
| `maritalStatus` | Opcional. Usa las opciones que envía el catálogo de la API. |
| `ethnicity` y `disability` | `null` significa sin respuesta. `{ "state": "DECLINED" }` registra «Prefiero no declarar». `{ "state": "DECLARED", "value": "…" }` requiere una finalidad configurada para ese campo y texto de hasta 120 caracteres. |

El catálogo nicaragüense conserva códigos de los 15 departamentos, dos regiones autónomas y 153 municipios publicados por [INIDE, Compendio de Estadísticas Vitales 2022–2023, pp. 195–197](https://www.inide.gob.ni/docs/compendio/compendio22_23/Compendio_Estadisticas_Vitales_2022_2023.pdf). Los países y territorios usan los códigos [ISO 3166-1](https://www.iso.org/iso-3166-country-codes.html), con la columna alfa-2 de [Naciones Unidas M49](https://unstats.un.org/unsd/methodology/m49/overview/) y `TW` conforme a ISO.

| Método y ruta | Permiso y respuesta |
| --- | --- |
| `GET /api/auth/register/student/personal-information` | Público. Devuelve `{ enabled: false }` si falta la configuración o la tabla. Cuando está habilitado devuelve `{ enabled: true, purposes: { ethnicity, disability } }`. Cada finalidad es texto aprobado o `null`. |
| `POST /api/auth/register/student` | Conserva el contrato de alta. Admite `personalInformation` opcional con solo `ethnicity` y `disability`. Ausencia y `null` omiten el campo. Devuelve `personalInformationStatus` como `SAVED` o `DEFERRED` si se envió alguna respuesta. |
| `GET /api/profile/student/personal-information` | Titular estudiante o egresado. Devuelve `enabled`, revisión, valores, finalidades y catálogos. Una cuenta anterior devuelve revisión cero y campos vacíos. |
| `PATCH /api/profile/student/personal-information` | Titular autenticado. Recibe `{ revision, changes }` y devuelve `{ revision, values }`. Los campos omitidos se conservan. `null` retira el dato. `400` indica datos incompatibles y `409` exige volver a consultar ante una revisión posterior. |
| `GET /api/admin/workspace/participants/:id/personal-information/availability` | Administrador. Indica si el operador puede abrir el apartado privado. |
| `GET /api/admin/workspace/participants/:id/personal-information` | Administrador activo expresamente autorizado. Devuelve país, nacionalidad declarada, departamento y municipio. Etnicidad y discapacidad se omiten de la respuesta administrativa cuando falta su finalidad. Para mostrar una respuesta de esos campos, se requiere correo verificado. |

Las respuestas se sirven con `Cache-Control: private, no-store`. El GET habitual del perfil anuncia la capacidad si la configuración está activa. La consulta administrativa se abre desde el expediente existente, bajo demanda. La bitácora registra actor, cuenta consultada y acción, sin copiar los valores. Las proyecciones generales, empresariales y los reportes conservan sus contratos.

El alta cifra las respuestas que acepta en la misma transacción que crea el perfil. Si el almacenamiento falta, el alta continúa y el participante puede completarlas desde su perfil tras iniciar sesión, cuando esté disponible. Si falta únicamente una finalidad, la declaración de ese campo queda diferida y se conserva una negativa explícita que sí pueda guardarse. Las aplicaciones mantienen las respuestas solo en memoria durante la edición y el envío. El servidor devuelve el estado del guardado sin incluir las respuestas en el intercambio de registro ni en el flujo OTP. El acceso administrativo desde el expediente registra `READ_PERSONAL_INFORMATION`.

## Protección y activación

- La migración aditiva `20261120040000_t10_private_personal_profile` crea `StudentPersonalInformation`, con relación uno a uno a `StudentProfile.userId`. La fila guarda revisión, fecha de actualización y un sobre binario AES-256-GCM. Cada escritura usa un nonce nuevo y autentica la cuenta y la revisión como datos asociados.
- La API bloquea el perfil padre durante la transacción, valida la revisión, conserva los campos omitidos y registra la modificación en la misma transacción. También serializa dos intentos de crear el primer registro.
- Activar `PRIVATE_PERSONAL_PROFILE_ENABLED` solo con la migración aplicada y un secreto independiente `PRIVATE_PERSONAL_PROFILE_KEY` de 32 bytes aleatorios, codificado en Base64. Gestionar la clave con el almacén de secretos y el procedimiento de recuperación del entorno. Sin una clave válida, la función permanece desactivada. Una sustitución de clave exige recifrar los registros existentes mediante un procedimiento controlado antes del cambio.
- Configurar en `PRIVATE_PERSONAL_PROFILE_ADMIN_READERS` únicamente los IDs de administradores activos designados para consultar procedencia, etnicidad y discapacidad. La lista vacía no otorga acceso.
- Cada texto `PRIVATE_PERSONAL_PROFILE_ETHNICITY_PURPOSE` y `PRIVATE_PERSONAL_PROFILE_DISABILITY_PURPOSE` requiere aprobación institucional antes de habilitar la declaración. La falta de una finalidad suspende la consulta administrativa del campo. El titular conserva la consulta y retirada de sus valores y la opción de no declarar.

Ejemplo sintético de actualización de una cuenta nueva.

```json
{
  "revision": 0,
  "changes": {
    "identityNumber": "0001-QA",
    "originCountry": "NI",
    "departmentCode": "55",
    "municipalityCode": "5522",
    "nationality": "CR",
    "passportNumber": "000-QA-PASS",
    "ethnicity": { "state": "DECLINED" }
  }
}
```

## Prueba focalizada

La integración HTTP requiere PostgreSQL 18 desechable en loopback, puerto distinto de 5432, una base `uam_t10_<8 hex>` y el usuario de pruebas no superusuario `t10_owner`. Aplicar las 30 migraciones anteriores, guardar el perfil sintético `historical-t10` con CIF `00100001` y aplicar T10. Definir `RUN_T10_DATABASE_TESTS=1`, `T10_TEST_DATABASE_URL` y `T10_TEST_ROSTER_DIR` en el entorno desechable. Desde `backend_api` ejecutar `node --test tests/private_personal_profile_postgres.test.js`. Las pruebas usan claves generadas para la ejecución y un padrón exclusivamente sintético.

## Custodia de la clave y simulacro T10.1

1. En el gestor institucional de secretos, generar **32 bytes con un generador criptográfico**, registrar su Base64 como valor de `PRIVATE_PERSONAL_PROFILE_KEY` y conservar el identificador y la versión del secreto. Usar una clave independiente por entorno y mantener separadas las claves de sesión y OTP.
2. Configurar la identidad del servicio para leer esa versión e inyectarla al proceso del backend. Restringir el acceso a las identidades autorizadas y registrar las operaciones del gestor. Introducir el valor directamente en el gestor o mediante su API segura. Mantenerlo fuera de Git, terminal, argumentos, transcripciones y archivos `.env` de trabajo. Servir el registro por HTTPS en el entorno autorizado y excluir los cuerpos de sus solicitudes de los registros y las trazas del proxy.
3. Proteger y respaldar el secreto mediante el mecanismo cifrado de exportación o replicación del gestor. Custodiar el mecanismo de recuperación en un límite independiente del respaldo PostgreSQL y registrar qué versión abre cada conjunto de datos. Mantener una copia cifrada recuperable fuera del servidor de origen.
4. En un entorno aislado, restaurar los datos cifrados y la **misma versión** del secreto. Inyectarla al nuevo proceso sin mostrar su valor. Verificar mediante la API que el titular puede leer una respuesta de prueba, que una clave ajena falla y que la auditoría conserva solo acciones e identificadores.
5. Validar la recuperación antes de activar la captura. Si se pierde la clave, recuperar su versión exacta antes de habilitar el perfil. Una rotación requiere recifrar de forma controlada los sobres existentes y verificar la lectura antes de retirar la versión previa.

El simulacro automatizado usa PostgreSQL 18 desechable con las 31 migraciones, una base vacía `uam_t101_<8 hex>`, un propietario no superusuario `t101_owner` y un puerto loopback distinto de 5432. Definir `RUN_T101_DATABASE_TESTS=1`, `T101_TEST_DATABASE_URL` y `T101_TEST_ROSTER_DIR` en el entorno aislado. Ejecutar desde `backend_api` `node --test tests/registration_personal_profile_postgres.test.js`. La prueba genera claves sintéticas dentro del proceso, guarda únicamente un sobre de respaldo cifrado, elimina la configuración activa, recupera la clave del sobre y revalida la lectura en PostgreSQL. El simulacro se realiza con un envoltorio de prueba y deja la integración con el gestor institucional para el entorno autorizado.
