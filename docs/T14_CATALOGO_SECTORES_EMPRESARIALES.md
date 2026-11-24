# T14 · Catálogo de sectores empresariales

La referencia compartida vive en `backend_api/src/constants/companySectors.js`. Reúne **22 sectores empresariales y tres etiquetas históricas exclusivas de vacantes**. Cada entrada tiene un identificador estable de la aplicación, un nombre visible y un ámbito. Los identificadores son propios de UAM Connect. La comparación de etiquetas usa Unicode, espacios, mayúsculas y tildes para reconocer variantes ortográficas. La referencia carece de equivalencias semánticas o clasificaciones externas.

## Conciliación con T02

| Identificador | Nombre visible | Decisión |
| --- | --- | --- |
| `tecnologia` | Tecnología | Conservar. Tecnologia era una variante de vacantes. |
| `finanzas` | Finanzas | Conservar como categoría distinta de Intermediación financiera. |
| `salud` | Salud | Reutilizar la coincidencia literal solicitada. |
| `marketing` | Marketing | Conservar. |
| `consumo-masivo` | Consumo Masivo | Conservar. |
| `industria` | Industria | Conservar. |
| `educacion` | Educación | Conservar como categoría distinta de Enseñanza. Educacion era una variante de vacantes. |
| `otros` | Otros | Conservar la categoría general separada de Otros servicios. |
| `tecnologia-y-software` | Tecnología y Software | Conservar separada de Tecnología. |
| `comercio-y-retail` | Comercio y Retail | Conservar separada de Comercio. |
| `salud-y-medicina` | Salud y Medicina | Conservar separada de Salud. |
| `finanzas-y-seguros` | Finanzas y Seguros | Conservar separada de Intermediación financiera. |
| `manufactura-y-produccion` | Manufactura y Producción | Conservar separada de Industria. |
| `servicios-profesionales` | Servicios Profesionales | Conservar separada de Otros servicios. |
| `construccion-e-ingenieria` | Construcción e Ingeniería | Conservar separada de Construcción. |
| `diseno`, `ventas`, `operaciones` | Diseno, Ventas, Operaciones | Conservar en vacantes. Usar el literal histórico Diseno en el catálogo. |
| `administracion-publica` | Administración pública | Añadir. |
| `comercio` | Comercio | Añadir como opción y reutilizar la etiqueta ya presente en datos sintéticos. |
| `construccion` | Construcción | Añadir. |
| `ensenanza` | Enseñanza | Añadir. |
| `intermediacion-financiera` | Intermediación financiera | Añadir. |
| `otros-servicios` | Otros servicios | Añadir. Mantener separadas las etiquetas históricas de texto libre. |
| `transporte-y-almacenamiento` | Transporte y almacenamiento | Añadir. |

**No labora** se mantiene como condición laboral. El alta y los cambios de sector la rechazan y el filtro de oportunidades la excluye.

## Integración y compatibilidad

`GET /api/auth/register/company/sectors` devuelve el sobre habitual y `data: { version, sectors: [{ id, label, scope }] }`. La lectura es pública para servir el registro previo al inicio de sesión. El catálogo es de solo lectura. Las altas y cambios de perfil conservan `sector` textual y la capacidad histórica de guardar una descripción propia del sector. Ese texto no incorpora una opción al catálogo global. Las ediciones de otros datos conservan el sector persistido, incluso si un cliente remite una variante ortográfica de la misma etiqueta.

Los selectores de registro, perfil y edición de vacantes en Flutter y Next.js consultan esa ruta. Los perfiles y borradores conservan su etiqueta guardada como una opción visible durante la carga o una avería. Los enlaces de Flutter validan las etiquetas públicas con un conjunto generado desde el mismo catálogo. Regenerar después de una alta con `node backend_api/scripts/sync-company-sector-links.cjs`.

El catálogo de oportunidades mantiene `filters.sectors`. Las facetas usan el sector de la versión publicada o, en su ausencia, el de la empresa. Deduplican variantes ortográficas y un filtro por un sector público compara la categoría completa. Una consulta histórica parcial sigue funcionando. Los registros de detalle conservan el texto guardado. La administración conserva su búsqueda de empresas por sector y las vistas de lista y detalle. Los reportes existentes agrupan por procesos, estados u otras dimensiones, y las exportaciones conservan sus columnas y totales.

`CompanyProfile.sector` permanece obligatorio y `Job.sector` y `JobVersion.sector` permanecen opcionales. El cambio reutiliza las 32 migraciones existentes y no requiere semillas ni reclasificación. La verificación histórica usa datos sintéticos sobre PostgreSQL 18 desechable. Las etiquetas de empresas reales se preservan sin inspeccionar la base habitual.

## Archivos

- Backend · Catálogo `backend_api/src/constants/companySectors.js`, ruta `src/routes/authRoutes.js`, validación `src/controllers/authController.js` y `src/controllers/companyProfileController.js`, y facetas `src/services/jobCatalogService.js`. Generador `backend_api/scripts/sync-company-sector-links.cjs`.
- Next.js · Consulta compartida `app_web/src/features/company/sector-catalog.tsx`, alta `src/features/auth/components/company-register-view.tsx`, incorporación `src/features/auth/components/company-onboarding-view.tsx`, perfil `src/features/company/profile-page.tsx`, vacantes `src/features/company/vacancies/vacancy-form-workspace.tsx` y retiro de la lista local en `src/features/auth/utils/validation.ts`.
- Flutter · Consulta y presentación de carga `app_movil/lib/core/widgets/company_sector_catalog.dart`, conjunto generado `lib/core/constants/company_sector_links.dart`, política de enlaces `lib/core/web_route_policy.dart` y selectores de registro, perfil y vacantes.
- Evidencia · `backend_api/tests/company_sectors.test.js`, `backend_api/tests/company_sectors_postgres.test.js`, `docs/tests/company-sector-inventory.test.cjs`, `app_movil/test/w02_auth_web_flow_test.dart`, `app_movil/test/web_route_policy_test.dart`, `app_web/tests/unit/company-onboarding-welcome.test.tsx` y `app_web/tests/e2e/run-m02b-e2e.mjs`.
