# T18 · QA integrado y regresión M07

## Alcance y entorno

Se verificaron el API Express con Prisma, Flutter, Next.js para participantes y empresas, y Web Admin. Flutter para Android se evaluó por separado de Flutter Web. Las pruebas cruzadas web alternan clientes en el mismo origen HTTPS de laboratorio con un único backend y una base desechable. Las suites HTTP que requieren datos históricos usan bases y propietarios de prueba independientes dentro del clúster. Los datos, archivos, tokens de práctica y certificados fueron sintéticos.

Se usaron como referencias los contratos T01–T17 presentes en `docs/`, el esquema Prisma, los clientes y [la definición de M07](QA_M07_PARIDAD_TRANSICION.md). El archivo `docs/PLAN_MAESTRO_NUEVA_ITERACION_UAM_CONNECT.md` no estaba en el árbol de trabajo. El alcance detallado de T18 procede de la especificación de esta intervención.

## M07 definido en el repositorio

M07 verifica la paridad y transición reversible entre Flutter Web y Next.js para participantes y empresas. Incluye marcadores, filtros y enlaces antiguos, conservación de sesión D02 en la misma pestaña y origen, vuelta a Flutter con escrituras ya guardadas, sesión nueva, expiración, revocación, aislamiento entre cuentas, vacantes, candidaturas, notificaciones y CV privados. El panel administrativo y Android nativo pertenecen a la integración general T18. La definición conserva diferencias conocidas en los formularios de registro, recuperación y comparación de tres candidaturas.

Las regresiones canónicas son `run-m06-e2e.mjs` con las variables de reversión M07 y `run-m07-browser-e2e.mjs`. Se conservó el inventario de 11 redirecciones HTTP 307, Chromium, Firefox y WebKit, los anchos 320, 390, 768, 1024 y 1440 px y el reflujo equivalente al 200 %. La validación con lector de pantalla manual y zoom real sigue fuera de esa automatización.

## Matriz de compatibilidad

Las filas con evidencia HTTP usan Express y PostgreSQL reales. La cobertura por pruebas Flutter, Next.js o Web Admin se indica aparte cuando el recorrido carece de un ensayo cruzado de interfaz.

