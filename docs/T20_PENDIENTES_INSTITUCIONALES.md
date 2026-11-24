# UAM Connect — T20: Pendientes Institucionales, Seguridad y Dependencias Externas

**Propósito:** Lista única, deduplicada y accionable de decisiones institucionales UAM y dependencias técnicas externas detectadas en `T01`–`T20` que condicionan el paso a piloto real (**veredicto `GO CONDICIONAL`**).

---

## 1. Decisiones institucionales de la Universidad (UAM)

| ID | Área | Decisión requerida | Impacto técnico en el código actual | Prioridad |
| :--- | :--- | :--- | :--- | :---: |
| **UAM-01** | Legal / Privacidad (`privacyPolicy.js`) | Aprobar formalmente aviso de privacidad, versión (`PRIVACY_POLICY_VERSION`), correo de contacto, responsable institucional y días de retención | Sin `PRIVACY_POLICY_APPROVED=true` y metadatos completos, `/api/auth/register/*` responde `503 PRIVACY_NOT_READY` | **P0** |
| **UAM-02** | Datos personales privados **T10 / T10.1** | Definir base legal/consentimiento específico, propósitos obligatorios (`ETHNICITY`, `DISABILITY`), lista nominal de `ADMIN` lectores autorizados (`PRIVATE_PERSONAL_PROFILE_ADMIN_READERS`), política de retención/respaldos y autorización para custodia de `PRIVATE_PERSONAL_PROFILE_KEY` en gestor de secretos/KMS | `PRIVATE_PERSONAL_PROFILE_ENABLED` debe permanecer **`false`** hasta contar con aprobación escrita; si permanece deshabilitada, los datos sensibles opcionales no se recogen | **P0** |
| **UAM-03** | Registro Académico (**T03 / T05 / T06**) | Confirmar catálogo oficial de códigos y nombres de carreras (`AcademicProgram`), vocabulario definitivo de estados académicos (actualmente `ACTIVE`, `ALUMNI`, `GRADUATED`, `INACTIVE`), escalas y vigencias de promedios (`ACADEMIC_GRADE_SCALES`, p. ej. `0–100`), y reglas de reconciliación para expedientes previos sin `programCode` | Necesario antes de importar el padrón oficial en producción y habilitar consulta de promedios en postulaciones | **P1** |
| **UAM-04** | Pasantías e Historial (**T01 / T07 / T08**) | Definir autoridad institucional autorizada para cancelar pasantías iniciadas (`ADMIN` vs coordinación académica) y protocolo operativo ante empresas suspendidas con pasantes activos; revisar si la BD objetivo contiene cuentas previas con correo externo al `@uamv.edu.ni` para planificar su regularización administrativa consensuada | Las cuentas externas históricas no se eliminan ni bloquean automáticamente (política Rollback T19); cancelaciones quedan controladas por rol administrativo con motivo obligatorio | **P1** |
| **UAM-05** | Inteligencia Artificial (**T13 Gemini**) | Decidir si se autoriza o rechaza institucionalmente el envío de PDFs de horario de clases a API externa de Gemini bajo acuerdos de privacidad | Mantenida en **Safe-Off (`false`)** por defecto en producción (`src/index.js` impide activar `AI_EXTERNAL_ENABLED=true` en `NODE_ENV=production`) | **P2** *(no bloquea piloto inicial)* |

---

## 2. Dependencias de infraestructura, almacenamiento y seguridad externa

