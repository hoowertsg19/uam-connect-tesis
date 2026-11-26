# Registro empresarial y datos de contacto

El registro solicita un cargo, un nivel académico y el teléfono personal de la persona reclutadora. Los datos de empresa incluyen el teléfono corporativo y una extensión opcional.

| Campo JSON | Registro nuevo | Edición del perfil |
| --- | --- | --- |
| phone | Teléfono personal obligatorio | Conserva su significado y el valor histórico |
| recruiterJobTitle | Texto obligatorio de 2 a 100 caracteres | Se puede completar en empresas existentes |
| recruiterAcademicLevel | Código obligatorio del catálogo | Se puede completar en empresas existentes |
| corporatePhone | Teléfono corporativo obligatorio | Se puede completar en empresas existentes |
| phoneExtension | Cadena opcional de uno a diez dígitos | Se puede modificar o eliminar con null |

El cargo se guarda como texto libre. Se recortan espacios externos y se colapsan los internos. La API rechaza caracteres de control.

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

**20261125010000_recruiter_title_and_participant_deactivation** agrega el cargo anulable en CompanyProfile y la fecha de desactivación anulable en User. No rellena ninguno de los campos. El alta nueva exige el cargo y el perfil permite agregarlo manteniendo el acceso de las cuentas anteriores.

Tras la API, actualizar el portal web y el panel administrativo. Los APK deben compilarse para ARM64 y x86_64. El alta completa se prueba con un aviso sintético aprobado en un laboratorio aislado.

## Desactivación administrativa de participantes

Desde **Usuarios**, buscar el CIF, abrir **Desactivar cuenta** en la fila del participante y escribir los ocho dígitos que muestra el diálogo. El panel indica el nombre, correo y rol seleccionados. La API requiere una sesión ADMIN y una coincidencia exacta entre el identificador de cuenta y el CIF confirmado.

El corte registra la fecha, incrementa la versión de autenticación, revoca todas las sesiones y consume sus credenciales de renovación en una sola transacción. La bitácora registra al operador y a la cuenta afectada. Se conservan el padrón, el resultado institucional y los documentos y postulaciones del participante. Repetir la misma operación devuelve la fecha previa. La desactivación no puede revertirse mediante las acciones de cotejo o aprobación institucional.