| Función | API y Prisma | Flutter | Next.js | Web Admin | Evidencia y límite |
| --- | --- | --- | --- | --- | --- |
| T01–T04 · Registro, CIF, sesión y roles | `/auth/register/student`, `/auth/institutional-check`, `/auth/login`, `/auth/me` · `User`, `StudentProfile`, `InstitutionalRecord` | Acceso de participante y registro por pasos | `/login`, `/register`, `/verify-email` | Usuarios y padrón | Contratos y revisión de registro, bloqueo de sesión y recuperación en M07, HTTP T03 y pruebas CIF. T19 queda fuera. |
| T05 · Formación multicarrera | `/profile/student/academic-enrollments` · `AcademicProgram`, `AcademicEnrollment`, observaciones del padrón | Formación académica del perfil | Formación académica del perfil | Padrón institucional | Suite T05 con matrícula conciliada propia y compatibilidad con el perfil heredado. |
| T06 · Calificaciones y consentimiento | `PUT /profile/student/academic-enrollments/:enrollmentId/grade-consents/:applicationId`, `POST /company/jobs/:jobId/academic-grades/query` · `AcademicEnrollmentObservation`, `AcademicGradeConsent` | Formación y expediente de candidato | Formación y expediente de candidato | Padrón autorizado | HTTP T06 sobre datos históricos. Incluye promedio 0, escalas, por período, titularidad y revocación. |
| T07 · Exclusividad de pasantías | `/participants/applications/:id/internship`, `/company/applications/:id/status`, `/admin/internships` · `InternshipPlacement`, `InternshipClassification` | Mis postulaciones y pasantías | Mis postulaciones y pasantías | Pasantías | HTTP T07 y T17 con aceptación concurrente y restricciones parciales en PostgreSQL. |
| T08 · Resultado laboral | `/company/internships/:id/employment`, corrección en `/admin/internships` · `InternshipEmploymentRevision` | Gestión de pasantes | `/company-internships` | Expediente de pasantía | HTTP T08 con revisiones, corrección y actividad histórica. |
| T09 · Reportes institucionales | `/admin/reports?section=internships`, `/admin/reports/export` · colocaciones y resultados | Sin superficie institucional | Sin superficie institucional | Reportes | HTTP T09 y comparación de valores JSON, XLSX y PDF. Límite horario verificado en Managua. |
| T10–T10.1 · Información privada | `/profile/student/personal-information`, `/admin/workspace/participants/:id/personal-information` · `StudentPersonalInformation`, auditoría | Información personal y registro | Información personal y registro | Expediente con lectores designados | HTTP T10/T10.1, revisión, finalidades, roles, aislamiento, cifrado y auditoría sin datos sensibles. |
| T11 · CV y documentos | CV en perfil, postulaciones y documentos autorizados · `CvDocument`, `ApplicationEvent` | Selector y expediente | CV de perfil y detalle de postulación | Descarga autorizada según expediente | HTTP T11 con PDF, DOCX e imágenes. M07 coteja bytes del CV en ambos clientes web. Almacenamiento local sintético. |
| T12 · Horario y disponibilidad | `/profile/student/schedule`, `/classes`, `/availability`, `/document` · `ParticipantWeeklySchedule`, `ParticipantScheduleBlock`, `AcademicScheduleDocument` | Horario y disponibilidad | Horario y disponibilidad del perfil | Consentimientos y acceso correspondiente | HTTP T12 con carga privada, intervalos, concurrencia de revisión y disponibilidad declarada. |
| T13 · Importación asistida | `/profile/student/schedule/import/{analyze,review,confirm}` · propuestas y revisión del horario | Importación y confirmación | Importación y confirmación | Sin superficie de importación | Proveedor simulado. Consentimiento, límites, conflictos, confirmación idempotente y disponibilidad separada. |
| T14 · Catálogo de sectores | Catálogo público y filtros · `CompanyProfile.sector`, `Job.sector` | Registro, perfil y filtros | Registro, perfil y catálogo | Empresas, vacantes y reportes | Suite T14, catálogo aditivo, equivalencias y conservación de etiquetas históricas. |
| T15 · Perfil empresarial | `GET/PATCH /company/profile` · `CompanyProfile.profileRevision`, `ActivityLog` | Mi empresa | `/company-profile` | Expediente | HTTP T15 para revisión 409, actor, concurrencia, campos protegidos y logo. |
| T16 · Identidad verificada | `/company/profile/identity-changes` y decisión administrativa · `CompanyIdentityChange` | Solicitudes del perfil | Solicitudes del perfil | Empresas y revisión | HTTP T16 con idempotencia, autorización, conflicto y avisos. |
| T17 · Habilitación de empresa | `/company/operation-status`, `/admin/workspace/companies/:id/operation-status` · `CompanyOperationEvent`, barrera de vacantes | Aviso de suspensión y enlaces protegidos | Aviso de suspensión y enlaces protegidos | Expediente e historial | HTTP T17 con token anterior, suspensión durante aceptación, reapertura y datos preservados. |
| Catálogo, candidatura y notificaciones · M07 | `/participants/jobs/catalog`, `/apply`, `/participants/applications`, `/notifications` · `JobVersion`, `Application`, `SavedJob`, `Notification` | Vacantes, CV, Mis Apps y buzón | Vacantes, expedientes y buzón | Moderación y auditoría | Matriz de navegadores, reversión M07, control de cuenta y pruebas de idempotencia. |

## Hallazgos y correcciones

