# Custodia del documento en la historia privada

## Actualización — 1 de noviembre de 2026

El usuario autorizó y se ejecutó el saneamiento: 16 ramas remotas y referencias locales, incluidos checkpoints, limpios; 99 commits comparados sin cambios ajenos al PDF; seis worktrees y 79 archivos pendientes preservados. Un clon nuevo de las 17 ramas no contiene ruta/objeto del PDF. El repositorio sigue privado.

Persisten referencias históricas de GitHub para PR #2–#16, de sólo lectura. **AUD-08 parcialmente resuelto**, pendiente de GitHub Support y de cualquier copia externa no registrada. Solicitud preparada, no enviada: `outputs/cv_remediation/SOLICITUD_GITHUB_SUPPORT.md`. El procedimiento y restricciones siguientes siguen aplicando a esas copias; la autorización local/remota ya fue concedida y ejecutada. Ver [resultado completo](D:/bolsa_trabajo_uam/REMEDIACION_CV_Y_GIT.md).

## Estado y prevención

La retirada del árbol actual no elimina por sí sola las copias históricas. La reescritura autorizada ya se ejecutó en ramas/copias locales; el cierre completo exige tratar las referencias/cachés de GitHub y cualquier copia externa aplicable, y verificar el resultado.

No mostrar/adjuntar el documento para investigar su alcance. Inspeccionar sólo referencias, rutas y objetos con un operador autorizado; guardar el inventario de objetos/referencias en un archivo privado fuera de Git. No poner un nombre de persona en issues o logs públicos. Confirmar también forks, clones, backups de Git y artefactos compartidos; una purga remota no borra automáticamente esas copias.

La exclusión de uploads/data/outputs, secretos, firma y ahora PDFs/dumps evita nuevas incorporaciones accidentales. Antes de preparar commits ejecutar `node backend_api/scripts/check-sensitive-files.cjs` desde la raíz y Gitleaks sobre el diff a publicar. El control de rutas rechaza datos/documentos aunque se añadan con `git add -f`, sin imprimir nombres personales. No examina el contenido de ejemplos de entorno: Gitleaks/revisión complementan esa limitación. Puede invocarse desde un hook o CI acordado; no se alteró la configuración Git local automáticamente.

## Procedimiento que requiere autorización expresa

1. Confirmar responsable de custodia y autorización de retirada; acordar ventana con colaboradores y obtener inventario de ramas/tags/remotos/copias. No publicar el repositorio mientras exista el remanente.
2. Preparar un clon espejo aislado bajo control del responsable. Guardar respaldo restringido sólo durante la ventana aprobada, con plazo de destrucción acordado. El respaldo también contiene el documento.
3. En ese clon, usar `git filter-repo` con las rutas históricas exactas incluidas en el inventario privado. Simular/verificar alcance antes de actualizar remotos. No copiar aquí una orden genérica con rutas inventadas ni ejecutar sobre la copia de trabajo compartida.
4. Revisar el diff lógico, ramas/tags, firmas/identificadores afectados, ausencia de los objetos y preservación del código. La reescritura cambia hashes y puede invalidar PRs, enlaces, firmas y revisiones.
5. Sólo con autorización, coordinar la actualización forzada de las referencias necesarias y solicitar al proveedor la limpieza de cachés/objetos que no elimine una actualización de refs. No intentar eludir protecciones del remoto.
6. Reemplazar clones de trabajo o reconciliarlos con instrucciones revisadas; impedir pushes de ramas antiguas. Tratar mirrors/backups/forks bajo control y solicitar tratamiento a terceros cuando corresponda.
7. Verificar de nuevo objetos alcanzables y copias conocidas, registrar evidencia de custodia y cerrar el hallazgo sólo tras completar el tratamiento autorizado. No prometer borrado de copias fuera de control.

Una detección de credenciales exige además rotarlas por su responsable; este procedimiento de documentos no sustituye esa medida. No se generaron ni rotaron claves durante este cierre.
