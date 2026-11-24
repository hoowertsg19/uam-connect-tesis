# T11 · CV multiformato

## Comportamiento

El perfil tiene un CV activo. El participante puede reemplazarlo o desvincularlo del perfil. Cada postulación conserva el documento que adjuntó y registra los cambios autorizados en su historial. El reemplazo de una postulación sigue limitado al estado `PENDING`.

PDF, DOCX, JPG, JPEG y PNG usan el mismo flujo. El límite es 5 MiB por archivo y se conserva el presupuesto de 20 operaciones de carga por cuenta cada 15 minutos. El servidor determina el MIME a partir de la extensión autorizada y la validación binaria. Nombre, tipo, tamaño, fecha, ID y disponibilidad se devuelven como metadatos. Los documentos históricos también conservan su huella SHA-256.

- **PDF.** Firma y cierre válidos, con comprobación estructural por qpdf en producción. En desarrollo, el validador alternativo usa PDF.js, comprueba la tabla de referencias y el árbol de hasta 100 páginas dentro de un trabajador con límite de tiempo y memoria.
- **DOCX.** Paquete Office Open XML con documento principal y relaciones válidas. Hasta 512 entradas, 12 MiB por entrada, 32 MiB descomprimidos en total y 4 MiB por cada parte XML inspeccionada. Se comprueba el CRC de cada entrada y el directorio ZIP se procesa en memoria, sin extracción a disco.
- **JPEG y PNG.** Decodificación con Sharp, límite de 12 millones de píxeles y una sola imagen por archivo.

La validación estructural y la entrega como adjunto reducen el riesgo al procesar y presentar los archivos. El análisis antivirus queda fuera de este flujo.

## Repositorios privados

El flujo de CV existente admite el directorio privado local y Supabase Storage. Las nuevas claves son UUID generados en el servidor. El adaptador de Supabase comprueba que el bucket sea privado antes de escribir o entregar un objeto. Las restricciones de MIME del bucket, si están configuradas, deben admitir los cuatro MIME de la tabla. El flujo usa el diario `FileUploadIntent` para reconciliar errores y evita borrar objetos referenciados por documentos históricos. [Configuración de buckets privados](https://supabase.com/docs/guides/storage/buckets/fundamentals).

| Extensión | MIME |
| --- | --- |
| `.pdf` | `application/pdf` |
| `.docx` | `application/vnd.openxmlformats-officedocument.wordprocessingml.document` |
| `.jpg`, `.jpeg` | `image/jpeg` |
| `.png` | `image/png` |

## Contratos HTTP

| Operación | Rutas existentes |
| --- | --- |
| Consultar los metadatos del perfil | `GET /api/profile/student` |
| Guardar, reemplazar o desvincular el CV activo | `POST/PATCH/DELETE /api/profile/student/cv`, campo multipart `cv` |
| Descargar el CV activo | `GET /api/profile/student/cv/download` |
| Postular con un nuevo CV o un documento propio | `POST /api/participants/jobs/:jobId/apply`, campo `cv` o `cvDocumentId`. La ruta anterior `POST /api/applications` conserva `cvFile`. |
| Reemplazar el CV de una postulación elegible | `PATCH /api/participants/applications/:applicationId/cv`, campo `cv` o `cvDocumentId` |
| Consultar el CV de una postulación | `GET /api/{participants,company}/applications/:applicationId/cv` |
| Descargar un adjunto del historial | `GET /api/{participants,company}/applications/:applicationId/documents/:documentId`. Se conserva también el acceso administrativo existente en `/api/applications/:applicationId/documents/:documentId`. |

Los campos de compatibilidad `cvUrl` y `appliedCvUrl` contienen una ruta autenticada de la API. La descarga autoriza la cuenta y la postulación antes de acceder al objeto. La respuesta usa `Content-Disposition: attachment`, el MIME correspondiente, `X-Content-Type-Options: nosniff` y `Cache-Control: private, no-store`.

`400` indica bytes inválidos o vacíos, `413` exceso de tamaño y `415` formato fuera de la lista. Se mantienen `401` para sesión inválida, `403` para permisos insuficientes y `404` para archivos ausentes o recursos ocultos por pertenencia. Una referencia histórica fuera del repositorio privado exige reemplazo con `410`. Los fallos temporales del repositorio devuelven `503`.

## Archivos de T11

| Área | Archivos |
| --- | --- |
| Backend y dependencias | `package.json`, `package-lock.json`, `src/index.js`, `src/utils/{cvFormats,cvPdfCheck,cvStorage}.js`, `src/middlewares/uploadMiddleware.js` |
| Rutas y proyecciones | `src/routes/{application,participant,profile}Routes.js`, `src/controllers/{application,company,participant,profile}Controller.js`, `src/services/{applicationAttemptService,applicationHistoryService}.js` |
| Next.js | `src/lib/{cv-file.ts,api/client.ts}`, `src/features/participant/{application-cv,applications-api,student-profile-api}.ts`, `src/features/participant/{applications-page,job-application,replace-application-cv,student-profile-files,student-profile-page}.tsx`, `src/features/company/{applicants-api.ts,applicants-views.tsx,candidate-comparison.tsx}`. `application-cv.ts` sustituye a `application-pdf.ts`. |
| Flutter compartido | `lib/core/services/{cv_selection,cv_opener_io,cv_opener_web}.dart`, `lib/core/utils/{cv_filename,cv_format}.dart` |
| Flutter participante | Modelos `student_application_model.dart` y `student_profile_model.dart`, proveedores `student_applications_provider.dart`, `student_job_application_provider.dart` y `student_profile_provider.dart`, pantallas `student_application_detail_screen.dart`, `student_edit_profile_screen.dart`, `student_job_detail_screen.dart`, `student_profile_completion_screen.dart`, `student_profile_tab.dart` y `student_settings_info_screens.dart`. Widgets `v2_participant_applications.dart` y `web_application_review.dart`. |
| Flutter empresa y nativo | `company_applicant_model.dart`, `company_applicant_detail_screen.dart`, `company_candidate_compare_screen.dart`, puente Android `MainActivity.kt` y puente iOS `AppDelegate.swift`. |
| Pruebas | Backend `tests/{core_history.test,core_storage.test,cv_formats.test,cv_http_postgres.test,cvFormatFixtures}.js`. Next.js `tests/unit/{participant-applications,student-profile}.test.ts` y E2E `tests/e2e/run-m{05-3,05-4,06}-e2e.mjs`. Flutter `test/{cv_multiformat_test,v2_participant_w03c_test}.dart` y `ios/RunnerTests/RunnerTests.swift`. |

Se reutiliza `CvDocument` y las 31 migraciones existentes.
