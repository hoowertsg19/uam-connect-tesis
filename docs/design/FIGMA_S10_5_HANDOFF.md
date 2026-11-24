# Referencia de diseño S10.5 — borrador

La aplicación tiene recorridos de acceso público, participantes y empresas. El administrador utiliza `web_admin` en Next.js. Los participantes usan el dashboard con secciones de inicio, vacantes, postulaciones y perfil. Las empresas usan inicio, vacantes, avisos, perfil, reportes y ajustes. El [inventario de rutas](FIGMA_S10_5_SCREEN_INVENTORY.md) es preliminar y debe ampliarse con componentes, acciones y estados antes de considerarse definitivo.

Las interfaces deben representar espera, contenido, ausencia de resultados, errores, validación, confirmación, permisos y recursos eliminados cuando correspondan al flujo. Los enlaces a vacantes, empresas, postulaciones y candidatos conservan su identificación por ruta y autorización. El prototipo debe permitir recorrer registro e ingreso, consulta y postulación, gestión empresarial de vacantes y candidatos, perfil, preferencias, avisos y seguridad.

La identidad exige **Poppins**, **#0099A8**, logotipos oficiales y recursos existentes en `app_movil/assets`. Los componentes reutilizables incluyen `AdaptiveRoleShell`, `CompanyWorkspaceContent`, `AppActionButton`, `AppSurface`, `AppFeedbackPanel` y las variantes de movimiento reducido.

Las composiciones web pueden ser específicas de escritorio y deben adaptarse al espacio disponible. Los providers, autenticación, autorización, reglas de negocio y rutas siguen siendo compartidos. La sesión web D02 se aísla por pestaña y los CV son privados. Conservar los flujos y la presentación nativa de Android, incluido su selector y recortador. [Contratos y pendientes de S10](../../HANDOFF_S10_A_S10_5.md).

Este borrador requiere reconciliación con el inventario final y revisión de las rutas auxiliares, los estados por pantalla y el código seleccionado para publicación.
