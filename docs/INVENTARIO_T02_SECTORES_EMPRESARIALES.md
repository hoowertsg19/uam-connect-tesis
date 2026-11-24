# T02 · Inventario de sectores empresariales

Los selectores contienen **20 etiquetas literales**. El inventario baja a **18** al comparar mayúsculas, espacios y tildes. Estas cifras describen opciones del código. Como la API acepta texto, los sectores guardados pueden incluir otros valores. La comparación usa los ocho nombres del seguimiento de graduados comunicados en el plan maestro. La inspección local encontró referencias sintéticas de sectores, y la plantilla original y el conjunto real de valores distintos quedan por cotejar.

## Inventario

| Superficie | Etiquetas actuales |
|---|---|
| Next.js · registro, incorporación, perfil y vacantes | `Tecnología`, `Finanzas`, `Salud`, `Marketing`, `Consumo Masivo`, `Industria`, `Educación`, `Otros` |
| Flutter · registro móvil y web | `Tecnología`, `Finanzas`, `Salud`, `Marketing`, `Consumo Masivo`, `Industria`, `Educación`, `Otros` |
| Flutter · perfil de empresa y filtros permitidos en enlaces web | `Tecnología y Software`, `Comercio y Retail`, `Salud y Medicina`, `Educación`, `Finanzas y Seguros`, `Manufactura y Producción`, `Servicios Profesionales`, `Construcción e Ingeniería`, `Otros` |
| Flutter · creación y edición de vacantes | `Tecnologia`, `Finanzas`, `Marketing`, `Diseno`, `Ventas`, `Educacion`, `Salud`, `Operaciones` |

- **Backend y Prisma.** `CompanyProfile.sector` es texto obligatorio. `Job.sector` y `JobVersion.sector` son textos opcionales. El alta empresarial valida texto no vacío después de recortarlo. La edición admite texto de 2 a 80 caracteres. Las vacantes conservan su propio sector y la versión publicada conserva el suyo. Se encontraron migraciones de columnas de texto. El esquema carece de un catálogo relacional o enumerado de sectores. [Esquema](../backend_api/prisma/schema.prisma) · [Alta](../backend_api/src/controllers/authController.js) · [Edición](../backend_api/src/controllers/companyProfileController.js) · [Vacantes](../backend_api/src/services/vacancyService.js)
- **Catálogo de oportunidades.** Los selectores para participantes consumen `filters.sectors` de la API. El backend agrega etiquetas de vacantes publicadas como valores literales. La búsqueda se compara sin tildes y admite el sector empresarial como respaldo cuando falta el de la oferta. Ese respaldo puede producir resultados para sectores que no aparecen como opciones en el selector. Dos variantes ortográficas pueden aparecer a la vez como opciones. [Backend](../backend_api/src/services/jobCatalogService.js) · [Next.js](../app_web/src/features/participant/job-catalog.tsx) · [Flutter](../app_movil/lib/features/student/presentation/widgets/v2_participant_catalog.dart)
- **web_admin.** El apartado Empresas muestra el sector persistido en lista y detalle. La búsqueda de la API lo incluye como texto. El panel carece de una lista propia de opciones y de un selector de sectores en reportes. [Listado](../web_admin/components/admin/management-list.tsx) · [Detalle](../web_admin/components/admin/case-detail.tsx) · [Búsqueda](../backend_api/src/services/adminManagement.js) · [Reportes](../web_admin/app/dashboard/reportes/page.tsx)
- **Datos de referencia.** `Comercio` ya aparece literalmente en fixtures, incluidas las de alta empresarial. También se observan `Servicios`, `Banca y Tecnología` y `Tecnología Financiera` en pruebas. Son ejemplos de texto libre, sin evidencia de que haya empresas reales con esos valores. [Fixtures web](../app_web/tests/e2e/run-m02a-e2e.mjs) · [Casos de aceptación](../backend_api/tests/thesis_acceptance.test.js)

## Comparación con seguimiento de graduados

| Sector solicitado | Evidencia actual | Decisión T02 |
|---|---|---|
| Administración pública | Sin coincidencia en selectores ni en las referencias sectoriales inspeccionadas. | **Alta propuesta.** Cotejar los valores históricos antes de crearla. |
| Comercio | Texto exacto en fixtures. Flutter ofrece Comercio y Retail. | **Reutilizar la etiqueta Comercio** como opción del catálogo compartido. Confirmar el alcance de Comercio y Retail antes de declararlo alias. Ventas describe una función y se conserva por separado. |
| Construcción | Flutter ofrece Construcción e Ingeniería. | **Equivalencia pendiente.** Ingeniería puede abarcar actividades distintas. Mantener ambas como opciones distintas si la UAM confirma que representan actividades diferentes. |
| Enseñanza | Educación en perfiles y Educacion en vacantes Flutter. | **Equivalencia pendiente.** Educación/Educacion es una variante ortográfica segura. Confirmar si Enseñanza comprende todo lo que la UAM clasifica como Educación. |
| Intermediación financiera | Finanzas y Finanzas y Seguros. Las fixtures contienen Banca y Tecnología y Tecnología Financiera. | **Equivalencia pendiente.** La categoría solicitada puede ser más estrecha. Conservar finanzas, seguros y actividades combinadas hasta aprobar el alcance. |
| Otros servicios | Otros y Servicios Profesionales en selectores. Servicios en fixtures. | **Alta condicional.** Definir la categoría residual de servicios. Otros es una entrada genérica y Servicios Profesionales es una categoría específica. |
| Salud | Coincidencia literal en Next.js, registro Flutter y vacantes Flutter. El perfil Flutter ofrece Salud y Medicina. | **Reutilizar Salud.** Proponer Salud y Medicina como alias de búsqueda, sujeto a aprobación. |
| Transporte y almacenamiento | Sin coincidencia en selectores ni en las referencias sectoriales inspeccionadas. | **Alta propuesta.** Cotejar los valores históricos antes de crearla. Operaciones se conserva como etiqueta de vacante separada. |

