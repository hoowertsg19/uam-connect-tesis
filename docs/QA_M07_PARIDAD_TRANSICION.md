# M07 · Paridad web y procedimiento de transición

**Nota de vigencia.** Este informe conserva la transición histórica de M07. La política D02 actual para Next.js y Flutter nativo se documenta en [Arquitectura de autenticación y API](../app_web/docs/ARCHITECTURE_AUTH_AND_API.md#d02-vigente-desde-sec-02).

Alcance. Flutter Web y Next.js para participantes y empresas. El panel administrativo es una aplicación separada. La evidencia de pruebas se conserva en `app_web/output`. Un equivalente funcional puede tener una URL diferente. Las rutas sin traducción probada conservan Flutter como destino durante el piloto.

## Matriz funcional

| Flujo | Ubicación Flutter Web | Equivalente Next.js | Contrato y permiso | Estado y diferencia |
| --- | --- | --- | --- | --- |
| Bienvenida y selección de rol | `/welcome`, `/role-selection` | Mismas rutas | Público | COMPLETO. M02-A cubre entrada, rutas protegidas y teclado. |
| Acceso, sesión y salida | `/login`, `/company-login`, `/session-check` | `/login`, `/company-login` y guardas del portal | `/auth/login`, `/auth/me`, revocación en API. Sesión D02 por pestaña | Continuidad local verificada. Los dos clientes usan el mismo registro D02 y la misma marca de ventana. El ensayo de cierre comprueba la continuidad por pestaña y mismo origen, además del fin de sesión y la revocación. |
| Registro y verificación | `/register-name`, `/register-cif`, `/register-info`, `/register-auth`, `/register-email-verification`, `/company-register-step1`, `/company-register-step2` | `/register`, `/verify-email`, `/company-register` | `/auth/register/student`, `/auth/register/company` y OTP institucional | PARCIAL. El flujo usa estado por cliente. Los enlaces a pasos históricos deben reiniciar el trámite en su entrada y conservar el rol, nunca trasladar OTP ni estado sensible por URL. |
| Recuperación y cambio de contraseña | Rutas de recuperación empresarial, `/company-force-password`, `/company-security-*`, `/student-account-security` | `/forgot-password`, `/force-password-change`, configuración y cuenta | Recuperación con OTP. El cambio autenticado usa el contrato de contraseña actual y mantiene la revocación de sesiones | PARCIAL. Rutas y etapas de navegación distintas. Requiere comprobar enlaces institucionales existentes. |
| Inicio y navegación del participante | `/student-dashboard` y `?tab=vacancies\|apps\|profile` | `/student-dashboard`, `/student-vacancies`, `/student-applications`, `/student-profile` | Participantes. Recursos propios y catálogo autenticado | Next.js traduce las pestañas y conserva filtros admitidos del catálogo. `type` y `published` se traducen al contrato Next.js. |
| Catálogo y guardadas | `/student-dashboard?tab=vacancies&view=…` | `/student-vacancies` y sus vistas | `/participants/jobs/catalog`, `saved`, `recommended`, `:jobId/save` | COMPLETO en superficie funcional. M05.1 verifica filtros, paginación, recomendaciones y guardadas. Validar traducción de filtros y paginación antes del piloto. |
| Detalle, comparación y seguimiento de empresas | `/student-job-detail/:id`, `/student-job-compare?ids=…`, `/student-company/:id` | `/student-vacancies/[jobId]`, `/student-vacancies/compare`, `/student-vacancies/companies/[companyId]` | `/participants/jobs/:jobId`, `/participants/companies/:companyId`, seguimiento autenticado | Selección recuperable de dos IDs en su orden original. Se solicita cada vacante al backend y se conserva la vuelta desde los detalles. |
| Matriz requisito/evidencia RN-15 | Tarjeta `_ApplicationCoachCard` del detalle Flutter | Sección privada del detalle de vacante, bajo demanda | `GET /participants/jobs/:jobId/application-coach`, participante propietario del perfil | COMPLETO en la superficie. Next.js usa la matriz del backend, descarta una versión discrepante y presenta su alcance orientativo. La prueba local utiliza la guía de reglas. |
| Perfil, experiencia, CV del perfil | Pestaña Perfil, `/student-profile-edit`, `/student-profile-completion`, `/student-profile-experience-projects` y subrutas de formularios | `/student-profile`, `/student-profile/edit`, `/student-profile/completion`, `/student-profile/experience` | `/profile/student`, documentos privados y recursos del titular | Se traducen las entradas de listado, alta y edición. El editor busca el ID en el perfil autenticado. |
| Postulación, historial, retiro y CV de la candidatura | Pestaña Mis Apps, `/student-application-detail/:id` | `/student-applications`, `/student-applications/[applicationId]` | `/participants/applications`, historial y documentos sólo para actores autorizados. Retiro y sustitución de CV en PENDING | COMPLETO en el flujo. La sustitución emplea el contrato existente y requiere revisar historial tras una respuesta incierta. M05.4 cubre también doble envío y concurrencia. |
| Avisos, preferencias y ayuda | `/student-notifications`, `/student-notification-preferences`, `/student-preferences`, `/student-help` | Avisos y preferencias con rutas equivalentes. Configuración en `/student-settings` y ayuda en `/student-help` | Avisos, preferencias y datos autenticados del titular | COMPLETO en navegación del participante. M05.5 cubre avisos y preferencias. M05.1 comprueba el enlace de ayuda y el retorno al detalle. |
| Empresa, inicio, perfil y galería | `/company-dashboard`, `/company-profile`, `/company-gallery` | Mismas rutas | `/company/dashboard`, `/company/profile`, `/company/profile/gallery`; titular de empresa aprobada para gestión | COMPLETO en flujo. Next.js añade actividad calculada desde postulaciones y usa el contrato de medios existente. M06 cubre la gestión. |
| Vacantes, candidatos, comparador y decisiones | `/create-vacancy`, `/company-vacancy-preview`, `/company-vacancies/:id/{edit,preview,compare,applicants}` y expediente | Wizard bajo `/company-vacancies/new` y `/[jobId]`, rutas directas `/preview`, `/compare`, `/applicants` y `/applicants/[applicationId]` | `/company/jobs`, postulaciones de la vacante autorizada y CV privado bajo `/company` | Vista previa de recursos guardados y selección autorizada de candidaturas. Flutter admite dos candidaturas por comparación. Next.js admite hasta tres. |
| Avisos empresariales, configuración y reportes | `/company-notifications` y detalle `/:notificationId`, `/company-settings`, `/company-reports` | Mismas rutas, incluido el detalle directo de avisos | Notificaciones limitadas al titular mediante `GET /notifications/:id`, marcas de lectura con el contrato existente y Excel privado | El aviso conserva su identidad y presenta acceso al destino permitido. El expediente o la vacante aplican autorización propia al abrirse. |
| Administración y modos móviles nativos | Panel `web_admin`, integraciones nativas de Flutter | Superficies separadas | Permisos administrativos y contratos propios. Push nativo está deshabilitado en Flutter Web mediante kIsWeb | NO_APLICA al cambio de cliente web participante/empresa. |

Fuentes primarias del inventario en el repositorio.

- [GoRouter de Flutter](../app_movil/lib/core/router.dart), [política de URL web](../app_movil/lib/core/web_route_policy.dart) y [tarjeta RN-15](../app_movil/lib/features/student/presentation/pages/student_job_detail_screen.dart).
- [Rutas de Next.js](../app_web/src/app), [rutas de autenticación](../backend_api/src/routes/authRoutes.js), [rutas de participantes](../backend_api/src/routes/participantRoutes.js), [rutas de empresas](../backend_api/src/routes/companyRoutes.js) y [pruebas E2E](../app_web/tests/e2e).

## Contraste visual y accesibilidad

Se consultaron bajo S10.5 los marcos PAR-01, PAR-02, PAR-08, EMP-01, EMP-03, EMP-07 móvil, EMP-13 y PAR-16 móvil. Las referencias contemplan barras por rol, paneles de perfil y postulación, filtros, wizard y galería. La implementación integra el panel de documentos privados y el botón de reemplazo de PAR-08. EMP-01 computa siete días de Managua, frente a los cinco del prototipo. EMP-07 móvil agrupa cada atributo en vertical y anuncia el nombre del candidato junto a su valor. La tabla nativa con encabezados de fila y columna se usa desde 768 px. La captura de 390 px conserva la identificación de la vacante, su estado y el año de graduación cuando está registrado, además del CV autorizado y las acciones por candidato. La galería presenta recursos registrados por la empresa con sus pies de foto. PAR-02 conserva jerarquía, tarjetas y navegación, con filtros adicionales del API. En EMP-01 el panel principal presenta candidaturas recientes con acceso a las vacantes, mientras el marco muestra una tabla de vacantes. Las capturas locales permiten revisar la tipografía, el color, el espacio y la jerarquía en estos marcos. [Figma S10.5, EMP-07 móvil](https://www.figma.com/design/0wRZjuulHhd9kje5VAW3UC/?node-id=88-1094).

### Guía manual con NVDA y Firefox

Usa un perfil de Firefox y cuentas sintéticas del entorno aislado. Registra versiones de Firefox y NVDA, resolución, ancho CSS y capturas de cualquier fallo.

1. Recorre accesos, navegación por rol, catálogo, aviso y expediente con Tab y Shift+Tab. Comprueba nombres de enlaces, foco visible y retorno del detalle. En NVDA usa H para encabezados y K para enlaces.
2. Abre el wizard y envía un paso incompleto. Comprueba que el primer campo inválido reciba foco y NVDA anuncie su etiqueta y explicación. Retrocede y confirma que conserva lo escrito.
3. Abre un diálogo de eliminación o sustitución de CV. Comprueba título, descripción, recorrido de Tab dentro del diálogo y retorno al disparador tras Escape. Selecciona un PDF sintético y comprueba que el estado de error o éxito sea anunciado.
4. Recorre el comparador móvil por atributo. Comprueba que cada valor se pueda asociar al candidato. En escritorio repite con la navegación de tabla de NVDA y confirma los encabezados. Al quitar una de dos candidaturas, comprueba el retorno del foco al encabezado de selección.
5. Descarga el CV desde el expediente propio. Abre la misma ruta en una pestaña nueva y después con una cuenta distinta. Comprueba que el archivo sólo se obtenga desde el expediente autorizado y que el error se anuncie.
6. En Firefox desactiva «Sólo ampliar texto» y ajusta el menú a 200 %. Repite los pasos anteriores comprobando que los controles siguen alcanzables, que el foco no queda cubierto y que el comparador móvil conserva el orden de lectura. Restablece con Ctrl+0.

Las suites automatizadas comprueban roles, foco, teclado y reflujo con tamaños CSS equivalentes. La guía queda pendiente de ejecución con NVDA y zoom real.

## Enlaces temporales comprobables

Next.js traduce enlaces históricos mediante redirecciones temporales y rutas protegidas. También resuelve marcadores Flutter con `/#/ruta`, `/app/#/ruta` y `/app/ruta` para el inventario recuperable. El puente acepta rutas del portal y conserva sólo consultas reconocidas. La autorización del recurso se evalúa en el backend correspondiente.

| Flutter Web | Next.js |
| --- | --- |
| `/student-job-detail/:id` | `/student-vacancies/:id` |
| `/student-company/:id` | `/student-vacancies/companies/:id` |
| `/student-application-detail/:id` | `/student-applications/:id` |
| `/student-profile-edit` | `/student-profile/edit` |
| `/student-profile-completion` | `/student-profile/completion` |
| `/student-profile-experience-projects` | `/student-profile/experience` |
| `/company-vacancies/:id/edit` | `/company-vacancies/:id` |
| `/create-vacancy` | `/company-vacancies/new` |
| `/student-dashboard?tab=vacancies\|apps\|profile` | Catálogo con filtros, postulaciones o perfil |
| `/student-job-compare?ids=…` | `/student-vacancies/compare?ids=…` |
| `/student-profile-experience-projects/new` y `/:entry/edit` | `/student-profile/experience?new=project` y `?entry=…` |
| `/company-vacancies/:id/compare?ids=…` | Misma ruta, limitada a candidaturas de la vacante autorizada |
| `/company-vacancies/:id/preview` y `/company-vacancy-preview?jobId=…` | Vista previa de la vacante guardada, en modo de consulta |
| `/company-notifications/:notificationId` | Misma ruta, limitada al titular del aviso |

Para volver a Flutter, restaurar su regla por grupo y usar la columna izquierda como destino para marcadores creados en Next.js. No aplicar ambas direcciones en el mismo despliegue, para evitar bucles. Los enlaces sin traducción segura se conservan en su cliente de origen hasta validar el destino.

## Procedimiento reversible

1. **Preparar el entorno paralelo.** Conservar la versión Flutter Web publicada y su configuración de rutas. Construir Next.js como artefacto paralelo con `NEXT_PUBLIC_API_URL`. Flutter usa `API_BASE_URL`. Verificar HTTPS, origen autorizado en `CORS_ORIGIN`, y políticas de navegación, contenido y caché. Separar el panel de administración y mantener el backend compartido con su configuración actual de CV y R2.
2. **Cerrar la cobertura previa.** Resolver o aceptar formalmente las brechas de la matriz. Inventariar enlaces profundos desde correos, avisos, favoritos y páginas de acceso. Para cada ruta, conservar destino y query de ida y vuelta. Los estados de autenticación y formularios incompletos se reinician desde su entrada. Nunca incluir secretos, tokens ni datos de formularios en redirecciones.
3. **Ensayar antes de habilitar público.** Con usuarios sintéticos, comprobar `/api/health`, el acceso de ambos roles, denegación al rol ajeno, cierre de sesión, revocación y protección por pestaña. Verificar IP/origen configurados, versiones de API y que las descargas privadas exijan autorización. Probar un PDF sintético y una foto R2 de prueba, incluido borrado autorizado y reconciliación ante fallo. Validar sesiones independientes y acceso directo en pestaña nueva.
4. **Ensayar la reversión.** En un proxy de pruebas, guardar la regla anterior y dirigir sólo el grupo ensayado a Next.js. Abrir enlaces de cada grupo, iniciar una operación y confirmar su estado en backend antes de volver a enviar si se perdió la respuesta. Restaurar la regla Flutter, verificar sesión o reautenticación, enlace directo, navegación atrás y visibilidad del registro escrito. El backend y sus datos se conservan en ambos sentidos. Cualquier cambio en el proxy real requiere autorización.
5. **Criterios para piloto y retorno.** Mantener Flutter para rutas pendientes, medir errores por ruta y rol y comprobar casos sintéticos tras el cambio. Una regresión de login, autorización, documentos o escrituras exige restaurar el destino Flutter del grupo afectado, comprobar salud y conservar trazas de la incidencia. Evitar reenviar operaciones confirmadas.
6. **Alcance del ensayo local.** El laboratorio usa un proxy HTTPS en `127.0.0.1:3048`, Next.js en `3047`, un único backend API local en `5059` y PostgreSQL desechable en `55438`. El proxy mantiene el mismo origen visible y vuelve a resolver los marcadores Next.js probados cuando devuelve el tráfico a Flutter Web. Se prueba la compilación de publicación de Flutter con el modo de fragmentos y su validación HTTPS habitual. Chromium confía temporalmente sólo en la huella de la clave pública del certificado generado para el ensayo.

Configurar el almacenamiento de CV según el backend existente bajo `CV_STORAGE_DRIVER` y su proveedor privado. Gestionar imágenes con `IMAGE_STORAGE_PROVIDER` y las configuraciones R2 del proveedor. En Next.js los PDF se descargan mediante el API autenticado. Las claves del backend quedan fuera de la configuración pública de Next.js.


## Cambios de la primera ronda de M07

| Tema | Archivos |
| --- | --- |
| Cancelación al desmontar y cambio de sesión | `app_web/src/features/auth/components/protected-route-guard.tsx`, `app_web/src/features/company/session-guard.ts`, `gallery-page.tsx`, `profile-page.tsx`, `settings-page.tsx`, `applicants-views.tsx`, `vacancies/vacancy-list-view.tsx` |
| Wizard progresivo y borradores | `app_web/src/features/company/vacancies/vacancy-form-workspace.tsx`, `validation.ts`, `app_web/tests/unit/company-ui-flows.test.tsx`, `company-vacancies.test.ts` |
| CV de candidatura | `app_web/src/features/participant/applications-page.tsx`, `applications-api.ts`, `application-pdf.ts`, `job-application.tsx`, `replace-application-cv.tsx`, `app_web/tests/e2e/run-m05-4-e2e.mjs` |
| Matriz RN-15 | `app_web/src/features/participant/application-coach.tsx`, `job-detail.tsx`, `app_web/tests/e2e/run-m05-1-e2e.mjs` |
| Compatibilidad WebKit | `app_web/src/features/participant/dashboard-panels.tsx`, `job-catalog.tsx`, `job-comparison.tsx` y `job-detail.tsx` desactivan la precarga en enlaces al perfil público. |
| Ayuda y enlaces heredados | `app_web/src/app/student-help/page.tsx`, `app_web/src/components/layout/participant-layout.tsx`, `app_web/next.config.ts`, `app_web/tests/e2e/run-m07-browser-e2e.mjs` |
| Compensación de galería | `backend_api/tests/company_community.test.js` verifica la limpieza segura ya implementada y la retención cuando el COMMIT es incierto. |

Cancelar la solicitud cliente impide aplicar una respuesta a una pantalla o sesión obsoleta. El resultado de una escritura que ya llegó al servidor se determina consultando el recurso o su historial.

## Evidencia de la primera ronda de M07

| Área | Resultado |
| --- | --- |
| Next.js | Typecheck, lint, build y 108 pruebas unitarias. Se conservan los registros bajo `app_web/output/m07-*`. |
| Backend | 183 unitarias aprobadas y 20 opcionales omitidas por el runner unitario. Pasaron cinco suites de integración sobre PostgreSQL desechable: comunidad empresarial, avisos de postulación, concurrencia, preferencias y autorización HTTP. |
| Regresión funcional | M02-A, M02-B, M03, M05.1–M05.5 y M06. Los componentes base M01 se verifican en Vitest. M06 registra 12 recorridos empresariales aprobados sin excepciones de página. |
| Flutter | 34 pruebas de rutas web, autenticación y cambios de sesión con `flutter test --no-pub`. Son pruebas Flutter, no una ejecución de Flutter Web publicado. |
| Navegadores | Chromium 157.0.8103.79, Firefox 159.0 y WebKit 27.2 aprobaron acceso por rol, teclado de login, reflujo en 320/390/768/1024/1440 al 100 % y 200 % emulados, y navegación real al perfil público y de vuelta al catálogo. Se verificaron siete redirecciones 307. |
| Sustitución de CV | M05.4 verificó pérdida de respuesta tras un PATCH confirmado, dos clics con una sola solicitud, actualización del historial y un único evento EV_APP_04. La prueba backend de revisión concurrente preservó el documento anterior. |
| R2 | Se probaron carga, titularidad, límites y borrado con almacenamiento aislado. Una regresión distingue el fallo de INSERT del resultado incierto del COMMIT. |

El primer recorrido WebKit registró una excepción en una precarga de React Server Components para el perfil público de empresa. La revisión deshabilitó la precarga de esos enlaces y volvió a comprobar navegación real en los tres motores. M05.4 también registró una carrera entre el cierre del diálogo de retiro y la activación del botón de actualización por teclado. La prueba ahora espera la restauración de foco y verifica el HTTP 200. El fallo unitario intermitente histórico no se reprodujo en las ejecuciones actuales con la configuración normal y con dos workers. La causa histórica queda indeterminada.

- [Resultado por navegador](../app_web/output/playwright/m07/navegadores.json)
- [Resultado empresarial](../app_web/output/playwright/m06/resultado.json)
- [Integración PostgreSQL](../app_web/output/m07-backend-postgres.log)

## Cierre de paridad y ensayo aislado

El código del ensayo se comparte con el conjunto M06 para reutilizar usuarios, vacantes, candidaturas y CV sintéticos. El entorno se activa con `UAM_M07_CUTOVER_FLUTTER_DIR` y `UAM_M07_CUTOVER_TLS_DIR`. El runner exige una URL de administración PostgreSQL en loopback, con puerto exclusivo diferente de 5432, mediante `UAM_M06_TEST_DATABASE_ADMIN_URL`. Crea una base de prueba propia, aplica ahí las migraciones y elimina esa base al terminar. El certificado debe ser desechable y válido para la IP 127.0.0.1. Guarda `key.pem` y `cert.pem` en el directorio de prueba. Por ejemplo, OpenSSL puede generarlos mediante `openssl req -x509 -newkey rsa:2048 -nodes -days 7 -subj "/CN=UAM M07 Fixture" -addext "subjectAltName=IP:127.0.0.1" -keyout key.pem -out cert.pem`.

- Flutter Web. Desde `app_movil`, compilar con `flutter build web --no-pub --no-wasm-dry-run --output <ruta-absoluta> --dart-define=API_BASE_URL=https://127.0.0.1:3048/api/ --no-web-resources-cdn`.
- Runner. Desde `app_web`, establecer las variables del párrafo anterior y `UAM_E2E_FRONTEND_PORT=3047`. Ejecutar `npm run test:e2e:m06`. El modo de reversión termina al cerrar los dos clientes, el proxy y la base de prueba. Añade `UAM_M07_NATIVE_LOGIN_SMOKE=1` para incluir el inicio de sesión desde los formularios de Flutter Web con ambos roles.
- El marcador Flutter `/company-vacancy-preview` puede depender de datos volátiles del formulario. El candidato Next.js recupera versiones guardadas si el enlace contiene un identificador y ofrece volver a vacantes cuando el formulario era temporal.
- Una comparación empresarial de tres candidaturas pertenece a Next.js. Para revertir ese flujo en una fase pública se debe mantener el destino Next.js o ofrecer al usuario el listado para elegir dos candidaturas en Flutter. Los enlaces de alta y verificación que dependen de un trámite en curso requieren reiniciar desde la entrada del rol y comprobar por separado los enlaces institucionales.
- Para piloto público quedan la revisión manual con NVDA, zoom real, inventario de enlaces institucionales y comprobación de los proveedores que se habiliten en ese entorno. Deben validarse allí DNS, TLS, cabeceras, caché, origen publicado y plan de retorno. El ensayo local utiliza el almacén de CV aislado y un proveedor sintético de galería.

### Sesión y reversión observadas

La sesión D02 está ligada al mismo origen HTTPS y a la misma pestaña. Al cargar cada cliente se verifica la vigencia contra el API común. El ensayo inicia sesión desde los formularios Next.js con los dos roles, carga Flutter Web y conmuta Flutter → Next.js → Flutter sin transferir manualmente JWT ni crear una sesión nueva en la misma pestaña. Una pestaña nueva exige autenticación. La prueba de expiración avanza 48 horas el reloj del proceso API aislado y verifica el HTTP 401 real de `/auth/me`. La revocación incrementa `authVersion` en la cuenta sintética y vuelve a comprobar el acceso.

- **Participante.** Abrió la vacante y el detalle de postulación desde enlaces directos. Next.js recuperó filtros, dos oportunidades comparadas y el formulario de proyectos. Guardó una vacante en Next.js y comprobó la misma vacante bajo Guardadas al volver a Flutter. El CV se descargó desde las dos interfaces y su SHA-256 coincidió con el del PDF sintético.
- **Empresa.** Abrió la vista previa, la selección de candidaturas y el aviso directo. Recuperó una solicitud de aviso fallida con el botón de reintento y llegó al expediente autorizado. Verificó la descarga de empresa en Next.js y volvió al aviso y a la comparación en Flutter.
- **Privacidad.** Se verificó un HTTP 401 para una descarga sin sesión. Tras cerrar la sesión y acceder con otra empresa, el aviso, la vacante y las candidaturas anteriores quedaron inaccesibles. El JWT revocado o vencido dejó de conceder acceso y los portales volvieron al ingreso.
- **Al volver a iniciar sesión.** Flutter conserva en memoria ciertos destinos recuperables. En Next.js, abrir el marcador autorizado de nuevo después de iniciar sesión. La ejecución ampliada comprobó el HTTP 200 del formulario de acceso de Flutter desde una pestaña nueva y su llegada al inicio correspondiente con ambos roles.

[Resultado del ensayo aislado](../app_web/output/playwright/m07-cutover/resultado.json) y [ejecución ampliada con inicio de sesión Flutter](../app_web/output/playwright/m07-native-login/resultado.json).

### Archivos del cierre

| Área | Archivos |
| --- | --- |
| Marcadores y estado de navegación | `app_web/next.config.ts`, `src/lib/legacy-navigation.ts`, `src/app/app/[[...legacyPath]]/page.tsx`, `src/app/role-selection/page.tsx`, `src/features/auth/components/legacy-flutter-redirect.tsx`, `src/app/student-dashboard/page.tsx` |
| Comparación participante | `src/features/participant/job-comparison.tsx`, `job-detail.tsx`, `company-profile.tsx` |
| Comparación empresarial | `src/app/company-vacancies/[jobId]/compare/page.tsx`, `applicants/[applicationId]/page.tsx`, `src/features/company/applicants-views.tsx`, `candidate-comparison.tsx`, `candidate-profile.ts` |
| Previsualización | `src/app/company-vacancy-preview/page.tsx`, `src/app/company-vacancies/[jobId]/preview/page.tsx`, `src/features/company/vacancies/vacancy-form-workspace.tsx` |
| Aviso empresarial | `src/app/company-notifications/[notificationId]/page.tsx`, `src/features/company/notification-detail.tsx`, `notifications-api.ts`, `notifications-page.tsx` |
| Verificación | `tests/e2e/m07-cutover.mjs`, `run-m02a-e2e.mjs`, `run-m06-e2e.mjs`, `company-image-store.cjs`, `run-m07-browser-e2e.mjs`, `tests/unit/legacy-navigation.test.ts`, `company-ui-flows.test.tsx`, `participant-dashboard.test.tsx` |

### Validación del cierre

| Comprobación | Evidencia |
| --- | --- |
| Next.js | Typecheck, lint y build correctos. 123 de 123 pruebas unitarias, en 23 archivos, aprobadas con dos workers. |
| Flutter Web | La compilación de publicación para API HTTPS inició y se probó en navegador. Las 34 pruebas Flutter de la primera ronda se conservan como evidencia previa. |
| M05.2 | Comparación, perfiles, seguimiento, permisos y 20 combinaciones de ancho y reflujo aprobadas. |
| M06 | 12 recorridos empresariales aprobados. El comparador móvil se ejercitó con teclado, restauración del foco y descargas. Se verificaron 320, 390, 768, 1024 y 1440 px, al 100 % y con reflujo equivalente a 200 %. |
| Reversión M07 | 8 escenarios aprobados en la ejecución ampliada, incluido el inicio de sesión desde Flutter con ambos roles. Ambos clientes usaron un API común y PostgreSQL desechable. |
| Navegadores | Chromium 157.0.8103.79, Firefox 159.0 y WebKit 27.2 aprobados. Se comprobaron 11 redirecciones HTTP 307 con consulta y marcadores Flutter con fragmento para ambos roles en los tres motores. |
| Accesibilidad manual | Pendientes NVDA con Firefox y zoom real. La guía de esta sección define los pasos y los datos de evidencia. |

- [Unitarias del cierre](../app_web/output/m07-closure-unit.log)
- [Typecheck](../app_web/output/m07-closure-typecheck.log), [lint](../app_web/output/m07-closure-lint.log) y [build](../app_web/output/m07-closure-build.log)
- [M05.2](../app_web/output/m07-final-m05-2.log), [resultado M06](../app_web/output/playwright/m06/resultado.json) y [captura EMP-07 móvil](../app_web/output/playwright/m06/emp-07-comparador-movil.png)
- [Ejecución de la reversión](../app_web/output/m07-closure-cutover.log), [ejecución ampliada](../app_web/output/m07-closure-native-focused.log) y [matriz actual de navegadores](../app_web/output/playwright/m07/navegadores.json)

### Estabilidad

Los registros históricos `m07-release-test.log`, `m07-verified-test.log` y `m07-unit-final.log` documentan ejecuciones aprobadas. El fallo unitario intermitente referido en la primera ronda sigue como riesgo observado. Los registros conservados carecen de una traza reproducible de ese fallo y no sustentan una causa ni un cambio específico. La comprobación de cierre usa `npm test -- --maxWorkers=2`. En el ensayo se corrigieron el manejo de rutas con fragmento, la selección del archivo que debía verificarse al descargar el CV, la simulación de expiración en el backend y el cierre de conexiones del proxy. La prueba del formulario Flutter estabilizó la entrada de teclado antes de enviar. Las suites finales registraron sus comprobaciones aprobadas.

### Veredicto M07

**APROBADO CON PENDIENTES.** La transición y la reversión locales quedan verificadas para ambos roles con sesiones y recursos autorizados. Para el piloto quedan la ejecución manual con NVDA y zoom real al 200 %, la regla de retorno para comparaciones empresariales de tres candidaturas y la comprobación de enlaces institucionales y proveedores en el origen que se publique.
