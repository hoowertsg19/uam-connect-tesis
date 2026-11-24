# M03 · Inicio del participante

## Implementación

`/student-dashboard` reemplaza la vista provisional de M02-A. El layout reutiliza `ParticipantSidebar` y reúne barra superior, diálogo de sesión, menú compacto, navegación inferior y enlace de salto. La ruta conserva `ProtectedRouteGuard` y acepta `STUDENT` y `ALUMNI`. Al cambiar de cuenta, la vista se monta con la identidad nueva y cancela sus solicitudes anteriores. El cliente HTTP también comprueba que el token de un 401 tardío siga siendo el activo antes de invalidar la sesión.

El inicio muestra datos académicos y tres métricas, una vista previa de las recomendaciones, tres postulaciones recientes y el progreso de perfil. Cada recurso presenta carga, vacío o error según corresponda. El reintento de una consulta es independiente de las demás. Desde el inicio se puede filtrar la vista previa de vacantes por tipo, ver el detalle breve, consultar guardadas, alternar el guardado y actualizar departamento y disponibilidad. El historial, la búsqueda y la edición de perfil completos corresponden a las fases siguientes. Las entradas de notificaciones, configuración y ayuda aparecen como no disponibles.

## Auditoría previa

- Git ya tenía cambios en varias aplicaciones y `app_web` figuraba como directorio sin seguimiento. Se revisaron el layout, `SessionProvider`, `ProtectedRouteGuard`, `ParticipantSidebar`, los componentes visuales de M01, el inventario S10.5 y las rutas y modelos vigentes.
- Flutter sirvió como referencia funcional. Se revisaron `StudentDashboardScreen`, `V2ParticipantDashboardView` y los providers de perfil, recomendaciones, postulaciones y guardadas. El porcentaje aplica las mismas siete condiciones ponderadas de `student_profile_completion.dart`. La API de perfil devuelve los campos necesarios y el backend sigue determinando elegibilidad, integridad y recomendaciones.
- El total de postulaciones incluye todos los registros del usuario, incluso retirados. El detalle de actividad muestra el título de la versión a la que se postuló cuando el backend lo suministra. El total de recomendadas viene de `counts.recommended`, que puede ser mayor que el número de filas de la vista inicial. El guardado usa el total del backend y solo ajusta la tarjeta tras recibir confirmación del cambio.

## Contratos HTTP

| Método y ruta | Uso |
| --- | --- |
| `GET /api/auth/me` | Restaurar, verificar rol y revalidar sesión mediante M02 |
| `GET /api/profile/student` | Identidad académica y campos de completitud |
| `PATCH /api/profile/student` | Actualizar departamento y disponibilidad |
| `GET /api/participants/jobs/recommended?limit=3` | Recomendaciones y métricas de recomendadas y guardadas |
| `GET /api/participants/applications` | Total, revisión y actividad reciente |
| `GET /api/participants/jobs/saved` | Vista previa de guardadas |
| `GET /api/participants/jobs?limit=3` | Vista previa de vacantes abiertas con filtro opcional `opportunityType` |
| `POST /api/participants/jobs/:jobId/save` | Alternar guardado y devolver su estado confirmado |

## Referencias Figma

