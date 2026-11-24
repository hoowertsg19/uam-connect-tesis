# T13 · Importación del horario con IA

Flutter y Next.js presentan la acción **Importar horario con IA** en Horarios y disponibilidad. El participante selecciona una copia de la tabla, comprueba el nombre, formato y tamaño, confirma que preparó el archivo solo con el horario y autoriza expresamente el envío. La propuesta distingue los valores detectados, los campos sin reconocer, las ambigüedades y las correcciones del participante.

El editor permite quitar o añadir bloques, completar sus datos y revisar coincidencias con las clases y la disponibilidad ya declarada. La carrera se sugiere por coincidencia inequívoca del nombre o código con una matrícula vigente de T05. El período debe coincidir con uno disponible en esa matrícula. Las cuentas históricas conservan el modo de T12. Los valores horarios ambiguos quedan por completar. Los intervalos se verifican en `America/Managua`, con las reglas de intervalos semiabiertos de T12.

## Proveedor y configuración

El proveedor se inyecta detrás de una interfaz y utiliza el SDK y el cliente de Gemini existentes. El adaptador real requiere las dos habilitaciones y configuración explícita en un entorno permitido por la política del piloto.

| Variable | Valor inicial o requisito |
| --- | --- |
| `ACADEMIC_SCHEDULE_AI_ENABLED` | `false` por defecto. |
| `AI_EXTERNAL_ENABLED` | Debe autorizar la IA externa en el entorno. |
| `ACADEMIC_SCHEDULE_GEMINI_API_KEY` | Credencial dedicada autorizada, ausente por defecto. |
| `ACADEMIC_SCHEDULE_GEMINI_MODEL` | Identificador explícito de un modelo multimodal autorizado. |

El entorno de producción mantiene la política del piloto para IA externa. Las pruebas locales usan documentos sintéticos, un proveedor simulado en HTTP y Chromium y un cliente inyectado y el SDK instalado con el transporte HTTP interceptado para verificar el adaptador sin red. El modelo recibe únicamente instrucciones de extracción y las imágenes codificadas en línea. [Entrada de imágenes y salida estructurada de Gemini](https://ai.google.dev/gemini-api/docs/image-understanding).

## Documentos y límites

Se aceptan PDF de texto, PDF escaneado, JPG, JPEG y PNG, hasta 5 MiB y cuatro páginas. T11 valida la estructura, la firma y las dimensiones. PDF.js representa las páginas en un proceso de trabajo acotado y desactiva las anotaciones durante el renderizado. Las fotografías se decodifican y recodifican a JPEG. El adaptador recibe los píxeles resultantes, sin el archivo original, sus metadatos ni atributos de cuenta, CV, T06 o T10.

Si la capa de texto de un PDF muestra posibles identificadores, el servidor rechaza el envío y pide una copia de la tabla. Para fotografías y escaneos, la protección de los datos visibles se apoya en la preparación y confirmación del participante. Ese control humano es indispensable porque el recodificado elimina metadatos del archivo y conserva lo que se ve en la imagen.

Las solicitudes se limitan a seis por participante cada diez minutos y cuatro análisis concurrentes por proceso. El proveedor tiene hasta 27 segundos después de preparar el archivo. Se comparte el análisis simultáneo del mismo archivo y sesión. Los resultados normalizados viven hasta dos minutos en una caché de memoria limitada y la autorización de la propuesta vence a los veinte minutos. Los fallos de red, cuota y tiempo permiten un reintento explícito. El sistema conserva la edición manual de T12 disponible durante estos fallos.

## Contratos HTTP

Rutas de titular bajo `/api/profile/student/schedule/import`.

| Método | Ruta | Entrada y respuesta |
| --- | --- | --- |
| GET | `/` | Disponibilidad, proveedor, versión del consentimiento y límites. |
| POST | `/analyze` | Multipart con `file`, `consentVersion`, `consent=true` y `scheduleOnly=true`. Devuelve bloques, advertencias, revisión, zona horaria y autorización temporal. |
| POST | `/review` | `ticket`. Devuelve el horario actualizado y una autorización vinculada a esa revisión, conservando el vencimiento original. |
| POST | `/confirm` | `ticket` y de 1 a 40 bloques revisados con `day, start, end, title, enrollmentId, period`. Devuelve el horario tras guardar el lote. |

La autorización está firmada y vinculada a la cuenta, versión de sesión y revisión. Una revisión obsoleta o un solapamiento devuelve `409`. La confirmación agrega todo el lote dentro de la transacción de T12 y registra únicamente la acción de importación en auditoría. El análisis y el descarte se mantienen fuera de la persistencia de horarios. El respaldo PDF privado de T12 conserva sus rutas y permisos.

## Archivos

| Área | Archivos |
| --- | --- |
| Backend | `backend_api/src/routes/profileRoutes.js`, `backend_api/src/controllers/scheduleExtractionController.js`, `backend_api/src/services/scheduleExtraction.js`, `backend_api/src/services/participantSchedule.js`, `backend_api/src/services/aiService.js`, `backend_api/src/utils/schedulePdfPreview.js`. |
| Next.js | `app_web/src/features/participant/schedule-import.tsx`, `app_web/src/features/participant/weekly-schedule.tsx`. |
| Flutter | `app_movil/lib/core/services/cv_selection.dart`, `app_movil/lib/features/student/presentation/widgets/schedule_import.dart`, `app_movil/lib/features/student/presentation/widgets/weekly_schedule.dart`. |
| Pruebas | `backend_api/tests/scheduleAiFixture.js`, `backend_api/tests/schedule_extraction.test.js`, `backend_api/tests/schedule_extraction_postgres.test.js`, `app_movil/test/schedule_import_test.dart`, `app_web/tests/e2e/run-t13-e2e.mjs`, `app_web/tests/e2e/schedule-import-provider.cjs`. |

T13 reutiliza el esquema de T12 y la cadena de 32 migraciones.
