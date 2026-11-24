# Identidad de comunicaciones y reportes

Las exportaciones y correos comparten el color institucional `#0099A8`, el jaguar de UAM Connect, Poppins y una jerarquía de títulos, cifras y notas. Los recursos están dentro de `src/assets`, por lo que también se incluyen en la imagen Docker sin depender de las carpetas de la app móvil.

## Reportes

- Excel institucional: resumen de indicadores, detalle completo con filtros y distribución por carrera. Se conservan las cifras de los seis grupos del contrato original.
- Excel de empresa: resumen del reclutamiento y detalle de todas sus vacantes, sin información de otras empresas.
- PDF institucional: Poppins incorporada, tildes y ñ, tablas con filas alternas, encabezados de continuación, pie y número de página. Los filtros y los datos se conservan incluso cuando requieren varias páginas.
- Excel declara Poppins en las celdas y el pie de impresión; Excel necesita tener la fuente instalada para representarla. El archivo XLSX no incorpora fuentes.

## Correos

`src/utils/emailTemplates.js` es el renderizador compartido del trabajador de notificaciones y de las funciones de envío heredadas. Incluye HTML adaptable y alternativa de texto. Los valores recibidos se escapan y los botones sólo aceptan enlaces HTTP/HTTPS.

Los códigos, credenciales temporales y datos de seguridad siguen cifrados en la cola. Sólo se descifran al enviar; ni el HTML ni los códigos se almacenan en el buzón de la aplicación. Tras el envío se elimina el contenido de seguridad. El logo se adjunta como imagen inline en memoria. Se conserva la prohibición de enviar CV/PDF por correo.

Poppins se solicita cuando el cliente admite fuentes web y se define como primera opción en los estilos. Gmail, Outlook y otros clientes pueden sustituirla por una fuente compatible según sus restricciones.

## Vista previa y envío de prueba

```powershell
cd backend_api
npm run design:previews
npm run mail:verify
npm run mail:previews -- --send --to tu-correo@ejemplo.com
```

`design:previews` genera muestras con datos ficticios en `outputs/communications-preview`. La orden de envío exige un único destinatario explícito, usa el SMTP de la app y no consulta usuarios ni procesa la cola real. No ejecutar de nuevo salvo que se quiera recibir otra serie de 13 correos.

El catálogo cubre verificación de estudiante/egresado, recuperación de participante/empresa/administrador, solicitud de empresa recibida/aprobada/no aprobada, recordatorio de vacante y resumen semanal. Además muestra la recuperación por enlace heredada, la plantilla de seguimiento de postulaciones y el aviso general. Diseñar estas últimas no habilita correos nuevos ni cambia las preferencias de notificación.

## Comprobación del 31 de octubre de 2026

- 186 pruebas de backend aprobadas, con PostgreSQL temporal y eliminado al finalizar; comprobación adicional de los exportadores, seguridad, trabajador y plantillas tras ajustes visuales.
- Las 13 plantillas se comprobaron a 320, 430 y 1200 px sin desbordamientos; los PDF y las cinco hojas de las muestras Excel fueron renderizados y revisados.
- Se enviaron 13 ejemplos numerados por SMTP y se confirmó la presencia de los 13 en la bandeja de entrada de la cuenta destinataria conectada. No se cambiaron cuentas ni procesos reales.