- **P1 · Flutter empresarial en publicación.** La comprobación de habilitación T17 creaba un cliente Dio sin URL base y dependía del interceptor exclusivo de depuración. Se configuró directamente el API y se añadió una prueba del cliente predeterminado. Se conservan las guardas de sesión y el bloqueo del backend.
- **P2 · Compatibilidad de marcadores M07.** La entrada `/app/#…` dependía del traslado del fragmento a una segunda página. La entrada ahora resuelve el fragmento directamente y la guarda responde a `hashchange`. La regresión espera la pantalla final y comprueba URL y ausencia de fragmento, incluidos navegadores que cancelan la carga intermedia al cambiar de documento.
- **P2 · Navegación empresarial de Flutter.** Al salir del buzón, la comprobación de habilitación había dejado de observar su estado y podía desmontar las pestañas. Se mantiene la observación del estado mientras el buzón sigue disponible, se actualiza al reanudar la sesión y se comprobó la conservación de las pestañas con el router real.
- **P2 · Campo de teléfono accesible.** El campo de contacto empresarial recibe una etiqueta semántica que lo identifica durante la edición. Conserva el diseño existente.
- **Pruebas · Datos de referencia.** Las verificaciones de T03/T06/T07/T08/T09/T10/T12 admiten una cadena aditiva completa. Se conservaron las comprobaciones de presencia e integridad de esquemas y la aserción global independiente de 35 migraciones. Se sembraron datos antes de T03, T06 y T10 conforme a los contratos históricos de cada prueba.
- **Pruebas · Flutter.** El router empresarial de pruebas configura la nueva comprobación de habilitación. La prueba CV usa una firma PDF sintética y mantiene una aserción explícita de rechazo de bytes que no corresponden al formato.

## Integridad, privacidad y concurrencia

Se aplicaron las 35 migraciones. En tres bases sintéticas se insertaron filas en las versiones 26, 27 y 30 antes de avanzar al esquema actual. Se comprobaron CIF y referencias históricas, validación de la clave foránea de auditoría DEF-01 en las bases que la requieren, confidencialidad de perfiles heredados, estados y restricciones de las pasantías, versiones de vacantes y expedientes de postulación. La base habitual `127.0.0.1:5432/bolsa_trabajo` quedó fuera del procedimiento.

Las suites HTTP verifican aislamiento de empresas y participantes, permisos del lector privado, tokens revocados, error 409 de revisión, normalización de campos, paginación, privacidad de exportaciones y límites de archivo. Verifican concurrencia T07, T08, T12, T13, T15, T16 y T17 con transacciones PostgreSQL. M07 descarga el mismo CV sintético autorizado y comprueba su SHA-256. Gemini, correo, push, R2 e infraestructura externa quedaron fuera de las pruebas reales.

## Resultados reproducidos

| Suite | Resultado |
| --- | --- |
| Backend, `npm test` | 239 aprobadas, 37 omitidas por configuración, 0 fallidas. |
| Backend, 15 suites focalizadas en T03 y T05–T17 | 120 aprobadas, 0 fallidas. T04 se cubrió con la regresión de registro HTTP y T01 con contratos y pruebas de compatibilidad del backend. |
| Flujo HTTP de registro CIF y revisión | 1 aprobado. Se simulan la entrega y la verificación del correo. |
| Núcleo PostgreSQL y concurrencia | 14 aprobadas. La prueba TCP de pérdida de respuesta tras COMMIT pasó por separado y confirmó una sola postulación, un único evento y la preservación del CV. |
| M05.4, Chromium | Aprobó postulaciones y duplicados HTTP 201/409, retiro, permisos, recuperación, navegación y reflujo. Se ejecutó el verificador estructural disponible para el PDF sintético. |
| T18 integrado, Chromium | 4 de 4. Solicitud T16 y decisión administrativa, edición de perfil en ambas direcciones, postulaciones con CV en ambas direcciones y ciclo T17 con revisión de vacantes preservada. |
| M07, transición y reversión | 8 de 8. Incluye datos guardados, cambio de cuenta, cierre de sesión, revocación en el API, expiración, CV y login con ambos roles en Flutter Web. |
| M07, matriz de navegadores | Chromium 158, Firefox 159 y WebKit 27.2 aprobados. Incluye los cinco anchos, reflujo equivalente al 200 % y 11 redirecciones 307. |
| Next.js | 147 pruebas aprobadas, typecheck, lint y compilación de publicación aprobados. La repetición completa y la prueba focalizada aprobaron tras un timeout inicial en la suite de acceso. |
| Web Admin | 67 pruebas aprobadas, typecheck, lint y compilación aprobados. Chromium aprobó la solicitud de identidad, sus decisiones de administración, retiro y teclado, y el ciclo T17 de suspensión y reactivación con historial, enlace directo y aviso en cinco anchos. |
| Flutter, suite completa | 534 aprobadas, 0 fallidas en la repetición posterior a las correcciones. |
| Flutter, análisis y compilación | `flutter analyze` sin incidencias. Compilaciones web de publicación y APK Android de depuración aprobadas. |
| Android nativo, AVD desechable | 3 comprobaciones aprobadas. Acceso empresarial desde el APK, actualización del estado al suspender la empresa y recuperación en la misma sesión tras reactivarla. El cliente usó el API aislado mientras se realizaron las operaciones administrativas. |
| Flutter, pruebas de las correcciones | 10 de 10 con router real, cliente de habilitación y validación de CV. La regresión inicial del router y un archivo de prueba inválido en el selector se corrigieron. |

