# T10.1 · Auditoría final y cierre técnico

**Veredicto: PASS CON PENDIENTES.** La auditoría local verificó el registro, la edición, el cifrado, la consulta autorizada y la recuperación usando datos sintéticos. Se corrigieron dos defectos reproducidos. La activación con datos reales queda pendiente de las decisiones institucionales y controles de operación descritos abajo.

## Matriz de requisitos

| Requisito | Resultado | Evidencia |
| --- | --- | --- |
| Etnicidad y discapacidad opcionales en Flutter y Next.js | PASS. La ausencia o `null` significa sin respuesta. `DECLINED` es una preferencia sin valor, y `DECLARED` requiere texto. Un alta sin respuestas no crea una fila privada. | [Flutter L34](../app_movil/lib/features/student/presentation/widgets/personal_disclosure_input.dart#L34), [Next.js L23](../app_web/src/features/participant/personal-disclosure-input.tsx#L23), [validación L12](../backend_api/src/services/personalProfile.js#L12), [prueba HTTP L180](../backend_api/tests/registration_personal_profile_postgres.test.js#L180) |
| Registro y postulaciones independientes de estos datos | PASS. El alta continúa con almacenamiento deshabilitado. Se realizó una postulación HTTP con una cuenta elegible sin fila privada y un CV sintético referenciado, sin acceso a almacenamiento externo. | [Alta L100](../backend_api/src/controllers/authController.js#L100), [elegibilidad L144](../backend_api/src/services/institutionalRosterSource.js#L144), [postulación L491](../backend_api/src/controllers/participantController.js#L491), [prueba HTTP L193](../backend_api/tests/registration_personal_profile_postgres.test.js#L193) |
| Finalidad antes de guardar e información clara al titular | PASS técnico. Los formularios muestran la finalidad disponible y el carácter opcional. El servidor omite una declaración si falta la finalidad y la interfaz avisa cuando alguna respuesta queda diferida. | [Configuración L40](../backend_api/src/services/personalProfile.js#L40), [guardado L136](../backend_api/src/services/personalProfile.js#L136), [Flutter L81](../app_movil/lib/features/auth/presentation/pages/register_result_screen.dart#L81), [Next.js L647](../app_web/src/features/auth/components/participant-register-view.tsx#L647) |
| Evidencia de consentimiento específico | Pendiente institucional. El alta verifica la aceptación del aviso general del piloto. El sistema no registra una aceptación separada ni la versión exacta de la finalidad que vio el titular. La selección `DECLARED` expresa una respuesta, y `DECLINED` expresa que la persona prefiere no contestar. | [Alta L85](../backend_api/src/controllers/authController.js#L85), [contrato de declaración L12](../backend_api/src/services/personalProfile.js#L12), [auditoría L132](../backend_api/src/services/personalProfile.js#L132) |
| Edición, retirada y acceso exclusivo del titular | PASS. El servidor deriva la cuenta de la sesión autenticada. El `PATCH` conserva campos omitidos, rechaza revisiones antiguas y reemplaza el sobre cifrado al retirar un valor. La lectura de la fila activa y la proyección administrativa reflejan la retirada. | [Rutas de perfil L23](../backend_api/src/routes/profileRoutes.js#L23), [controlador L30](../backend_api/src/controllers/personalProfileController.js#L30), [revisión L152](../backend_api/src/services/personalProfile.js#L152) |
| AES-256-GCM e integridad contra alteraciones | PASS. Clave independiente de 32 bytes, IV aleatorio de 12 bytes, etiqueta de autenticación de 16 bytes y datos asociados ligados a cuenta y revisión. Se alteró un byte del ciphertext y se comprobaron los fallos seguros en GET propio, GET administrativo y PATCH. | [Cifrado L91](../backend_api/src/services/personalProfile.js#L91), [descifrado L99](../backend_api/src/services/personalProfile.js#L99), [prueba de alteración](../backend_api/tests/registration_personal_profile_postgres.test.js) |
| Autorización administrativa, revocación y retiro de finalidad | PASS. Se comprobaron lista explícita, operador activo, correo verificado y nueva consulta tras revocar permiso. El backend omite el campo con finalidad retirada incluso cuando queda una declaración cifrada anterior. El titular mantiene acceso para retirarla. | [Ruta protegida L39](../backend_api/src/routes/adminRoutes.js#L39), [autorización L173](../backend_api/src/services/personalProfile.js#L173), [proyección L197](../backend_api/src/services/personalProfile.js#L197) |
| Cambio de sesión y vistas privadas | PASS. Una respuesta tardía de la credencial anterior se descarta, incluido un 401 en la consulta de disponibilidad. El expediente privado se vuelve a montar con un identificador de sesión opaco. Los tests de participante verifican cancelación de lecturas al cambiar de cuenta. | [Cliente L490](../web_admin/lib/apiClient.ts#L490), [guardia L539](../web_admin/lib/apiClient.ts#L539), [expediente L91](../web_admin/components/admin/participant-case.tsx#L91), [pruebas de sesión](../web_admin/lib/apiClient.test.cjs), [Next.js](../app_web/tests/unit/personal-information.test.tsx) y [Flutter](../app_movil/test/personal_information_editor_test.dart) |
| HTTP, logs, auditoría y superficies empresariales | PASS local. Las respuestas privadas se sirven con `private, no-store`. El alta y el OTP devuelven estados sin valores. La bitácora guarda actor, sujeto y acción. Se verificaron candidatura, historial, notificaciones, reportes y archivos PDF/XLSX con datos sintéticos. | [HTTP privado L9](../backend_api/src/controllers/personalProfileController.js#L9), [error normalizado](../backend_api/src/utils/logFailure.js), [bitácora L132](../backend_api/src/services/personalProfile.js#L132), [regresión L257](../backend_api/tests/private_personal_profile_postgres.test.js#L257) |
| Clave o tabla ausentes y recuperación de respaldo | PASS local. La capacidad se deshabilita sin bloquear el alta. Se recuperó una clave sintética desde un sobre cifrado y se restauró un respaldo PostgreSQL cifrado en una segunda base aislada. Se leyeron las declaraciones esperadas y se comprobaron el historial de 31 migraciones y la auditoría restaurada. | [Disponibilidad L124](../backend_api/src/services/personalProfile.js#L124), [restauración L21](../backend_api/tests/registration_personal_profile_postgres.test.js#L21), [custodia](T10_PERFIL_PERSONAL_PRIVADO.md#custodia-de-la-clave-y-simulacro-t101) |

## Defectos reproducidos y corregidos

| Defecto | Causa y corrección | Reproducción |
| --- | --- | --- |
| D1 · La declaración seguía visible al retirar su finalidad | La proyección administrativa comprobaba correo y rol, pero omitía la condición de finalidad vigente. Ahora el servidor retira esa propiedad para todas las cuentas. Web Admin muestra «Consulta suspendida» y reserva «Sin respuesta» para un campo disponible con valor `null`. | Falló la aserción de ausencia del campo con la configuración retirada. La repetición confirmó ausencia, acceso del titular y retirada efectiva. [Servicio L197](../backend_api/src/services/personalProfile.js#L197) · [Web Admin L115](../web_admin/components/admin/participant-case.tsx#L115) |
| D2 · Un 401 anterior podía cerrar la sesión nueva | La disponibilidad privada usaba el cliente general sin capturar la sesión inicial. Ahora aplica la misma comprobación que la consulta de valores, antes de resolver un 401. El panel descarta también la vista abierta al cambiar de sesión. | La primera ejecución eliminó el token vigente de prueba. La siguiente conservó la sesión nueva y descartó la respuesta anterior. Una prueba adicional cubrió cambio entre pestañas y cierre de sesión. [Cliente L1270](../web_admin/lib/apiClient.ts#L1270) · [pruebas](../web_admin/lib/apiClient.test.cjs) |

## Resultados de verificación

| Superficie | Resultado final |
| --- | --- |
| PostgreSQL 18.3 y API T10.1 | 11 escenarios aprobados. También se ejecutó la variante con un segundo clúster para restaurar el respaldo completo y comprobar la lectura tras recuperar la clave. |
| Regresión T10 | 30 pruebas aprobadas, incluyendo candidatura empresarial, privacidad, sesión, concurrencia y extracción de archivos. |
| Flutter | 15 pruebas aprobadas. Análisis estático focalizado sin incidencias. |
| Next.js | 17 pruebas aprobadas. Typecheck y lint focalizado aprobados. |
| Web Admin | 67 pruebas aprobadas. Typecheck y lint focalizado aprobados. |

Las dos pruebas de reproducción fallaron antes de la corrección y pasaron después. Los errores controlados por clave incorrecta o ciphertext alterado fueron resultados esperados. Las verificaciones sobre datos reales, el gestor institucional de secretos y la infraestructura de producción quedan fuera de esta auditoría.

## Archivos de esta auditoría

- Backend · [personalProfile.js](../backend_api/src/services/personalProfile.js), [pruebas T10.1](../backend_api/tests/registration_personal_profile_postgres.test.js) y [regresión T10](../backend_api/tests/private_personal_profile_postgres.test.js).
- Web Admin · [apiClient.ts](../web_admin/lib/apiClient.ts), [participant-case.tsx](../web_admin/components/admin/participant-case.tsx) y [apiClient.test.cjs](../web_admin/lib/apiClient.test.cjs).
- Documentación · [Contrato T10](T10_PERFIL_PERSONAL_PRIVADO.md) y este informe.

## Riesgos y decisiones institucionales pendientes

1. La UAM debe aprobar por separado la finalidad de cada campo y determinar si requiere una aceptación específica. Si la requiere, debe definir el texto, su versión, la evidencia a conservar y el procedimiento de retirada. La aceptación general del piloto y la elección de una categoría están implementadas como hechos distintos.
2. La UAM debe designar y revisar los operadores autorizados. La revocación se aplica a nuevas solicitudes. Una respuesta que ya llegó a un operador no puede retractarse del navegador mediante la API.
3. Al retirar una finalidad, la consulta administrativa se suspende. La UAM debe definir la retención de registros ya cifrados, el tratamiento ante nuevas finalidades y la retención de respaldos con versiones anteriores. Antes de devolver un respaldo al servicio hay que reconciliar las retiradas ocurridas después de la copia según esa decisión.
4. Antes de activar datos reales, falta configurar el gestor de claves aprobado, verificar HTTPS y comprobar la exclusión de cuerpos sensibles en logs y trazas del proxy y del monitoreo. La recuperación que pasó aquí fue sintética, con herramienta PostgreSQL nativa y un envoltorio de prueba.

La configuración para activación comprende la migración existente de T10, `PRIVATE_PERSONAL_PROFILE_ENABLED`, `PRIVATE_PERSONAL_PROFILE_KEY`, `PRIVATE_PERSONAL_PROFILE_ADMIN_READERS` y los textos aprobados en `PRIVATE_PERSONAL_PROFILE_ETHNICITY_PURPOSE` y `PRIVATE_PERSONAL_PROFILE_DISABILITY_PURPOSE`. Los textos siguen vacíos en la configuración de ejemplo.

## Entorno y recomendación

Las operaciones con datos y las migraciones se limitaron a clústeres de prueba en loopback con puertos distintos de 5432, nombres de prueba y propietarios sin rol de superusuario. La base habitual `127.0.0.1:5432/bolsa_trabajo` quedó intacta. Se retiraron únicamente los clústeres y archivos creados para esta auditoría. El trabajo quedó local y se preservaron los cambios previos.

**Se puede comenzar T10.2 en desarrollo local con datos sintéticos**, siempre que su alcance sea independiente de las decisiones institucionales anteriores. La recolección real requiere que la UAM resuelva esos pendientes. T10.2 queda sin iniciar en esta ejecución.
