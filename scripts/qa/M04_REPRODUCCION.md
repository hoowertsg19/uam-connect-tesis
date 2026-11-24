# Reproducción M04

Ejecutar en Windows PowerShell con Node, Chromium, Flutter, PostgreSQL y las dependencias ya instaladas en las dos aplicaciones. El arnés usa el Chrome local o la ruta de `M04_CHROME`. Para generar las láminas, se usó Python con Pillow disponible.

## Clúster local y release

Usa una carpeta temporal nueva y puertos libres 3000, 3448, 3449, 5059, 5449 y 55449. El runner rechaza una conexión diferente del clúster de pruebas. Nunca suministres la URL de la base operativa. Ejecuta desde la raíz del repositorio y ajusta solo las rutas de herramientas si difieren.

```powershell
$qaRoot = Join-Path ([IO.Path]::GetTempPath()) ('uam-m04-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $qaRoot | Out-Null
$postgres = 'D:/PostgreSQL/18/bin'
$openssl = 'C:/Program Files/Git/usr/bin/openssl.exe'
$env:M04_TEST_DATABASE_URL = 'postgresql://uam_m04@127.0.0.1:55449/postgres'
$env:M04_FLUTTER_DIST = Join-Path $qaRoot 'flutter-web'
$env:M04_TLS_KEY = Join-Path $qaRoot 'localhost.key'
$env:M04_TLS_CERT = Join-Path $qaRoot 'localhost.crt'
$env:NEXT_PUBLIC_API_URL = 'https://127.0.0.1:5449/api'
$env:NEXT_TELEMETRY_DISABLED = '1'
& $openssl req -x509 -newkey rsa:2048 -nodes -keyout $env:M04_TLS_KEY -out $env:M04_TLS_CERT -subj '/CN=127.0.0.1' -addext 'subjectAltName=IP:127.0.0.1' -days 2
& "$postgres/initdb.exe" -D (Join-Path $qaRoot 'db') -U uam_m04 -A trust -E UTF8
& "$postgres/pg_ctl.exe" -D (Join-Path $qaRoot 'db') -l (Join-Path $qaRoot 'pg.log') -o '-h 127.0.0.1 -p 55449' -w start
```

Medición de pared por comando con cachés de herramientas disponibles. Empieza por separado cada serie y registra los tres resultados y el código de salida.

```powershell
Push-Location app_movil
foreach ($trial in 1..3) {
  $timer = [Diagnostics.Stopwatch]::StartNew()
  flutter build web --release --no-pub --no-wasm-dry-run --no-web-resources-cdn '--dart-define=API_BASE_URL=https://127.0.0.1:5449/api/' "--output=$env:M04_FLUTTER_DIST"
  if ($LASTEXITCODE -ne 0) { throw 'Falló build Flutter' }
  "Flutter $trial $($timer.ElapsedMilliseconds) ms"
}
Pop-Location
Push-Location app_web
foreach ($trial in 1..3) {
  $timer = [Diagnostics.Stopwatch]::StartNew()
  npm run build
  if ($LASTEXITCODE -ne 0) { throw 'Falló build Next' }
  "Next $trial $($timer.ElapsedMilliseconds) ms"
}
Pop-Location
node scripts/qa/m04-browser.mjs
node scripts/qa/m04-summary.mjs
```

Los JSON se escriben en `output/playwright/m04`. El runner mide cinco repeticiones por defecto. `M04_TRIALS=0` ejecuta solo pruebas y capturas, conservando la última muestra de rendimiento. `M04_ONLY` permite depurar una tecnología. La API es real y su base temporal se elimina al acabar cada ejecución. El proceso principal de PostgreSQL debe cerrarse al terminar.

```powershell
& "$postgres/pg_ctl.exe" -D (Join-Path $qaRoot 'db') -m fast -w stop
```

Las referencias Figma son capturas PNG de solo lectura. Se guardaron en `output/playwright/m04/figma` con nombres `role.png`, `login.png`, `company.png`, `dashboard.png` y sus variantes con sufijo `-320`, más `dashboard-1024.png`. Con esas referencias y las capturas generadas por el arnés, ejecutar `python scripts/qa/m04-contact-sheets.py`.

## Iteración de desarrollo

El runner modifica únicamente una copia temporal de cada app. Copia el código, manifiestos y recursos de compilación. Instala dependencias de la copia con el lockfile existente o copia físicamente `node_modules`; el junction hacia otra raíz no funciona con Turbopack. La copia Flutter puede usar sus paquetes ya resueltos desde `.dart_tool`. El laboratorio solo abre la pantalla pública de roles.

```powershell
$env:M04_DEV_ROOT = $qaRoot
$nextCopy = Join-Path $qaRoot 'next-copy'
$flutterCopy = Join-Path $qaRoot 'flutter-source'
New-Item -ItemType Directory -Force -Path $nextCopy,$flutterCopy | Out-Null
Copy-Item -LiteralPath app_web/src,app_web/public -Destination $nextCopy -Recurse
Copy-Item -LiteralPath app_web/package.json,app_web/package-lock.json,app_web/next.config.ts,app_web/postcss.config.mjs,app_web/tsconfig.json -Destination $nextCopy
robocopy app_web/node_modules (Join-Path $nextCopy 'node_modules') /E /NFL /NDL /NJH /NJS /NP
if ($LASTEXITCODE -ge 8) { throw 'Falló la copia de dependencias' }
Copy-Item -LiteralPath app_movil/lib,app_movil/web,app_movil/pubspec.yaml,app_movil/pubspec.lock,app_movil/.flutter-plugins-dependencies -Destination $flutterCopy -Recurse
New-Item -ItemType Junction -Path (Join-Path $flutterCopy 'assets') -Target (Resolve-Path app_movil/assets).Path | Out-Null
New-Item -ItemType Junction -Path (Join-Path $flutterCopy '.dart_tool') -Target (Resolve-Path app_movil/.dart_tool).Path | Out-Null
node scripts/qa/m04-development.mjs
```

El código mide desde el lanzamiento del servidor hasta el mensaje de disponibilidad y hasta la primera aparición del texto. En Next mide Fast Refresh. En Flutter, con el dispositivo `web-server` sin extensión de depuración, mide la actualización después de editar y recargar, con una espera de sincronización en el arnés. Las tres ediciones cambian y restauran una frase equivalente en AUTH-01.

Suites temáticas usadas, tres ejecuciones por portal, con cronómetro alrededor del comando.

```powershell
# Desde app_web
npm test -- --run tests/unit/tab-session-store.test.ts tests/unit/protected-route-guard.test.tsx tests/unit/auth-login-view.test.tsx tests/unit/participant-dashboard.test.tsx

# Desde app_movil
flutter test --no-pub --reporter expanded test/browser_session_store_test.dart test/web_route_policy_test.dart test/web_auth_workspace_test.dart test/v2_participant_dashboard_w03a_test.dart
```
