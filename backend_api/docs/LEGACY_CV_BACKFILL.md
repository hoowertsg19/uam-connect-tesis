# Reparación de huellas de CV heredados

## Estado actualizado — 1 de noviembre de 2026

Tras autorización expresa del usuario, se aplicó la reparación al documento identificado con respaldo previo cifrado y verificado. Se actualizaron únicamente tamaño (**146.155 bytes**) y SHA-256 desde el PDF original validado; perfil y cuatro postulaciones conservaron sus referencias. La comprobación posterior de sólo lectura confirmó bytes, metadatos y vínculos. **AUD-05 resuelto para ese documento.** Detalles en [REMEDIACION_CV_Y_GIT.md](D:/bolsa_trabajo_uam/REMEDIACION_CV_Y_GIT.md). Los párrafos siguientes describen el procedimiento general y la ejecución inicial anterior a esta autorización.

`scripts/backfill-cv-hashes.js` repara exclusivamente SHA-256 y tamaño de filas `CvDocument` con huella de 64 ceros o tamaño 0. Nunca reemplaza archivos, claves de almacenamiento, documentos elegidos ni versiones de oportunidades. Una huella existente distinta de cero que no coincide se conserva y requiere revisión manual.

La ejecución inicial es de sólo lectura. El operador debe proporcionar `CV_BACKFILL_DATABASE_URL` explícitamente; no se carga `.env` ni se utiliza una base predeterminada. Debe existir `qpdf` en el entorno (incluido en la imagen backend). Define `CV_LOCAL_DIR` para archivos locales o las variables de Storage privado para referencias `supabase_cv:`.

```text
node scripts/backfill-cv-hashes.js
node scripts/backfill-cv-hashes.js --apply
```

`--apply` funciona directamente sólo contra una base local cuyo nombre empiece por `uam_test_`. Para una reparación operativa, después de verificar respaldo y reporte de sólo lectura, se requieren simultáneamente `--apply --allow-production` y `CV_BACKFILL_CONFIRM=ACTUALIZAR_HUELLAS_DESDE_BYTES`. Estas opciones no contratan ni publican ningún servicio.

El límite predeterminado es 500 documentos, configurable con `--limit=5000` (máximo). `remaining` indica filas que no se inspeccionaron por el límite; no equivale a filas resueltas. Un archivo ausente, inválido, alterado o cuyo almacén no esté disponible se informa como `MANUAL_REVIEW`. Las URL heredadas (por ejemplo Cloudinary), rutas externas y subrutas no se visitan: requieren una migración institucional revisada. La salida nunca incluye credenciales, correos ni rutas privadas.

Antes de modificar una fila se comparan nuevamente su clave, huella y tamaño. Una modificación concurrente produce `CONFLICT`, sin sobrescribirla. La salida JSON contiene los identificadores que requieren revisión y las huellas derivadas de los bytes. Código de salida 0: todas las filas inspeccionadas listas/reparadas; 2: quedan filas por inspeccionar, conflictos o revisión manual; 1: ejecución no completada. Conservar el reporte junto con el respaldo.

La ejecución sobre datos históricos reales sigue pendiente hasta que el operador facilite los objetos originales y autorice la reparación. Las pruebas automatizadas usan archivos ficticios y PostgreSQL desechable.

## Comprobación de cierre del 31 de octubre de 2026

Se inspeccionó una fila pendiente en transacción PostgreSQL `READ ONLY`, sin imprimir nombres ni documentos. El host Windows carece de qpdf; se repitió la validación con qpdf 12.3.2 en un contenedor efímero sin red, filesystem de sólo lectura y `/tmp` temporal. Resultado: PDF estructuralmente válido, una fila `READY`, `wouldUpdate=1`, `updated=0`, sin revisión manual pendiente de bytes. El reporte privado está en `outputs/cierre_auditoria_beta/legacy-dry-run.json` y no debe versionarse.

La autorización para aplicar la reparación a esa fila existente **no está incluida** en la solicitud de cierre. Antes de aplicar: autorización del custodio, respaldo íntegro, comprobación de que el objeto no cambió, reporte dry-run revisado y ejecución con doble confirmación. Después: verificar huella/tamaño y que perfil/postulación/versiones sigan referenciando el mismo documento. Si se decide usar una base nueva para el piloto, documentar la exclusión de los datos de demostración. No declarar el dato reparado por haber pasado el dry-run.
