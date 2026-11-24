# T01 · Contrato de identidad académica

T01 define modelos de intercambio y escenarios sintéticos para la nueva iteración de UAM Connect. El módulo Zod valida estos escenarios en memoria. El contrato se mantendrá fuera del arranque de Express y de los clientes hasta que sus tareas de integración se ejecuten. [Tipos validables](../backend_api/contracts/academicIdentity.cjs) · [Fixture compartida](../backend_api/tests/fixtures/academic-identity.json) · [Pruebas](../backend_api/tests/academic_identity_contract.test.js)

## Identidad, matrícula y promedio

| Concepto | Contrato |
|---|---|
| Persona | `userId` y CIF identifican una sola cuenta. El CIF contiene ocho caracteres del 0 al 9. Los ceros iniciales forman parte del valor. El perfil y el CV vigente pertenecen a la cuenta. La postulación puede conservar un CV anterior. |
| Matrícula | Una persona puede tener varias matrículas con distintos `programCode`. El código estable procede del catálogo institucional. El nombre visible puede cambiar sin cambiar el código. Cada matrícula tiene un identificador y su propio estado. |
| Estado por matrícula | T01 usa `ACTIVE`, `ALUMNI`, `GRADUATED` e `INACTIVE` como vocabulario de prueba. Una carrera activa puede coexistir con otra en estado de egreso. El estado de la cuenta y el estado académico de una matrícula se tratan por separado. |
| Promedio verificado | `verifiedGrade` es `null` cuando falta el dato. Un promedio disponible incluye valor decimal como texto, código de escala, período y versión del padrón. El valor `"0"` es un valor presente. La vigencia y el rango dependen de la escala institucional. |

## Postulación, pasantía y resultado laboral

| Estado del compromiso | Regla |
|---|---|
| `ACCEPTED_PENDING_START` | Aceptar una postulación a pasantía crea el compromiso y reserva el cupo personal desde ese momento. |
| `ACTIVE` | El inicio mantiene la reserva. Con una reserva vigente se bloquean nuevas postulaciones a otras pasantías y la aceptación de postulaciones a pasantías anteriores. Las postulaciones a empleos ordinarios siguen permitidas. |
| `COMPLETED` | La finalización libera la reserva personal. Si es curricular, la matrícula queda inhabilitada para otra pasantía curricular. Otra matrícula puede optar a una pasantía según su elegibilidad. |
| `CANCELLED` | Se conserva el historial. El estado representa una cancelación resuelta que libera la reserva. La autoridad, los criterios y el trámite de cancelación quedan pendientes. |

`ApplicationStatus` conserva `PENDING`, `REVIEWING`, `ACCEPTED`, `REJECTED` y `WITHDRAWN`. El escenario nuevo exige un compromiso por postulación a pasantía aceptada. Cada compromiso curricular referencia una matrícula de la persona. Los expedientes históricos anteriores a este contrato requerirán conciliación en la tarea de integración.

El resultado laboral se registra después de finalizar la pasantía. `null` representa un resultado pendiente. `HIRED` contiene la fecha de contratación y puede incluir el cargo. `NOT_HIRED` expresa el resultado de no contratación. Registrar cualquiera de los dos conserva el estado de la postulación. Las pruebas de T01 detectan dos compromisos en un mismo escenario. La protección transaccional entre empresas corresponde a T07.

## Permisos y suspensión

| Acción | Condición |
|---|---|
| Consultar identidad, matrículas y promedio propios | Participante titular de la cuenta. |
| Consultar candidaturas o registrar resultado laboral | Reclutador de la empresa de la postulación, con la empresa operativa y los permisos correspondientes. Registrar el resultado requiere una pasantía finalizada. |
| Consultar promedio desde una candidatura | Empresa operativa con postulación propia y autorización aplicable a esa empresa, postulación y matrícula. El promedio debe coincidir con la fuente verificada. La respuesta académica contiene valor, escala y período. El identificador interno del padrón y los datos personales sensibles quedan fuera. |
| Dar seguimiento a pasantías activas de una empresa suspendida | Administración con permiso de seguimiento. La suspensión conserva las relaciones y el historial. La pasantía activa conserva su reserva y requiere revisión administrativa. |
| Cambiar CIF, resolver cancelación o liquidar excepciones | Requiere autorización administrativa explícita y auditoría. Las operaciones pendientes de definición quedan denegadas en T01. |

`ACTIVE` y `SUSPENDED` expresan estado operativo de la empresa. El estado de aprobación inicial conserva su contrato. La autorización de promedio se ejemplifica con `GRANTED` y `REVOKED`. Los casos sin autorización aplicable omiten `verifiedGrade` en la vista empresarial.

## Compatibilidad y decisiones pendientes

| Superficie vigente | Compatibilidad de T01 |
|---|---|
| `/api/auth/login`, `/api/auth/forgot-password` y recuperación | Los clientes actuales conservan el contrato de correo. El login por CIF se integra posteriormente. El correo de cualquier dominio queda en la última etapa. |
| `/api/auth/institutional-check` y `/api/admin/institutional-records` | El estado singular sigue siendo `STUDENT` o `ALUMNI`. El importador vigente rechaza CIF repetidos y la consulta devuelve una sola coincidencia. La proyección heredada se conserva en la fixture. El padrón multicarrera y la regla de proyección de estados mixtos quedan para la integración. |
| `/api/profile/student` | Flutter y Next.js conservan `cif`, `major` y la referencia al CV. El modelo nuevo de carreras es independiente de ese perfil de transporte. |
| Postulaciones y operaciones de empresa | Los contratos existentes de Flutter, Next.js y web_admin conservan sus rutas, estados y envoltorio HTTP. Los vínculos con matrícula, pasantía y estado operativo se integrarán en sus tareas correspondientes. |

La UAM debe confirmar el catálogo y los estados académicos oficiales, la escala y la vigencia del promedio, el alcance y duración de su autorización, la autoridad para resolver cancelaciones y las acciones concretas sobre pasantías de empresas suspendidas. El código y los valores de ejemplo son sintéticos. La figura del reclutador multiempresa y la transición del padrón pertenecen a etapas posteriores.
