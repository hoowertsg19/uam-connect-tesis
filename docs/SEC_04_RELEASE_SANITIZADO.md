# SEC-04 · Release sanitizado de UAM Connect

La rama inicial se prepara a partir del árbol local evaluado, con los cambios de PW-08 y SEC-02. Los módulos oficiales y las 36 migraciones se preservan. Este release usa un nuevo historial Git.

## Revisión y contenido

- Base de origen 9f444614c188fe6e8b926975f3367e698304684a.
- Parche de SEC-02 SHA-256 bb20e5d6707c822cf39dcb2f03eec1541a2d0e9421c00f8a35866e7a8b452533.
- Revisión SEC-03 SHA-256 448fed411a0069adbdc141d69fcde65619273c744ac178daa823591d39cf149c.
- Los 78 archivos de SEC-02 coinciden byte a byte. El informe interno de SEC-03 se custodia fuera del release.
- 1278 archivos incluidos, con este informe. 56 candidatos del inventario Git excluidos. Se mantienen fuera de Git los archivos ignorados, respaldos, datos privados y resultados académicos.
- Las 57 coincidencias de SEC-03 se clasificaron en 37 referencias a variables, 13 fixtures sintéticos y siete falsos positivos. Se exploraron 92 recursos estáticos por formato, procedencia y huellas. Se revisaron las imágenes y muestras de los dos videos institucionales.
- La auditoría de secretos de la copia compara patrones y coincidencias con los valores locales de configuración sin exportarlos. Los dos PDF personales de origen están excluidos. El manifiesto redactado y las comprobaciones de Git se guardan en el directorio de auditoría local.

## Diferencias autorizadas para el release

Se actualizaron Vitest a 4.1.12 y los transitivos Effect a 3.22.5 y fast-xml-parser a 5.12.1. Prisma se mantiene en 7.10.1. Los tres proyectos npm devolvieron cero alertas en la comprobación final del registro. Los cambios adicionales se limitan a limpiar los mocks globales entre pruebas, excluir artefactos generados, corregir un espacio final del archivo de licencia y añadir este informe. Los lockfiles describen las dependencias exactas.

## Verificación local

| Componente | Evidencia |
| --- | --- |
| API | Prisma generate y validate. 36 migraciones en PostgreSQL 18 desechable. 24 pruebas de integración, 10 de JWT, OTP y privacidad. |
| WEB-01B | 6 pruebas en PostgreSQL 18 con R2 simulado y base independiente. Se ajustó en memoria únicamente la aserción de versión de PostgreSQL. |
| Cliente Next.js | Build, typecheck y lint correctos. 169 unitarias aprobadas. |
| Panel administrativo | Build, typecheck y lint correctos. 73 pruebas aprobadas. |
| Flutter nativo | Dependencias restauradas con el lockfile. Analyze sin hallazgos y 10 pruebas focalizadas aprobadas. |

Node.js local v26.7.0. La plataforma objetivo sigue siendo Node.js 22. El empaquetado Vercel conserva el generador de qpdf y la verificación SHA-256 de la distribución oficial. El paquete qpdf se genera en Linux durante el build a partir de este script. La compatibilidad con Node.js 22, Supavisor, R2 y Cron reales se comprueba en una etapa autorizada.

## Instalación orientativa

1. En backend_api, app_web y web_admin, usar npm ci con el lockfile de cada componente. En app_movil, ejecutar flutter pub get con el lockfile.
2. Usar las plantillas de entorno y configurar solo secretos generados para el entorno autorizado. En laboratorio, fijar una URL de PostgreSQL desechable y mantener IA, correo y push apagados.
3. Usar Prisma Migrate para las 36 migraciones con el rol dedicado de migración. Ejecutar Express con rol runtime de permisos acotados. Configurar los orígenes exactos de los portales Next.js.
4. Para construir el backend de tesis en Linux, consultar [WEB-01B](WEB_01B_VERCEL_SUPABASE_R2.md) y el script de build incluido. La recomendación de publicación se limita al repositorio privado nuevo. Verificar el destino y obtener autorización antes de publicar o desplegar.
