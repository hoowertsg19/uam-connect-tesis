# Publicación del aviso y consentimiento

La API es la fuente única: `GET /api/auth/privacy-policy` devuelve contenido de texto plano, versión, responsable, contacto, finalidad, conservación y `registrationAvailable`. La página pública y la casilla Flutter consultan ese endpoint sin credenciales. La casilla empieza desmarcada y conserva la versión que el usuario aceptó; una nueva versión requiere otra aceptación.

Completar exclusivamente con valores aprobados por la institución: `PRIVACY_POLICY_VERSION`, `PRIVACY_RESPONSIBLE`, `PRIVACY_CONTACT_EMAIL`, `PRIVACY_RETENTION_DAYS`, `PRIVACY_PURPOSE`, `PRIVACY_NOTICE_TEXT` y `FRONTEND_URL`. El texto completo debe incluir proveedores y procedimiento de ejercicio de derechos, con aprobación institucional externa. Sólo entonces establecer `PRIVACY_POLICY_APPROVED=true`. No es una aprobación jurídica automatizada.

Con bandera falsa, faltantes, plazo inválido o URL pública inválida, el aviso se identifica como pendiente y el backend rechaza el registro con 503 `PRIVACY_NOT_READY`. Producción requiere HTTPS. Una versión desactualizada produce 409 `CONSENT_OUTDATED`, sin crear la cuenta. La interfaz debe volver a consultar/aceptar el aviso; no debe sustituir silenciosamente la versión del payload.

La publicación es configuración de proceso: reiniciar de forma controlada API/worker al cambiarla. No modificar un texto aprobado manteniendo su versión. Los consentimientos históricos permanecen intactos; no se rellenan ni actualizan masivamente. Una campaña de renovación de consentimiento no forma parte de esta corrección.

Los runners de pruebas usan un aviso explícitamente ficticio, correo desactivado y bases temporales. Esos valores no se exportan a Compose ni al servidor. El ejemplo de piloto mantiene aprobación falsa y campos vacíos. Nunca copiar el aviso de pruebas a un despliegue real.
