# T04 · Inicio de sesión de participantes con CIF

`POST /api/auth/login` admite `{ "cif": "00112233", "password": "…" }` cuando se habilita T04. El contrato anterior `{ "email": "…", "password": "…" }` sigue disponible. Enviar ambos identificadores devuelve 400. El CIF debe ser texto de ocho dígitos y los ceros iniciales forman parte del identificador. El backend busca el CIF único de `StudentProfile` y exige rol `STUDENT` o `ALUMNI`. La consulta usa las tablas heredadas y los campos de perfil ya usados por el login. No requiere la migración multicarrera.

El token, los retos de verificación, los estados de aprobación y la revisión de registro mantienen el mismo contrato. Un CIF desconocido, un rol ajeno o una contraseña incorrecta reciben el mismo 401. Ante cuenta ausente, el backend realiza una comparación bcrypt de coste 12. El límite de login por CIF aplica 10 intentos fallidos por par IP–CIF en 15 minutos, además del límite de autenticación por IP existente. El presupuesto está en memoria por instancia, como el limitador existente. La recuperación utiliza el correo y el flujo OTP vigente.

## Activación de piloto

| Superficie | Configuración de prueba | Comportamiento predeterminado |
|---|---|---|
| API | `PARTICIPANT_CIF_LOGIN=true` en el proceso aislado | Login por CIF desactivado. Una solicitud CIF válida recibe `CIF_LOGIN_DISABLED` sin consultar cuentas. |
| Next.js | `NEXT_PUBLIC_PARTICIPANT_CIF_LOGIN=true` al compilar o iniciar desarrollo aislado | El formulario muestra correo. |
| Flutter móvil y Web | `--dart-define=PARTICIPANT_CIF_LOGIN=true` para la compilación piloto | El formulario muestra correo. |

Producto y soporte pueden verificar el backend antes de presentar CIF en los clientes. El formulario reutiliza el campo y los controles existentes. Con la capacidad disponible empieza por CIF y permite alternar al correo. Flutter conserva la interfaz nativa y la versión adaptativa web. Next.js mantiene la composición institucional y la navegación de sesión. Los formularios de empresa y administración siguen usando correo.

El contrato T04 conserva las credenciales y la cuenta existentes al cambiar de identificador. Las verificaciones del padrón y de titularidad siguen a cargo de los flujos vigentes. La expansión de dominios de correo permanece en T19.

## Verificación y archivos

Pasaron 122 pruebas automatizadas con datos sintéticos. Backend aprobó 13 pruebas HTTP y de OTP, Flutter aprobó 64 pruebas de formulario, diseño y cambio de cuenta, Next.js aprobó 41 de formularios, recuperación, sesión y rutas M07, y web_admin aprobó 4 de sesión, recuperación y permisos. Pasaron el typecheck y el lint focalizado de Next.js y el análisis de los archivos Dart modificados.

La base habitual quedó fuera de la verificación. Quedan pendientes la prueba manual en dispositivo físico y el intercambio completo de sesión entre Flutter Web y Next.js en navegador con la capacidad activada.

| Componente | Archivos |
|---|---|
| Backend | [Controlador de autenticación](../backend_api/src/controllers/authController.js) · [Ruta](../backend_api/src/routes/authRoutes.js) · [Limitador](../backend_api/src/middlewares/participantCifLogin.js) · [Configuración de ejemplo](../backend_api/.env.example) · [Pruebas HTTP](../backend_api/tests/participant_cif_login.test.js) |
| Flutter | [Pantalla participante](../app_movil/lib/features/auth/presentation/pages/login_screen_student.dart) · [Formulario web](../app_movil/lib/features/auth/presentation/widgets/web_login_form.dart) · [Contrato de envío](../app_movil/lib/features/auth/data/participant_login.dart) · [Pruebas CIF](../app_movil/test/participant_cif_login_test.dart) · [Pruebas de diseño móvil](../app_movil/test/startup_animation_test.dart) |
| Next.js | [Formulario](../app_web/src/features/auth/components/auth-login-view.tsx) · [Cliente HTTP](../app_web/src/features/auth/api/auth-api.ts) · [Tipos](../app_web/src/types/api.ts) · [Configuración de ejemplo](../app_web/.env.example) · [Pruebas del formulario](../app_web/tests/unit/auth-login-view.test.tsx) · [Pruebas de sesión](../app_web/tests/unit/session-provider.test.tsx) |