La regresión HTTP comprobó edición empresarial concurrente con 409, aprobación T16 concurrente, suspensión en curso frente a aceptación, bloqueo 403 de reapertura con una reactivación en espera y revisión requerida 409 tras confirmarse la reactivación, exclusividad de pasantías, confirmación idempotente de importación de horarios y carreras por cupo, CV y estado de vacante. Los ensayos de respuesta perdida simulan el fallo de conexión sobre una transacción real.

## Evidencia de integración

- Flutter Web envió una solicitud de cambio de razón social. El API administrativo aprobó la propuesta y Next.js mostró exactamente el valor enviado, comprobado contra la petición real. Web Admin cubrió por separado la UI del operador, el rechazo y la retirada.
- Flutter Web guardó un cambio de teléfono y Next.js leyó el valor exacto. Next.js guardó un segundo número. La carga real del perfil en Flutter Web devolvió ese valor y su prefijo internacional quedó visible en pantalla.
- Una postulación Flutter Web obtuvo HTTP 201 y apareció en Next.js. La segunda nació en Next.js y apareció en Flutter Web. PostgreSQL confirmó dos filas pendientes con el mismo CV privado de la cuenta de origen.
- Al suspender una empresa desde el API administrativo, Flutter Web y Next.js bloquearon el intento de publicar. La reactivación recuperó el acceso en Flutter Web. Next.js conservó la marca de revisión y el enlace directo de participante siguió bloqueado hasta aprobación.
- Chromium ejecutó la revisión de identidad T16 y el cambio de estado T17 desde Web Admin. Incluyó permisos, notificaciones internas e historial. Las suites HTTP cubrieron reportes, expedientes de pasantía y lectores designados de datos privados.
- Los registros de esta ejecución se guardaron bajo `app_web/output/t18-evidence-e184c90b/`. El procedimiento usó destinos de laboratorio verificados antes de aplicar migraciones y antes de arrancar cada servidor.

## Archivos de T18

| Área | Archivos |
| --- | --- |
| Flutter | `lib/features/company/presentation/widgets/company_operation_gate.dart`, `lib/features/company/presentation/pages/company_profile_screen.dart`, `test/company_operation_gate_test.dart`, `test/company_navigation_shell_test.dart`, `test/cv_selection_test.dart` bajo `app_movil/`. |
| Next.js | `src/app/app/[[...legacyPath]]/page.tsx`, `src/features/auth/components/legacy-flutter-redirect.tsx` bajo `app_web/`. |
| E2E web y Android | `run-m06-e2e.mjs`, `m07-cutover.mjs`, `run-m07-browser-e2e.mjs`, `run-m05-4-e2e.mjs`, `t18-cross-platform.mjs`, `run-t18-android-e2e.mjs` bajo `app_web/tests/e2e/`. |
| PostgreSQL y pruebas HTTP | `t03_academic_roster.test.js`, `academic_grades.test.js`, `internship_http_postgres.test.js`, `internship_employment_postgres.test.js`, `institutional_internship_report_postgres.test.js`, `private_personal_profile_postgres.test.js`, `participant_schedule.test.js`, `core_postgres.test.js` y `company_operations.test.js` bajo `backend_api/tests/`. |
| Documentación | `docs/T18_QA_INTEGRADO_M07.md`. |
| Grafo local | Salidas AST generadas por `graphify update .` en `graphify-out/`. |