| ID | Área | Requisito pendiente fuera del repositorio | Responsable / Acción concreta | Prioridad |
| :--- | :--- | :--- | :--- | :---: |
| **INF-01** | Secretos **`SEC-01`** | Generar e inyectar secretos exclusivos de piloto (`JWT_SECRET`, `OTP_SECRET`, claves PostgreSQL por rol, SMTP, Supabase/R2, Cloudinary/R2, FCM) y validar con `check-sec01-retired-credentials.cjs` que no reutilizan credenciales retiradas | Infraestructura / Seguridad TI (las llaves reales de servicios externos no pueden comprobarse desde el repositorio local) | **P0** |
| **INF-02** | Almacenamiento privado de PDFs (**T11 / T12**) y **`qpdf`** | Definir si el piloto arranca con `CV_STORAGE_DRIVER=supabase` (bucket `private-cvs` verificado como privado) o implementar el adaptador **Cloudflare R2 documental** (`uam-connect-private/documents/{cvs,schedules,rosters}/...`) diseñado en T20; asegurar disponibilidad de `qpdf` en el entorno Linux/Docker de ejecución (ya presente en `backend_api/Dockerfile`, ausente en Windows dev) | Infraestructura / Ingeniería Backend | **P0** |
| **INF-03** | Correo institucional (`SMTP`) | Proveer servidor SMTP institucional o autorizado con registros DNS **`SPF`**, **`DKIM`** y **`DMARC`** válidos para envío de OTPs (`@uamv.edu.ni`) y notificaciones transaccionales, ejecutando `scripts/verify-mail.cjs` en ventana controlada | Infraestructura TI UAM | **P1** |
| **INF-04** | Orquestación Piloto **`app_web` + Banderas** | Actualizar [`docker-compose.pilot.yml`](../docker-compose.pilot.yml) y `infra/Caddyfile` para construir/exponer `app_web` Next.js (M07) en reemplazo/integración sobre la referencia actual `./app_movil/build/web` y declarar las banderas explícitas `PARTICIPANT_CIF_LOGIN`, `ACADEMIC_ENROLLMENTS_ENABLED`, `ACADEMIC_GRADES_ENABLED`, `ACADEMIC_GRADE_SCALES`, `INTERNSHIP_*` | DevOps / Release Engineering antes del despliegue piloto | **P1** |
| **INF-05** | Dominio TLS, Proxy y Respaldos | Provisionar dominio HTTPS real (`CORS_ORIGIN` / `FRONTEND_URL`), reglas en proxy para omitir cuerpos de `/personal-information` y adjuntos/tokens en logs, y cron cifrado de `scripts/backup-restore.js` | Infraestructura TI UAM | **P1** |

---

## 3. Verificaciones manuales y de compatibilidad pendientes antes de apertura general

| ID | Área | Pendiente de QA | Evidencia actual en T20 vs brecha | Prioridad |
| :--- | :--- | :--- | :--- | :---: |
| **QA-01** | Android físico (`app_movil`) | Prueba integral en teléfono Android físico real (red Wi-Fi/datos reales, selector de archivos PDF, visor, cámara/galería, ciclo completo CIF/OTP/postulación) | En T20 pasaron `flutter analyze`, `542` + `30` pruebas y compilación APK debug; no había hardware físico conectado (`adb devices` vacío; AVD `Pixel_3a` verificado en T18) | **P2** |
| **QA-02** | Navegadores secundarios y lector de pantalla (`app_web` / `web_admin`) | Ejecutar [`run-m07-browser-e2e.mjs`](../app_web/tests/e2e/run-m07-browser-e2e.mjs) con binarios reales de **Firefox** y **WebKit** + prueba manual con **NVDA** al `200%` | En T20 **Chromium `158.0.8127.36` PASS** en `320/390/768/1024/1440` px al `100%`/`200%`; Firefox (`firefox-1572`) y WebKit (`webkit-2388`) figuraron `UNAVAILABLE` localmente | **P2** |
| **QA-03** | R2 vivo e imagen sintética real | Ejecutar `RUN_R2_IMAGE_TESTS=1` (`r2_images_postgres.test.js`) en entorno aislado de preproducción contra buckets R2 reales de ensayo | Omitida intencionalmente en T20 por regla de no tocar infraestructura real | **P2** |
| **QA-04** | Escalado multi-instancia (futuro post-piloto) | Reemplazar limitadores de tasa en memoria (`express-rate-limit` / `participantCifLogin.js`) por almacén distribuido (Redis) si se despliega más de una réplica API | Aceptable para instancia única en piloto controlado | **P3** |
