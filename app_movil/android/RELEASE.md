# Configuración de distribución

La versión release exige `--dart-define=API_BASE_URL=https://host-real/api/`.
Sin URL HTTPS válida la app muestra un error y no inicia la sesión ni el descubrimiento LAN.

Para firmar, crear localmente `android/key.properties` (ignorado por Git) con los campos `storeFile`, `storePassword`, `keyAlias` y `keyPassword`. Usar la llave de distribución autorizada. No hay contraseñas ni llaves predefinidas. Sin este archivo Gradle genera un artefacto sin firma; nunca firma release con la llave debug.

HTTP y descubrimiento LAN están disponibles únicamente en debug. El visor Android descarga CV a caché privada, rechaza redirecciones y concede lectura temporal; elimina el archivo a los 15 minutos y purga archivos de más de una hora en la siguiente descarga. El canal iOS está implementado con URLSession/PDFKit/QuickLook; su compilación XCTest y aceptación física siguen pendientes en macOS/iPhone según `ios/VALIDACION_CV.md`.

## Ubicación externa

El piloto usa `EXTERNAL_LOCATION_ENABLED=false` por defecto. No se ejecuta GPS ni se envían textos de ubicación a Nominatim; se escribe la ciudad manualmente. No habilitar el flag para datos reales sin definir y publicar el aviso institucional. El flag por sí solo no da consentimiento: cada consulta externa necesita acción y aceptación explícita. Los campos de autocompletado actuales no aceptan ese consentimiento automáticamente y siguen funcionando como texto manual.