**No labora** pertenece al estado laboral del seguimiento de graduados. Debe quedar fuera del catálogo sectorial, sus selectores y sus alias.

Las únicas equivalencias aptas para comparación automática con la evidencia actual son `Tecnologia` ↔ `Tecnología` y `Educacion` ↔ `Educación`, además de diferencias de mayúsculas y espacios. La normalización sirve para detectar coincidencias. Los valores originales se conservan. `Diseno` es una etiqueta vigente de vacantes. Diseño es una variante ortográfica posible si aparece en los datos, sin necesidad de crear otra opción.

## Estrategia aditiva para T14

1. Obtener un inventario de valores distintos de empresa, vacante y versión publicada a partir de una exportación autorizada o copia aislada. Registrar únicamente etiquetas y recuentos por origen. Comparar las claves normalizadas antes de proponer altas. Preservar valores históricos sin correspondencia.
2. Publicar un catálogo de referencia común con códigos estables, etiquetas y alias aprobados. Si ya existe una etiqueta equivalente, reutilizarla. Mantener los campos HTTP `sector` como texto y los selectores de vacante separados por contexto cuando expresen perfiles funcionales como Ventas u Operaciones. Validar que una segunda carga del catálogo produce los mismos códigos y opciones.
3. Hacer que Flutter y Next.js consuman la misma referencia conservando la etiqueta guardada en registro, perfil y borradores. Flutter compara el valor del borrador contra su lista sin plegar acentos ni añadir opciones desconocidas. Un borrador con `Tecnología` puede abrirse sin selección en Flutter. Next.js preserva los valores ajenos a su lista en perfil e incorporación, y su selector de vacante necesita el mismo respaldo para valores históricos.
4. Mantener `filters.sectors` como faceta de publicaciones disponibles. Probar alias aprobados y el valor del enlace al pasar entre Flutter y Next.js en M07. Flutter aplica una lista permitida de sectores para enlaces compartibles. Next.js admite el parámetro `sector` en el retorno a Flutter. Incorporar las opciones públicas aprobadas a la política Flutter sin ampliar el paso de texto arbitrario en URL.
5. Verificar en datos sintéticos que se conservan empresas, borradores y versiones publicadas, incluidas etiquetas desconocidas. Probar cero duplicados por clave ortográfica, separación de No labora, catálogo con y sin sector de vacante, publicación RN-10 y lectura en web_admin. Los alias semánticos se activan únicamente después de su aprobación.

## Archivos previstos para T14

| Superficie | Archivos y cambio esperado |
|---|---|
| Backend | Añadir la referencia compartida bajo [servicios](../backend_api/src/services). Revisar [rutas empresariales](../backend_api/src/routes/companyRoutes.js) para exponer el catálogo y [filtros de oportunidades](../backend_api/src/services/jobCatalogService.js) si se aprueba el uso de alias de búsqueda. [Alta](../backend_api/src/controllers/authController.js), [perfil](../backend_api/src/controllers/companyProfileController.js) y [vacantes](../backend_api/src/services/vacancyService.js) son puntos de compatibilidad del campo textual. La propuesta inicial usa referencia versionada en código y conserva Prisma. |
| Flutter | Sustituir las listas locales de [registro](../app_movil/lib/features/auth/presentation/pages/company_register_step1_screen.dart), [perfil](../app_movil/lib/features/company/presentation/pages/company_profile_screen.dart) y [vacantes](../app_movil/lib/features/company/presentation/pages/create_vacancy_screen.dart) por la referencia compartida con respaldo local compatible. Ajustar los sectores permitidos en [política de rutas](../app_movil/lib/core/web_route_policy.dart) y comprobar el consumidor de facetas. |
| Next.js | Reemplazar la fuente en [validación](../app_web/src/features/auth/utils/validation.ts) y adaptar consumidores en [registro](../app_web/src/features/auth/components/company-register-view.tsx), [incorporación](../app_web/src/features/auth/components/company-onboarding-view.tsx), [perfil](../app_web/src/features/company/profile-page.tsx) y [formulario de vacante](../app_web/src/features/company/vacancies/vacancy-form-workspace.tsx). Comprobar [retorno M07](../app_web/src/lib/legacy-navigation.ts). |
| web_admin | La visualización actual consume texto y puede conservarse. Cubrir con pruebas de [listado](../web_admin/components/admin/management-list.tsx), [detalle](../web_admin/components/admin/case-detail.tsx) y [búsqueda de empresas](../backend_api/src/services/adminManagement.js). Un selector administrativo requeriría alcance propio. |

**Aprobaciones pendientes.** Confirmar los límites de Comercio y Retail, Construcción e Ingeniería, Educación frente a Enseñanza, Intermediación financiera frente a Finanzas y Seguros, Otros servicios y Salud y Medicina. Obtener valores históricos distintos y la plantilla de seguimiento antes de consolidar el catálogo.

## Verificación

Pasaron 32 pruebas y fallaron 0. Se ejecutaron 4 comprobaciones del inventario, 5 pruebas del catálogo backend, 20 de navegación y vacantes en Next.js y 3 de filtros, registro y borradores en Flutter. La revisión de web_admin fue estática. Las comprobaciones del inventario contrastan las listas con el código y ejercitan las facetas con vacantes sintéticas en memoria. [Pruebas de análisis](./tests/company-sector-inventory.test.cjs)