Web Admin se verificó con su código vigente. Los cambios de backend de T18 están en pruebas. Se conserva la cadena de 35 migraciones.

## Repetición local

Se necesita un clúster PostgreSQL 18 separado en loopback, con un puerto distinto de 5432, un rol de prueba no superusuario con capacidad de crear bases y el directorio de Playwright preparado. Instala dependencias de cada aplicación con su gestor y comprueba que la URL de laboratorio termina en `/postgres` antes de iniciar el corredor. Las suites HTTP históricas documentan la URL y el propietario sintético específicos en el encabezado de cada archivo.

En `app_web`, `npm.cmd run test:e2e:m06` ejecuta Chromium con la base desechable. Proporciona `UAM_M06_TEST_DATABASE_ADMIN_URL` con la URL del clúster de pruebas y configura `UAM_M07_CUTOVER_FLUTTER_DIR` para la compilación Flutter Web del laboratorio, `UAM_M07_CUTOVER_TLS_DIR` para el certificado local de pruebas y `UAM_E2E_OUTPUT_DIR` para los resultados. `UAM_T18_CROSS_PLATFORM=1` selecciona los recorridos cruzados añadidos en T18. Sin esa opción, configura la regresión M07 según [su procedimiento original](QA_M07_PARIDAD_TRANSICION.md). `node tests/e2e/run-m07-browser-e2e.mjs` ejecuta la matriz canónica. Para repetir Android, arranca en modo desechable el AVD `Pixel_3a`, instala el APK de laboratorio dirigido a `http://10.0.2.2:5059/api/`, abre el formulario empresarial y configura `UAM_T18_ANDROID_SERIAL` y `UAM_T18_ADB`. Asigna también a `DATABASE_URL` la URL desechable terminada en `/postgres` y ejecuta `node tests/e2e/run-t18-android-e2e.mjs`. Usa datos sintéticos y los puertos de laboratorio en todos los corredores.

## Límites y pendientes para Notion

- Android se verificó con un APK y un AVD desechable con API 35. Quedan fuera de la evidencia las pruebas en equipos físicos y la validación manual de lectores de pantalla.
- Las pruebas de la importación T13 usaron simuladores. Las activaciones de Gemini, correo, push y almacenamiento privado R2 conservan su seguimiento independiente. El CV y el documento de horario se probaron con archivos sintéticos y almacenamiento local.
- La matriz M07 conserva las diferencias conocidas de formularios de registro y recuperación y de comparación de tres candidaturas. El QA de adaptabilidad usó reflujo equivalente al 200 % con Playwright.

## Veredicto

**COMPLETADO para desarrollo local.** Los cuatro recorridos T18 sobre el mismo backend, los ocho escenarios canónicos M07 y el ciclo empresarial nativo Android quedaron aprobados. Se corrigió el P1 de la compilación Flutter Web empresarial y los P2 de navegación, marcador antiguo y etiqueta del teléfono. Los escenarios ejecutados quedaron sin P0 o P1 abiertos. Las primeras ejecuciones detectaron fallos del producto, de los datos de prueba y de la automatización. Las suites focalizadas y las repeticiones finales confirmaron las correcciones. Las 37 omisiones de la suite general del backend corresponden a pruebas condicionadas por configuración y se informan por separado de las suites HTTP ejecutadas.

Se recomienda avanzar a T19 como tarea separada. T18 finaliza con las 35 migraciones verificadas en PostgreSQL 18 desechable, evidencias locales y la base habitual fuera del procedimiento.
