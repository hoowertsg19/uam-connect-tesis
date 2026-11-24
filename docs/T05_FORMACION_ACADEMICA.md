# T05 · Formación académica del participante

## Bloque A · Consulta y contrato

`GET /api/profile/student/academic-enrollments` usa la sesión del participante. El backend resuelve su perfil por el identificador autenticado y verifica la titularidad del CIF con el correo ya confirmado y la fila del padrón activo. Una cuenta histórica con el vínculo institucional vacío puede consultar si la fuente vigente confirma la identidad. Un vínculo contradictorio queda pendiente de conciliación.

| Estado | Respuesta |
|---|---|
| `VERIFIED` | Matrículas de la versión activa. Cada una incluye `id`, `programCode`, `programName`, `academicStatus` y `verification` con `rosterVersionId` y `rosterActivatedAt`. |
| `PENDING_RECONCILIATION` | Lista vacía y aviso de conciliación. La carrera histórica sigue disponible en el perfil. |
| `EMPTY` | Lista vacía para una cuenta sin historial académico que conciliar. |

El ID opaco se deriva de la identidad institucional y del código de carrera. Permanece igual al cambiar el nombre o la versión del padrón. Las observaciones ausentes en la versión activa se conservan en el historial de T03. La consulta usa los estados de T01 y los modelos de T03.

La capacidad `ACADEMIC_ENROLLMENTS_ENABLED` está apagada por defecto. El perfil agrega `academicEnrollmentsEnabled: true` únicamente cuando está activa. Con la capacidad apagada, la ruta académica responde `404 ACADEMIC_ENROLLMENTS_DISABLED` antes de consultar las tablas académicas. El backend solo requiere un cambio de configuración para ambos clientes. La consulta administrativa de T03 sigue disponible en `/api/admin/institutional-records?includeAcademic=true`. [Controlador](../backend_api/src/controllers/academicEnrollmentsController.js) · [Perfil](../backend_api/src/controllers/profileController.js) · [Rutas](../backend_api/src/routes/profileRoutes.js) · [Configuración de ejemplo](../backend_api/.env.example)

## Bloque B · Perfil y selección

**Formación académica** se integra en el perfil existente. Presenta el nombre, código, estado y fecha de la fuente verificada. Conserva los estilos y componentes actuales de cada cliente, con selector de radio accesible, carga, reintento y avisos de vacío o conciliación. Incluso una sola matrícula queda disponible para selección explícita. El contexto se mantiene al navegar dentro del cliente y se reinicia al cambiar de sesión o recargar por completo. La selección es un ID en memoria, sin escrituras en perfil, sesión o postulaciones. Los flujos futuros deberán comprobar de nuevo la titularidad y la elegibilidad de la matrícula.

- **Flutter** [Modelo de perfil](../app_movil/lib/features/student/data/student_profile_model.dart) · [Consulta y selección Riverpod](../app_movil/lib/features/student/providers/academic_enrollments_provider.dart) · [Sección del perfil](../app_movil/lib/features/student/presentation/pages/student_profile_tab.dart)
- **Next.js** [Perfil y capacidad](../app_web/src/features/participant/student-profile-api.ts) · [Perfil existente](../app_web/src/features/participant/student-profile-page.tsx) · [Sección y consulta](../app_web/src/features/participant/academic-enrollments.tsx) · [Contexto de selección](../app_web/src/features/participant/academic-selection.tsx) · [Proveedores](../app_web/src/components/providers/app-providers.tsx)
- **Pruebas focalizadas** [Backend](../backend_api/tests/academic_enrollments.test.js) · [Flutter](../app_movil/test/academic_enrollments_test.dart) · [Next.js](../app_web/tests/unit/academic-enrollments.test.tsx)

## Verificación

Pasaron 78 pruebas automatizadas. Backend aprobó 27, incluida la consulta HTTP con datos sintéticos en PostgreSQL desechable. Next.js aprobó 32, Flutter 15 y web_admin 4. También pasaron el typecheck y el lint focalizado de Next.js. La compatibilidad M07 se comprobó con pruebas de rutas y sesión. Queda pendiente el recorrido completo de retorno entre clientes en navegador.

El piloto requiere T03, el padrón institucional vigente y acceso de lectura del rol de ejecución a las observaciones académicas. La base habitual quedó fuera del ensayo.
