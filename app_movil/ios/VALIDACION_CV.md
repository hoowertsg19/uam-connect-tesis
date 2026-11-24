# Validación del visor privado en iOS

Implementación: canal `uam_connect/cv_opener` registrado con el motor implícito UIScene; `setSession` sincroniza la cuenta y cancela la descarga/visor anterior; `openUrl` descarga por Authorization, sin redirecciones ni caché/cookies/credenciales compartidas. Sólo acepta PDF real de hasta 5 MiB, validado con PDFKit. QuickLook abre una copia temporal protegida, excluida de backup, borrada al cerrar/cambiar cuenta o al expirar 15 minutos; el inicio limpia copias de ese directorio.

En Windows no están disponibles Xcode ni los SDK de Apple. Las pruebas XCTest están implementadas, **no ejecutadas ni compiladas en este host**. No se declara aceptación física de iOS.

En macOS, desde `app_movil`: `flutter pub get`, configurar el equipo y bundle autorizado en `ios/Runner.xcworkspace`, instalar pods si lo pide Flutter y ejecutar `flutter build ios --no-codesign --release --dart-define=API_BASE_URL=https://HOST_REAL/api/`. Listar simuladores con `xcrun simctl list devices available`; ejecutar `xcodebuild test -workspace ios/Runner.xcworkspace -scheme Runner -destination 'platform=iOS Simulator,id=UUID_DEL_SIMULADOR'`. No usar credenciales reales en tests.

Aceptar en iPhone con cuentas de prueba: CV propio y de candidato autorizado; otra empresa y sin sesión rechazados; 401, PDF inválido/vacío, más de 5 MiB, redirección, desconexión, doble pulsación, cambio de cuenta durante descarga y presentación, cierre y expiración. Verificar limpieza de temporales y ausencia de tokens/bytes en logs. Comparar Android y Safari. Registrar modelo/iOS/build/resultado. El cifrado TLS no debe desactivarse para resolver fallos.

Referencias de implementación: [canales Flutter con UIScene](https://docs.flutter.dev/platform-integration/platform-channels), [delegado de redirección de URLSession](https://developer.apple.com/documentation/foundation/urlsessiontaskdelegate), [QuickLook](https://developer.apple.com/documentation/quicklook/qlpreviewcontroller).
