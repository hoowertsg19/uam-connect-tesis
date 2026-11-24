# T15 · Edición del perfil empresarial

Flutter y Next.js reutilizan el perfil de empresa. El modo de consulta distingue la identidad verificada de los datos ordinarios. **Editar perfil** abre los campos permitidos. Cancelar restaura la versión cargada y guardar envía únicamente los cambios. Ante un conflicto, el formulario conserva el borrador y permite recargar la versión vigente antes de volver a editar.

## Inventario y política

| Campos reales | Política |
| --- | --- |
| `phone`, `sector`, `location`, `officeAddress` | Edición directa. Si se envían deben tener un valor válido. Una dirección histórica vacía puede conservarse omitiendo el campo. |
| `description`, `website` | Edición directa. `null` o texto vacío eliminan el valor. La descripción admite texto plano con saltos de línea. El sitio web admite una URL HTTP(S) sin credenciales, de hasta 2048 caracteres. |
| `companyName`, `nif`, `contactName` | Identidad usada en el registro. Solo lectura en el perfil. La política central separa estos campos para el flujo administrativo posterior. |
| `id`, `userId`, `user`, correo, roles, `approvalStatus`, `rejectionReason` | Propiedad, seguridad y estado institucional. Se modifican exclusivamente por sus flujos autorizados. |
| `notifyNewApplicants`, `notifyJobApproval`, relaciones de vacantes, fotos, seguidores, consentimientos, decisiones y resultados | Se gestionan por sus contratos existentes. |
| `User.profilePictureUrl` | El logotipo conserva sus rutas de carga y retirada, validación y almacenamiento configurado. La actualización de la referencia registra una entrada de auditoría. |
| `profileRevision` | Revisión técnica del perfil. Inicia en cero y se incrementa únicamente en cambios ordinarios efectivos. |

`companyProfilePolicy.js` define la lista estricta de campos, la separación reutilizable y sus validaciones. El teléfono admite entre 7 y 15 dígitos con prefijo y separadores, y un máximo de 20 caracteres. El texto obligatorio se recorta y normaliza en Unicode NFC, sin etiquetas HTML ni controles. La descripción admite hasta 1000 caracteres. La ubicación y la dirección admiten hasta 200 y 250 caracteres, respectivamente.

El sector reutiliza T14, sus etiquetas públicas y el contrato de texto personalizado. Se conserva el literal histórico al reenviar una variante ortográfica de la misma categoría. Una modificación real valida la etiqueta y rechaza `No labora`. La edición toca solo el perfil empresarial. Una vacante o versión publicada con su propio sector conserva ese valor.

## HTTP y concurrencia

| Contrato | Comportamiento |
| --- | --- |
| `GET /api/company/profile` | Devuelve el perfil propio con los campos previos, `website` y `revision`. |
| `PATCH /api/company/profile` y `PUT /api/company/profile` | Aceptan un objeto parcial con los campos ordinarios y el encabezado `X-Company-Profile-Revision`. Los campos omitidos se conservan. |
| `400` | Validación de campos, objeto vacío o atributos desconocidos. |
| `403` | Identidad protegida o falta de autorización. Una petición mixta se rechaza completa. |
| `409` | La revisión quedó obsoleta. La empresa puede consultar y revisar la versión vigente. |
| `428` | Falta la revisión o su formato es inválido. |

La ruta usa la sesión existente, el rol empresarial, el vínculo por `userId` y el estado de empresa aprobada. Prisma aplica una restricción única de `CompanyProfile.userId`. Una cuenta tiene un perfil empresarial, por lo que el contrato deriva el destino de la sesión y no recibe un identificador de empresa.

La actualización condicionada a ID, propietario, autorización y revisión se ejecuta junto a la auditoría en una transacción. `ActivityLog` conserva cuenta, fecha, empresa, acción, nombres de campos y revisión. Los intentos protegidos registran nombres permitidos para auditoría y un recuento de claves desconocidas. Los registros excluyen valores, tokens y referencias de archivos.

El panel administrativo conserva el listado, búsqueda, permisos y bitácora actuales. Su expediente muestra el sitio web como texto. La fase T16 podrá reutilizar la política de campos protegidos. El contrato de T15 carece de solicitudes, decisiones y cambios críticos provisionales.

## Migración y compatibilidad

La migración aditiva `20261120060000_t15_company_profile_editing` añade `website` nullable y `profileRevision` con valor inicial cero. Flutter y Next.js ya envían revisiones. Los clientes anteriores conservan la lectura. Para guardar deben actualizarse al contrato de revisión, incluso si usan la ruta PUT existente.

Las pruebas ejecutan la cadena de 33 migraciones en PostgreSQL 18 desechable, incluidos datos sintéticos creados con las primeras 32 antes de aplicar T15. Se verifica la integridad de vacantes, versiones, postulaciones, pasantías, resultados laborales, reportes y sectores históricos.

## Archivos

- Backend · `backend_api/prisma/schema.prisma`, `backend_api/prisma/migrations/20261120060000_t15_company_profile_editing/migration.sql`, `backend_api/src/services/companyProfilePolicy.js`, `backend_api/src/controllers/companyProfileController.js`, `backend_api/src/routes/companyRoutes.js`, `backend_api/src/services/imageStorage.js`.
- Next.js · `app_web/src/features/company/company-api.ts`, `app_web/src/features/company/profile-draft.ts`, `app_web/src/features/company/profile-page.tsx`, `app_web/src/features/auth/components/company-onboarding-view.tsx`, `app_web/src/features/auth/api/registration-api.ts`, `app_web/src/types/company.ts`, `app_web/src/types/api.ts`.
- Flutter · `app_movil/lib/features/company/providers/company_profile_provider.dart` y `app_movil/lib/features/company/presentation/pages/company_profile_screen.dart`.
- Administración · `web_admin/lib/apiClient.ts` y `web_admin/components/admin/case-detail.tsx`.
- Pruebas · `backend_api/tests/company_profile_policy.test.js`, `backend_api/tests/company_profile_edit_postgres.test.js`, `backend_api/tests/company_sectors_postgres.test.js`, `backend_api/tests/schedule_extraction_postgres.test.js`, `app_web/tests/unit/company-ui-flows.test.tsx`, `app_web/tests/unit/company-onboarding-welcome.test.tsx`, `app_web/tests/e2e/run-m02b-e2e.mjs`, `app_movil/test/company_profile_metrics_test.dart` y `app_movil/test/company_account_surfaces_race_test.dart`.
