# UAM Connect: contrato operativo verificado — piloto

Actualizado25/10/2026. La fuente ejecutable sigue siendo `prisma/schema.prisma`, las rutas y los consumidores. Todas las respuestas JSON usan `{success,data,message}`; los códigos de negocio se devuelven en `code` al nivel superior.401 exige volver a ingresar;403 puede indicar permisos, cambio de contraseña obligatorio o falta de habilitación;503 nunca equivale a éxito.

## Identidad y consentimiento

- `POST /api/auth/institutional-check` `{cif}`: `{eligible,academicStatus,mayRequestAlumniReview}`. Sin correo, nombre ni otros datos de la persona. Falta de Excel o archivo alterado:503.
- `POST /api/auth/register/student`: `{cif,email,password,firstName,lastName,major,role:'STUDENT'|'ALUMNI',gender?,graduationYear?,consentAccepted:true,consentVersion:'pilot-2026-10-24'}`. Devuelve201 `{userId,role,approvalStatus:'PENDING',emailVerified:false,canApply:false,verificationRequestId,requiresEmailVerification:true}`.
- STUDENT requiere CIF activo, condición y correo coincidentes con el Excel. ALUMNI ausente puede solicitar revisión excepcional; no se inventa una fila institucional. Confirmar correo no implica aprobación de egresado ni revierte un rechazo.
- `POST /api/auth/email-verification/confirm` `{requestId,code}`: `{verified,emailVerified,approvalStatus,canApply}`.
- `POST /api/auth/email-verification/request` `{requestId}`: nuevo código para la misma solicitud. Intervalo60s,3envíos/h,5intentos,15min de caducidad y un solo uso.
- `GET /api/auth/privacy-policy`: `{version,url,purpose,retention}`. Los responsables, contacto y conservación institucional definitivos siguen pendientes; el aviso actual autoriza sólo preparación con datos sintéticos.
- `POST /api/auth/register/company` incluye datos empresariales, dirección específica y los mismos campos de consentimiento. EstadoPENDING; no recibe acceso de negocio antes de aprobar y cambiar contraseña.
- `POST /api/auth/login` `{email,password}`: `{token,user,requiresEmailVerification?,verificationRequestId?}`. User incluye `role,approvalStatus,verified,emailVerified,canApply`; `data.mustChangePassword` indica el cambio inicial.
- `GET /api/auth/me`: sesión validada contra rol y `authVersion` actuales. El panel exigeADMIN y no confía exclusivamente en almacenamiento del navegador.
- `PATCH /api/auth/change-password` `{newPassword}` para cambio inicial; `PATCH /api/auth/update-password` `{currentPassword,newPassword}`. Ambos revocan sesiones anteriores; volver a iniciar sesión.
- `POST /api/auth/forgot-password` `{email}`:200genérico para cuentas existentes/ausentes, sin acreditar entrega. Un fallo de infraestructura puede dar503/500.
- `POST /api/auth/verify-otp` `{email,otp}` y `POST /api/auth/reset-password` `{email,token,newPassword}`. OTP nunca se busca globalmente sin correo. Contraseña8–128caracteres, mayúscula, número y símbolo.

## Excel institucional: fuente directa

`POST /api/admin/institutional-records/import` es multipart con `file`XLSX. Debe contener la hoja `Padron`, CIF textual8dígitos y encabezados validados por el parser. No admite importaciónJSON ni copia de filas a PostgreSQL. Límite5MB/5000filas; duplicados/fórmulas/lotes inválidos no sustituyen el activo.

Respuesta: `{sourceVersionId,sha256,recordCount,activeStudents,activeAlumni,rejected}`. El archivo queda privado e inmutable por huella. PostgreSQL conserva versiones, responsable, fecha y puntero activo.

`GET /api/admin/institutional-records?page&limit&academicStatus&search`: `{records,pagination,source}`. Los identificadores de fila combinan versión y CIF; no son cuentas. Un error de fuente debe mostrarse como error.

`GET /api/admin/participants?role&approvalStatus&search` devuelve un **array** de usuarios con `studentProfile` anidado, `emailVerified` e `institutionalMatch`. El cliente aplana para presentarlo.

`PATCH /api/admin/students/:userId/verify` `{verificationResult:'VERIFIED'|'REJECTED',reason}`. No omite la prueba de correo.

`PATCH /api/admin/alumni/:userId/decision` `{status:'APPROVED'|'REJECTED',reason?,evidenceReference?}`. Excepción sin coincidencia: sólo individual, correo confirmado, motivo y evidencia institucional. `POST /api/admin/alumni/batch-approve` `{userIds,status,reason}`: atómico; no acepta excepciones ausentes. Repetir decisión final:409.

## Vacantes y postulaciones

EstadosJob: `DRAFT,PENDING_APPROVAL,OPEN,PAUSED,CLOSED,ARCHIVED,REJECTED`. Tipo: `VACANCY|INTERNSHIP`; modalidad: `ON_SITE|HYBRID|REMOTE`.