- [11 · Sidebar de participante](https://www.figma.com/design/0wRZjuulHhd9kje5VAW3UC?node-id=82-417) y [13 · PAR-01 1440](https://www.figma.com/design/0wRZjuulHhd9kje5VAW3UC?node-id=86-344). La implementación conserva el sidebar blanco, la cuadrícula editorial, los halos extraídos del diseño, el Jaguar original y las columnas de recomendaciones y perfil. Las tarjetas se ajustan al contenido real. Se añadieron guardado, progreso accesible y opciones de sesión donde existe una acción disponible.
- [15 · PAR-01 1024](https://www.figma.com/design/0wRZjuulHhd9kje5VAW3UC?node-id=88-312) y [PAR-01 320](https://www.figma.com/design/0wRZjuulHhd9kje5VAW3UC?node-id=88-732). El frame de 1024 tiene recortado el contenido central. Se combinó su riel compacto con el contenido editorial de 1440. A 768 se apilan progreso, métricas, recomendaciones y actividad. A 390 y 320 se conserva el orden móvil, con opciones de sesión en el espacio que Figma dedica al acceso de notificaciones y con una barra inferior al final del contenido.
- [16 · Prototipo de PAR-01](https://www.figma.com/design/0wRZjuulHhd9kje5VAW3UC?node-id=89-483) y [estados de PAR-01](https://www.figma.com/design/0wRZjuulHhd9kje5VAW3UC?node-id=91-5125). Se aplicaron foco visible, carga con esqueletos, ausencia de recomendaciones, reintento y movimiento reducido. Las capturas muestran exclusivamente cuentas y registros sintéticos del entorno de pruebas.

## QA y reproducción

- `npm run typecheck`, `npm run lint`, `npm test` y `npm run build` aprobados. Vitest ejecutó 57 pruebas, 48 existentes y 9 de M03, en 11 archivos. Next informó 21/21 durante la generación estática.
- Playwright M01, M02-A, M02-B y M03 aprobados. M02-A y M02-B utilizaron un clúster temporal de PostgreSQL 18 en loopback. M03 importó el arnés de M02-A y preparó sus propios datos en una base desechable. `npm run test:e2e:m03 -- --with-m02a` también permite compartir una sola compilación y un solo backend con la regresión M02-A.
- Se probaron 320×800, 390×844, 768×1024, 1024×768 y 1440×960, con comprobación de desbordamiento, regiones superpuestas e imágenes rotas. Se duplicó el tamaño raíz a 200 % para verificar el escalado tipográfico. En Chromium se comprobó el foco por teclado, Escape, hover, orden inicial de Tab en móvil, movimiento reducido y el rol accesible del estado vacío. Queda pendiente la comprobación con un lector de pantalla real y en otros motores.
- M03 verificó login, conteos exactos, recomendaciones con persistencia de guardado, filtro por pasantía, detalle, actualización real del perfil, recarga, cierre de sesión, rechazo de empresa y escenario vacío. Vitest cubrió además ausencia de sesión, ADMIN, cambio a ALUMNI y 401 revocado o tardío.

Capturas en `output/playwright/m03/` | [320](../output/playwright/m03/dashboard-320.png) · [390](../output/playwright/m03/dashboard-390.png) · [768](../output/playwright/m03/dashboard-768.png) · [1024](../output/playwright/m03/dashboard-1024.png) · [1440](../output/playwright/m03/dashboard-1440.png) · [Vacío móvil](../output/playwright/m03/dashboard-vacio-320.png)

## Línea base para M04

Windows, Node 26.7.0, Next 16.4.6 con Turbopack, Chromium 157 headless, Express y PostgreSQL 18 en el mismo equipo. El arnés mide el build con caché disponible y el arranque desde el lanzamiento de `next start` hasta la primera respuesta exitosa de HTTP. La carga del dashboard se mide en una pestaña nueva en el mismo contexto del navegador, a 1440×900, mediante navegación directa con una sesión D02 de prueba. Termina al aparecer una recomendación y una postulación pobladas desde la API. El tamaño de recursos suma `encodedBodySize` de las entradas del navegador visibles al tomar esa muestra. Son mediciones puntuales locales con caché y recursos precargados según el navegador. Los diagnósticos exactos de M03 se guardan en [metrics.json](../output/playwright/m03/metrics.json).

- Vitest con npm y cronómetro de pared · 14.415 s.
- Build de producción solicitado, con caché · 8.015 s.
- Arranque de Next · 1.534 s. Build del arnés con caché · 8.769 s. Carga con datos · 402 ms.
- Recursos codificados · 665 862 bytes (650.3 KiB). JS 198 748, CSS 14 069, fuentes 39 324, imágenes 410 258 y HTML 3 463 bytes.

Durante el desarrollo el ejecutor aislado de Windows falló al inicializarse. Las operaciones se ejecutaron mediante la vía de aprobación automática disponible. La verificación E2E corrigió un selector de entrada que apuntaba a un enlace de registro y una comprobación de foco que dependía del dispositivo de entrada anterior. La prueba final navega desde el enlace de salto con Tab. El grafo se actualizó con `graphify update .`.

## Archivos

- Ruta y presentación · `src/app/student-dashboard/page.tsx`, `src/components/layout/participant-sidebar.tsx`, `src/components/layout/participant-layout.tsx`, `src/features/participant/dashboard.tsx`, `src/features/participant/dashboard-panels.tsx`, `src/app/globals.css`, `src/styles/participant.css` y `public/assets/participant/halo-{grande,segundo}.svg`.
- Datos y sesión · `src/features/participant/dashboard-api.ts`, `src/features/participant/profile-completion.ts`, `src/features/participant/use-dashboard-resource.ts` y `src/lib/api/client.ts`.
- Verificación · `tests/unit/participant-dashboard.test.tsx`, `tests/e2e/run-m03-e2e.mjs`, `tests/e2e/run-m02a-e2e.mjs`, `tests/e2e/run-m02b-e2e.mjs` y `package.json`.
