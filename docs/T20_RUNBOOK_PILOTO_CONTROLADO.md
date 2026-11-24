# UAM Connect — T20: Runbook de Despliegue y Migración para Piloto Controlado

> [!CAUTION]
> **Documento operativo de planificación — NO constituye autorización de despliegue.**
> Ningún comando de este documento fue ejecutado contra servidores ni bases de datos de producción o piloto durante T20. Su ejecución requiere aprobación previa de los pendientes listados en [`T20_PENDIENTES_INSTITUCIONALES.md`](T20_PENDIENTES_INSTITUCIONALES.md).

---

## 1. Propósito, alcance y prerrequisitos

Estandarizar la puesta en marcha controlada de UAM Connect (Backend API PostgreSQL 18 + Worker de notificaciones + `app_web` Next.js participante + `web_admin` Next.js administrativo + cliente Android `app_movil`) protegiendo la integridad del padrón institucional, los datos académicos T03–T09, los documentos privados T11–T12 y la política de correo `@uamv.edu.ni` (Rollback T19).

---

## 2. Aprobaciones formales previas requeridas

Antes de abrir ventana de mantenimiento, deben quedar firmados:
1. Aprobación institucional del texto, versión, correo de contacto, responsable y días de retención de privacidad (`PRIVACY_POLICY_APPROVED=true`).
2. Decisión explícita sobre **T10** (`PRIVATE_PERSONAL_PROFILE_ENABLED=false` recomendado para el piloto inicial mientras no exista aprobación legal, propósitos formalizados ni custodia KMS/Secret Manager).
3. Validación de Registro Académico sobre catálogo de carreras (`AcademicProgram`) y estructura oficial `ACADEMIC_GRADE_SCALES`.
4. Autorización de TI/Infraestructura sobre dominio TLS, registros DNS (`SPF`/`DKIM`/`DMARC`) y bucket privado de documentos.

---

## 3. Verificación pre-vuelo (`Pre-flight`)

1. Confirmar artefactos del release en etiqueta aprobada (sin cambios locales sin revisar).
2. Inspeccionar la existencia de cuentas históricas en la BD objetivo mediante usuario de solo lectura (`backup`/auditoría) antes de aplicar cambios si proviene de una base previa: verificar si existen usuarios `STUDENT`/`ALUMNI` con correo externo al dominio `@uamv.edu.ni` y documentarlos sin borrarlos ni bloquearlos automáticamente.
3. En el host/imagen del API, ejecutar la verificación estructural sin secretos expuestos:
   - `node scripts/pilot-preflight.cjs --profile=pilot` (debe validar `qpdf` disponible en PATH, CORS HTTPS, privacidad aprobada, storage privado y banderas de IA apagadas).

---

## 4. Rotación de secretos y validación anti-SEC-01

1. Generar en gestor de secretos corporativo (nunca en repositorio ni `.env` versionado):
   - `JWT_SECRET` (>= 64 hex aleatorios).
   - `OTP_SECRET` (>= 64 hex aleatorios, **distinto** de `JWT_SECRET`).
   - Credenciales independientes PostgreSQL (`migrator`, `runtime` sin DDL ni lectura de `_prisma_migrations`, `worker`, `backup` de solo lectura).
   - Credenciales nuevas para SMTP institucional, Cloudinary/R2 público y almacenamiento privado (Supabase `service_role` de bucket privado o credenciales R2 dedicadas tras habilitar adaptador documental).
2. Ejecutar verificación local de seguridad para asegurar que ninguna credencial de piloto coincide con secretos históricos retirados: `node scripts/check-sec01-retired-credentials.cjs`.
3. Mantener **`AI_EXTERNAL_ENABLED=false`**, **`AI_MATCH_ENABLED=false`** y **`ACADEMIC_SCHEDULE_AI_ENABLED=false`**.

---

## 5. Respaldo previo obligatorio y prueba de restauración aislada

1. Ejecutar respaldo completo de la base actual y de objetos antes de tocar el esquema usando `node scripts/backup-restore.js backup` (formato personalizado PostgreSQL `PGDMP` + manifiesto SHA-256).
2. Verificar integridad del respaldo restaurándolo **primero en una base temporal aislada** (`restore` hacia base vacía de ensayo), validando:
   - Existencia íntegra de tablas y restricciones FK (`_prisma_migrations`, `User`, `InstitutionalRecord`, `AcademicEnrollment`, `Application`, `InternshipPlacement`).
   - Recuento de registros críticos previo a la ventana.
