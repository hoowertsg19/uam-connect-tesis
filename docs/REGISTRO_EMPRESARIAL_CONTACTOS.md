# Registro empresarial y datos de contacto

El registro solicita un nivel académico y el teléfono personal de la persona reclutadora. Los datos de empresa incluyen el teléfono corporativo y una extensión opcional.

| Campo JSON | Registro nuevo | Edición del perfil |
| --- | --- | --- |
| phone | Teléfono personal obligatorio | Conserva su significado y el valor histórico |
| recruiterAcademicLevel | Código obligatorio del catálogo | Se puede completar en empresas existentes |
| corporatePhone | Teléfono corporativo obligatorio | Se puede completar en empresas existentes |
| phoneExtension | Cadena opcional de uno a diez dígitos | Se puede modificar o eliminar con null |

Una extensión como **0042** conserva sus ceros. El teléfono admite un prefijo internacional y entre 7 y 15 dígitos. La API valida los campos de registro y las modificaciones del propietario. Una extensión requiere un teléfono corporativo.

| Código | Nivel académico |
| --- | --- |
| SECONDARY | Secundaria |
| HIGHER_TECHNICAL | Técnico superior |
| UNIVERSITY_IN_PROGRESS | Universitario en curso |
| BACHELOR_ENGINEERING | Licenciatura / Ingeniería |
| SPECIALIZATION | Especialización |
| MASTERS | Maestría |
| DOCTORATE | Doctorado |
| OTHER | Otro |

El propietario consulta y actualiza estos datos en su perfil. Administración los consulta en el expediente de revisión. El perfil público y las respuestas de catálogo seleccionan únicamente los campos de presentación de la empresa. El registro requiere el aviso de privacidad vigente.

## Migración y despliegue

**20261125000000_company_registration_contacts** agrega tres columnas anulables a CompanyProfile y valida en PostgreSQL los códigos académicos y el formato de la extensión. No se asignan valores a las empresas existentes. El proceso debe comprobar un respaldo recuperable, aplicar la migración con el rol migrador y verificar el historial de Prisma antes de promover la API. La revisión anterior de la API puede operar con el esquema ampliado.

Tras la API, actualizar el portal web y el panel administrativo. Los APK deben compilarse para ARM64 y x86_64. El alta completa se prueba con un aviso sintético aprobado en un laboratorio aislado.
