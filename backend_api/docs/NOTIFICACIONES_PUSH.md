# Activación de push de UAM Connect

La integración usa el contrato de tokens FCM de FlutterFire Messaging 16 y Firebase Core 4.
Firebase Messaging 17 introduce otro contrato de registro; actualizar ambas partes exige revisar el destinatario del SDK Admin.
Push queda apagado por defecto. La base de producción no se modificó durante la implementación.

## Preparación de cuentas

1. Crear proyectos Firebase independientes para pruebas y producción en la consola Firebase.
2. Confirmar identificadores propios antes de registrar producción. Actualmente Android usa
   `com.example.bolsa_trabajo_uam` e iOS `com.example.bolsaTrabajoUam`. Si también cambia el namespace Android,
   ajustar el package/ruta de MainActivity y probar los enlaces y apertura de CV existentes.
3. Registrar Android con el package elegido. Colocar el `google-services.json` correspondiente
   en `app_movil/android/app/`. Gradle aplica Google Services cuando existe ese archivo.
4. Registrar iOS con el bundle elegido. En macOS, añadir `GoogleService-Info.plist` al target Runner
   en Xcode y a sus recursos, seleccionar el equipo Apple Developer y regenerar perfiles de firma.
   Push Notifications y Remote notifications están preparados en el proyecto. Las entitlements usan
   development para Debug y production para Release/Profile. Xcode debe confirmar que coinciden
   con el provisioning profile utilizado. El mínimo iOS pasa a 15, requerido por Firebase Core 4.
5. En Apple Developer crear la clave APNs y cargarla en Firebase con Key ID y Team ID.
   La clave privada APNs y las credenciales Admin se custodian fuera del repositorio.

## Servidor y piloto

- Instalar dependencias con `npm ci` dentro de backend_api y generar Prisma con `npm run prisma:generate`.
- Aplicar las migraciones con `npx prisma migrate deploy` durante el despliegue, antes de publicar la app.
  Se incorporan PushInstallation y PushDelivery mediante una migración aditiva.
- Al principio mantener `PUSH_ENABLED=false`. Para activar envíos, configurar credenciales de servicio
  con Application Default Credentials (por ejemplo, GOOGLE_APPLICATION_CREDENTIALS apuntando a un
  archivo montado fuera del repositorio) y habilitar Firebase Cloud Messaging API en el proyecto.
- Establecer `PUSH_ENABLED=true` tanto en la API que encola como en el worker que envía.
  Para el piloto, `PUSH_PILOT_USER_IDS` contiene IDs internos separados por comas en ambos procesos.
  Una lista vacía permite todos los usuarios compatibles que hayan activado su dispositivo.
- Arrancar el worker con `npm run notification:worker`. El heartbeat añade el estado push cuando está habilitado.
- Compilar Flutter con `--dart-define=PUSH_ENABLED=true` y la configuración Firebase del mismo entorno.
  Sin ese define, Firebase no se inicializa ni se solicitan permisos desde esta integración.
- Dentro de la app, activar «Notificaciones en este dispositivo» en ajustes de participantes o empresas.
  El consentimiento se guarda por usuario en el dispositivo, y las categorías respetan las preferencias del buzón.
- Para detener push, poner `PUSH_ENABLED=false` en API y worker y reiniciar ambos. La activación solo
  encola eventos nuevos, sin enviar retrospectivamente todos los avisos del buzón.

En el despliegue Compose, el ancla de API/worker ya transmite los dos flags.
Montar las credenciales únicamente en el worker mediante un override externo, por ejemplo:

```yaml
services:
  worker:
    environment:
      GOOGLE_APPLICATION_CREDENTIALS: /run/secrets/firebase-admin.json
    volumes:
      - type: bind
        source: /ruta/privada/fuera-del-repositorio/firebase-admin.json
        target: /run/secrets/firebase-admin.json
        read_only: true
```

## Comportamiento y límites de entrega

El teléfono recibe un texto genérico y un ID de aviso. La app consulta el recurso con su JWT antes
 de navegar y lo marca como leído. Los detalles privados se obtienen desde la API autenticada.
En primer plano aparece una acción Ver y se invalida el buzón para recargar su contador.
En segundo plano el sistema muestra el aviso. El manejador de fondo no realiza navegación ni duplica avisos.

Las instalaciones admiten múltiples teléfonos por usuario. Los cambios de propietario, token,
consentimiento o versión de autenticación invalidan entregas antiguas mediante una revisión.
Antes de cerrar sesión se espera la sincronización en curso y se desvincula el dispositivo.
Si la API no responde, se intenta revocar el token FCM. Un aviso que el sistema ya haya recibido
puede seguir visible tras cerrar sesión; al tocarlo, la API comprueba el propietario actual.

Los estados son PENDING, PROCESSING, ACCEPTED, FAILED y CANCELLED. ACCEPTED significa que FCM
aceptó el envío, no confirma visualización. Los reintentos transitorios se programan a 1, 5, 15 y 60
minutos, con cinco intentos máximos. Un fallo ambiguo tras aceptación externa puede producir una
repetición, por lo que no se garantiza entrega exactamente una vez. El buzón es idempotente y el
identificador del aviso agrupa presentaciones y aperturas repetidas.

Consulta operativa de solo lectura:

```sql
SELECT status, count(*), min("createdAt") AS oldest
FROM "PushDelivery" GROUP BY status;
```

## Validación antes de habilitar producción

- Ejecutar npm test y npm run test:integration:local en backend_api. Este último usa y elimina una
  base PostgreSQL aislada; nunca ejecutar fixtures contra una base real.
- Ejecutar flutter analyze y flutter test en app_movil.
- En Android e iPhone físicos, provocar cambios de estado de postulaciones, una nueva postulación,
  aprobación y rechazo de vacante desde los flujos reales de la API.
- Comprobar primer plano, segundo plano, arranque desde cero, permiso denegado, sesión expirada,
  cambio de cuenta, dos teléfonos, token inválido y apertura de un recurso eliminado.
- Verificar que la notificación abre el destino correcto y que el contador coincide con la API.

La entrega real y la firma iOS requieren las cuentas Firebase/Apple, APNs y dispositivos que todavía
no están disponibles. Las pruebas automáticas usan transporte simulado y PostgreSQL aislado.