Empresa: `POST /api/company/jobs/drafts`, `POST /jobs/:id/submit`, `POST /jobs/:id/revise`, `POST /jobs/:id/discard-revision`, `PATCH /jobs/:id/status`. Hay aliases heredadas de publicación, pero comparten invariantes. En revisión no se edita. Propietario estable tras primera publicación. Sólo se elimina borrador sin historia.

Envío requiere título, descripción, carreras objetivo, modalidad/ubicación cuando corresponda, horario, contacto, beneficios/condiciones, tipo y capacidades válidas. Fecha límite opcional futura. `GET /api/admin/jobs/pending` agrega `reviewRequestEventId`. La decisión `PATCH /api/admin/jobs/:jobId/status` exige `{status,reviewRequestEventId,reason?}` y crea la versión desde la copia enviada, no desde un borrador posterior. Los cupos de selección proceden de la versión publicada.

Participante: `GET /api/participants/jobs?page&limit&search&career&modality&opportunityType` y `GET /jobs/:id` presentan versión publicada. No hay puntuación de personas ni radar.

`POST /api/participants/jobs/:jobId/apply` exige `jobVersionId`UUID, `idempotencyId`UUID y **una sola** fuente de CV: `cvDocumentId`propio o PDF multipart `cv`. La clave identifica versión y contenido del intento; reutilizar con contenido diferente:409. Ya postulado o retirado:409, incluso después de publicar otra versión. El servidor conserva el resultado para reconciliar antes de limpiar archivos.

- `GET /api/participants/application-attempts/:uuid?jobId=...`: `{state:'PENDING'|'UNKNOWN'|'FAILED'|'SUCCEEDED',applicationId?,errorCode?}`. UNKNOWN no demuestra ausencia.
- `POST /api/participants/application-attempts/:uuid/reconcile` `{jobId,jobVersionId:versionOriginal}`: resolución explícita bajo candado. ConfirmaSUCCEEDED o cancela conFAILED y tombstone que impide POST tardío. El cliente conserva UUID hasta respuesta definitiva; no crea otra postulación automáticamente.
- EstadosApplication: `PENDING→REVIEWING→ACCEPTED|REJECTED`; participante `PENDING→WITHDRAWN` con confirmación permanente. Finales no se reabren; no hayINTERVIEW.
- `PATCH /api/company/applications/:id/status` `{status}` sólo propietario. Cupos y transiciones se comprueban después del candado.
- `PATCH /api/participants/applications/:id/cv` multipartPDF y `PATCH /applications/:id/withdraw` `{confirmPermanentWithdrawal:true}` sóloPENDING.
- Historial: `GET /api/participants/applications/:id/history` o `/api/company/applications/:id/history`; documentos `.../:id/documents/:documentId`. ADMIN también puede consultar por `/api/applications`. Incluye `{applicationId,jobVersion,events,documents}`; eventos con actor/fecha/estado/CV y referencias inmutables. Acceso ajeno:404/403.
- CV actual: `PATCH /api/profile/student/cv` multipartPDF, independiente de documentos aplicados. Máximo5MB, validación estructuralqpdf en producción y Storage privado. Las URL firmadas o claves no son autorización.

## Avisos, informes y operación

Bandeja `GET /api/notifications` sóloIN_APP del titular. Los mensajesEMAIL y su payload cifrado no se devuelven al usuario. Outbox transaccional; trabajador independiente, lease, reintentos y estadoBLOCKED si falta SMTP. La respuesta de negocio indica correo en cola, no enviado/entregado. SMTP es entrega al menos una vez.

`GET /api/admin/reports?startDate&endDate&career&modality&opportunityType` devuelve los seis grupos al nivel superior: `publishedOpportunities,applications,opportunitiesByCareer,companyActivity,selectedParticipants,responseTimes`, además de `timezone,generatedAt,filters`. No existe envoltorio`groups`. FechasYYYY-MM-DD, Managua. `GET /reports/export?format=xlsx|pdf` recibe los mismos filtros y conserva todas las filas y cifras; PDFpaginado. Selección en plataforma no equivale a contratación.

`GET /api/admin/audit-logs?eventType&entity`: array de registros reales con actor y metadatos. `GET|PUT /api/admin/settings` usa la configuración real. Errores no generan datos de respaldo ficticios.

`GET /api/health`: proceso vivo. `GET /api/ready`: PostgreSQL disponible; caída/timeout503. HTTPS por Caddy en el despliegue; no se ha contratado ni publicado servidor. IA externa deshabilitada en este piloto; dos ayudas locales, orientativas y sin decisiones automáticas. Datos autenticados sin caché.

Operación, bootstrap, respaldo y límites de validación: `OPERACION_PILOTO.md`, `LEGACY_CV_BACKFILL.md` y `outputs/cierre_demo_ejecucion/CIERRE_IMPLEMENTACION.md`.