3. Conservar el artefacto de respaldo y su SHA-256 en repositorio de backups cifrado y separado del host de aplicación.

---

## 6. Despliegue de las 35 migraciones Prisma (`migrator`)

1. Detener temporalmente procesos de escritura (`backend` y `worker`) o activar ventana de mantenimiento controlada en el proxy inverso.
2. Con el rol **`migrator`** exclusivamente, ejecutar una sola vez:
   ```bash
   npx prisma migrate deploy
   ```
3. Verificar inmediatamente que el comando concluya con código `0` y que una segunda invocación de `prisma migrate status` reporte cero migraciones pendientes (`35` aplicadas).

---

## 7. Validaciones SQL de integridad post-migración

Con usuario de lectura controlada, confirmar tras `migrate deploy`:
1. Existencia de las 35 migraciones en `_prisma_migrations` sin registros `rolled_back` ni `finished_at IS NULL`.
2. Permisos mínimos activos sobre tablas recientes (`AcademicProgram`, `AcademicEnrollment`, `AcademicEnrollmentObservation`, `AcademicGradeConsent`, `ParticipantWeeklySchedule`, `AcademicScheduleDocument`, `CompanyOperationEvent`, `CompanyIdentityChange`, `InternshipPlacement`, `InternshipEmploymentRevision`):
   - `runtime` puede hacer `SELECT/INSERT/UPDATE/DELETE` según corresponda, **no** puede ejecutar `CREATE TABLE` ni leer `_prisma_migrations`.
   - `backup` solo tiene transacción de solo lectura.
3. Integridad referencial y ausencia de huérfanos críticos (`StudentProfile` sin `User`, `Application` sin `Job`, `CompanyProfile` sin `User`).

---

## 8. Configuración y verificación de proveedores externos

1. **Almacenamiento privado (`CV_STORAGE_DRIVER`):**
   - Si se usa Supabase inicialmente: confirmar `CV_STORAGE_DRIVER=supabase`, `PDF_VALIDATION_MODE=qpdf`, ejecutar `verifyPrivateBucket()` para comprobar que el bucket **no** es público.
   - Si se adopta Cloudflare R2 para documentos tras implementar el adaptador diseñado en T20: verificar `public access = disabled`, reglas S3 privadas y clave separada del bucket público de logos/galería.
2. **SMTP institucional:** Ejecutar `node scripts/verify-mail.cjs` hacia una casilla controlada de TI UAM verificando recepción efectiva, firmas `SPF`/`DKIM`/`DMARC=PASS` y ausencia de adjuntos binarios prohibidos.
3. **Proxy TLS y servicios Docker:** Actualizar [`docker-compose.pilot.yml`](../docker-compose.pilot.yml) e `infra/Caddyfile` para servir `app_web` Next.js (junto a redirecciones M07, `web_admin` y `backend`) y pasar explícitamente las variables `PARTICIPANT_CIF_LOGIN=true`, `ACADEMIC_ENROLLMENTS_ENABLED=true`, `ACADEMIC_GRADES_ENABLED=true`, `ACADEMIC_GRADE_SCALES`, `INTERNSHIP_*`.

---

## 9. Arranque controlado de servicios y smoke checks

1. Iniciar en orden: `backend` (usuario `runtime`) -> esperar `GET /api/ready` (`200 OK`) -> iniciar `worker` (`WORKER_HEARTBEAT_PATH`) -> validar `node scripts/check-worker-health.js` -> iniciar `app_web` y `web_admin` -> abrir tráfico HTTPS en Caddy.
2. Ejecutar pruebas de humo sintéticas (eliminando o marcando registros de prueba antes de abrir a usuarios reales):
   - `GET /api/health` (`200`) y `GET /api/ready` (`200`).
   - Rechazo esperado de alta `STUDENT`/`ALUMNI` con `@gmail.com` (`400` `"Debes utilizar tu correo institucional @uamv.edu.ni"`).
   - Alta y login por CIF de usuario de prueba `@uamv.edu.ni` + descarga privada de CV de prueba (`X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store`).
   - Consulta de `/admin/reports?section=internships` en `web_admin`.

---

## 10. Monitoreo intensivo en primeras 24–72 horas

