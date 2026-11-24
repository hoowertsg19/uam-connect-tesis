# Gmail SMTP — configuración temporal de la demo

Decisión confirmada por el usuario el 26 de octubre de 2026: utilizar Gmail SMTP sin dominio propio para las pruebas de la tesis. La arquitectura de despliegue propuesta conserva Resend; la implementación temporal de pruebas se documenta como Express/Nodemailer → SMTP/TLS → Gmail.

## Preparación privada

Usar preferentemente una cuenta dedicada al proyecto. Activar verificación en dos pasos y crear una contraseña de aplicación nueva. En cuentas institucionales la disponibilidad depende de sus políticas. No utilizar la contraseña normal de Google ni compartir la contraseña de aplicación en el chat. Las credenciales expuestas durante el diagnóstico anterior deben sustituirse.

Fuentes: https://support.google.com/accounts/answer/185833?hl=en y https://support.google.com/mail/answer/7126229?hl=es.

Reemplazar o completar estas variables localmente en `backend_api/.env`, sin duplicarlas:

```dotenv
MAIL_MODE=smtp
SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_USER=TU_CUENTA_GMAIL
SMTP_PASS=NUEVA_CONTRASENA_DE_APLICACION_SIN_ESPACIOS
MAIL_FROM="UAM Connect <TU_CUENTA_GMAIL>"
```

El remitente debe corresponder a la cuenta autenticada. La cuenta remitente puede ser distinta del correo institucional del participante que recibe el OTP.

## Comprobación sin envío

Desde `backend_api` ejecutar:

```powershell
npm run mail:verify
```

El comando carga configuración como el backend, comprueba conexión y autenticación, y no consulta la base de datos, procesa colas ni envía mensajes. No muestra direcciones, contraseñas, respuestas SMTP crudas ni el objeto retornado por dotenv.

Resultados:

- `SMTP_VERIFIED`: conexión y autenticación correctas. No demuestra recepción en bandeja.
- `MAIL_DISABLED`: falta activar `MAIL_MODE=smtp`.
- `SMTP_CONFIGURATION_REQUIRED`: faltan variables necesarias.
- `SMTP_AUTH_FAILED`: revisar la cuenta, su acceso permitido y la contraseña de aplicación nueva.
- `SMTP_TIMEOUT`, `SMTP_DNS_FAILED`, `SMTP_CONNECTION_FAILED`: revisar conectividad, host, puerto y políticas de red.
- `SMTP_VERIFICATION_FAILED`: error no clasificado; compartir sólo este código para diagnosticar.

## Activación y prueba funcional

Después de confirmar conexión, detener las instancias antiguas de API/worker y arrancar desde `backend_api`, en dos terminales:

```powershell
npm run dev
```

```powershell
npm run notification:worker
```

Ambos deben volver a cargar la configuración nueva. El worker procesa correos encolados, incluidos los previamente bloqueados. Solicitar un código nuevo desde la app y usar sólo el más reciente; los anteriores pueden estar vencidos o invalidados. El destinatario debe ser un correo real, accesible y coincidente con su fila del padrón. El formato de correo del Excel sintético no crea buzones reales.

Gmail mantiene límites y controles de envío; esta configuración es para la demo y debe reevaluarse para el despliegue definitivo.
