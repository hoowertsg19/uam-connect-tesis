# CSS de shadcn conservado

`shadcn-tailwind.css` es una copia exacta de `package/dist/tailwind.css` del paquete npm `shadcn@4.23.0`, MIT; licencia en `shadcn-LICENSE.md`.

SHA-256 del archivo: `4c371f7a1ff5d219ae2f7ff28bd256b4346fd546fe46fbae22092e57db2f0fae`.

El panel utilizaba este CSS mediante `@import "shadcn/tailwind.css"`. Se conserva localmente sin modificar clases/variantes para retirar del árbol instalado el CLI de generación y su dependencia deepmerge sin corrección compatible. Los componentes Radix instalados y sus estilos siguen en el proyecto. Para tareas puntuales de generación se puede usar `npx shadcn@latest`; no es una dependencia de runtime/build del panel.

Actualizar este archivo sólo revisando diferencias y preservando la licencia; no sustituirlo por estilos aproximados durante una actualización de dependencias.