Vigilar de forma continua:
- Códigos `5xx` en API, `app_web` o `web_admin`.
- Latencia y estado `200` de `/api/ready` cada 15s y frescura de `check-worker-health.js` cada 30s.
- Tasa de fallo en tabla `NotificationOutbox` (reintentos >= 3) y rebotes SMTP hacia `@uamv.edu.ni`.
- Logs de acceso/proxy verificando que ningún endpoint sensible exponga tokens, cuerpos `/personal-information` ni claves.

---

## 11. Criterios objetivos de aborto inmediato

Detener o cerrar la ventana del piloto y pasar a modo mantenimiento si ocurre cualquiera de las siguientes condiciones:
1. Falla en `prisma migrate deploy` o inconsistencia FK detectada en el paso 7.
2. Bucket privado accesible sin token válido de aplicación (`403`/`401` esperado; `200` público = aborto inmediato).
3. Fuga de datos personales privados (T10) o descarga cruzada no autorizada de CV entre usuarios/empresas (IDOR).
4. Fallo generalizado de entrega de OTPs SMTP (> 10% fallos sostenidos) que impida verificación y recuperación.
5. Errores `5xx` persistentes (> 2% de solicitudes) o caída de `ready`/worker no recuperable en < 5 minutos.

---

## 12. Diferenciación crítica: Rollback de aplicación vs Restauración de base de datos

> [!WARNING]
> **Nunca confundir rollback de contenedores con rollback de esquema SQL:**
> Las migraciones Prisma (`#1`–`#35`) son mayormente aditivas, pero algunas incluyen restricciones `NOT NULL`, índices únicos y claves foráneas validadas.

- **Rollback de aplicación (código/banderas, sin revertir esquema):** Aplicable ante defectos de UI o configuración en `app_web`, `web_admin`, `backend` o banderas (`PARTICIPANT_CIF_LOGIN`, `ACADEMIC_*`, `INTERNSHIP_*`, `PRIVATE_PERSONAL_PROFILE_ENABLED`). Se revierten imágenes/contenedores a la etiqueta compatible anterior o se apaga la bandera afectada sin borrar datos nuevos transaccionales.
- **Restauración de base de datos (último recurso destructivo de ventana):** Aplicable **únicamente** si una migración corrupta o un defecto de datos alteró integridad en BD durante la ventana. Exige: (1) bloquear todo tráfico en Caddy y detener `backend`/`worker`, (2) restaurar desde el respaldo `PGDMP` verificado del paso 5 sobre una BD nueva o limpia tras validar `expected-manifest-sha256`, (3) alinear la versión del código con el estado del respaldo, advirtiendo pérdida de transacciones ocurridas entre el respaldo y el incidente.

---

## 13. Cierre administrativo del padrón e inventario inicial de piloto

Una vez operativo y estable el entorno:
1. Cargar el padrón institucional oficial aprobado por Registro Académico en formato XLSX (`Padron` + `Matriculas`) desde `web_admin`.
2. Revisar en `/dashboard/usuarios` los contadores `enrollmentCount`, `pendingReconciliation` e indicadores `institutionalMatch` antes de habilitar convocatorias abiertas.
3. Confirmar publicación de vacantes/pasantías piloto con clasificación `CURRICULAR` o `NON_CURRICULAR` explícita (`T07`).

---

## 14. Pruebas de validación en dispositivo móvil y navegadores finales (si aplica antes de apertura)

1. Generar build release firmado de Android (`app_movil`) apuntando al dominio HTTPS del piloto (`--dart-define=API_BASE_URL=...` y `--dart-define=PARTICIPANT_CIF_LOGIN=true`) y validar flujos completos en **al menos un teléfono Android físico** (registro `@uamv.edu.ni`, OTP, login CIF, PDF CV y notificaciones).
2. Completar verificación visual y de accesibilidad (`NVDA` + `200%` en `Firefox` y `WebKit`/Safari) sobre `app_web` y `web_admin`.

---

## 15. Criterios de aceptación final del piloto (`Sign-off`)

El piloto queda formalmente habilitado tras registrar acta con responsable técnico, Registro Académico y Seguridad TI confirmando:
- [ ] Todas las condiciones `P0` y `P1` cerradas y verificadas en ambiente destino.
- [ ] Respaldo `PGDMP` + SHA-256 archivado y prueba de restauración verificada.
- [ ] `35` migraciones aplicadas y roles de privilegios mínimos validados.
- [ ] Correo SMTP OTP validado (`SPF`/`DKIM`/`DMARC`) y bucket privado verificado con `qpdf`.
- [ ] Smoke checks y prueba en dispositivo Android físico aprobados.
