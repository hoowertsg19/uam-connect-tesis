# Espacio de administración

El panel conserva Poppins, el color institucional #0099a8 y los contratos de aprobación existentes.

## Recorridos disponibles

- **Inicio**: resumen de pendientes y cola de solicitudes ordenada por antigüedad. Se resaltan tres días de espera como ayuda de organización, sin presentarlo como plazo institucional obligatorio. Los accesos abren el expediente concreto.
- **Empresas**: pendientes, aprobadas, rechazadas y vista general; búsqueda por nombre, contacto, NIF o sector; orden y paginación en el servidor. El expediente muestra información, publicaciones e historial de decisiones sobre la empresa. Las decisiones de sus vacantes permanecen en el expediente de cada oferta.
- **Vacantes**: pendientes, activas, pausadas, cerradas, archivadas, rechazadas y borradores. El expediente muestra la copia enviada cuando está en revisión o rechazada, el contenido del borrador cuando corresponde y la copia publicada para los estados publicados. Conserva todos los eventos y decisiones, con paginación de presentación.
- **Participantes**: los avisos y la cola abren la cuenta concreta. Desde su expediente se accede a la gestión filtrada por CIF.
- **Actividad**: filtros por sección, evento, búsqueda y fechas de Nicaragua; paginación en el servidor y accesos a los expedientes identificados. Las etiquetas se traducen al español.
- **Estado del servicio**: recuentos acumulados de correo, último envío registrado, señal reciente del trabajador y habilitación configurada de IA. La configuración SMTP no se presenta como prueba de entrega. Una señal ausente o vencida nunca se presenta como saludable.
- **Reportes e indicadores**: sección independiente; conserva los seis grupos, filtros y exportación Excel/PDF. Selección de candidato no equivale a contratación confirmada.
- **Configuración**: cuenta, contraseña y avisos del programa; conserva ediciones al cambiar de pestaña y después de errores.

El menú mantiene la sección activa dentro de los expedientes. Volver a una bandeja desde un expediente conserva estado, búsqueda, orden y página. Los avisos utilizan identificadores del contrato para abrir el caso; no intentan deducir el destino a partir del texto.

## Asistencia de IA

Las tres acciones están dentro del expediente de vacante:

1. **Analizar oferta**: posibles ambigüedades o contradicciones con citas verificadas del contenido.
2. **Sugerir observaciones**: borrador editable que el administrador puede revisar antes de confirmar una resolución.
3. **Comparar cambios**: explicación asistida junto con diferencias calculadas entre las copias, sin depender del modelo para establecer qué campos cambiaron.

Una consulta no publica, rechaza, modifica una vacante ni notifica a la empresa. La resolución requiere confirmación separada. La IA no decide identidad o aprobación. No recibe CV ni perfiles de candidatos; el contrato utiliza campos acotados de la oferta y motivos de revisión.

Se reutilizan los proveedores configurados: Ollama o Gemini. Es necesario habilitar `AI_EXTERNAL_ENABLED=true` en el servicio y disponer del proveedor/modelo operativo. Se utiliza `AI_PROVIDER` y, según el caso, `OLLAMA_ENDPOINT`/`OLLAMA_MODEL` o `GEMINI_API_KEY`/`GEMINI_MODEL`. Las credenciales nunca se envían al navegador. Los valores reales se configuran fuera del repositorio. La configuración del piloto conserva su política de IA externa apagada por defecto.

La herramienta valida el esquema y las citas literales. Tiene plazo de consulta de 60 segundos (ajustable mediante `AI_REQUEST_TIMEOUT_MS`, entre 10 y 90 segundos), límite de seis consultas por administrador y minuto, control de pulsación repetida y comprobación de que la oferta no cambió durante la consulta. Reintenta una sola vez los errores HTTP 500, 502 o 503, dentro del mismo plazo. No reintenta automáticamente errores de cuota ni cambia de proveedor. Los avisos distinguen clave, permisos, modelo, cuota, conexión, demora y respuestas inválidas; no exponen mensajes privados del proveedor. La revisión manual permanece disponible.

Diagnóstico desde `backend_api`: `npm run ai:verify -- --connection` comprueba autenticación y modelo; `npm run ai:verify` comprueba una generación con una oferta ficticia. Una conexión válida no garantiza disponibilidad para generar. Instrucciones completas en `backend_api/docs/IA_DIAGNOSTICO.md`.

Verificación del 31 de octubre de 2026: la conexión real fue aceptada, pero una generación mínima recibió HTTP 503 de Google. No se presenta la generación real como operativa. Pasaron 181 pruebas de backend en PostgreSQL temporal, 53 del panel, lint y compilación. En navegador se comprobaron errores simulados 503/429, conservación de sesión y reintento exitoso con respuesta sintética, además de 320 px con texto al 200 %. Las dos entradas HTTP de error en consola corresponden a esos fallos simulados; no hubo excepciones de la aplicación.

El transporte de ambos proveedores se probó con respuestas simuladas. No se acredita disponibilidad ni calidad de una instancia externa real con estas pruebas.

## Componentes y contratos

Se incorporó [Animated Content de React Bits](https://reactbits.dev/animations/animated-content), instalado desde su registro oficial con `@react-bits/AnimatedContent-TS-TW`. Se adaptó para mantener el contenido visible sin animación y respetar movimiento reducido. Archivo local: `components/AnimatedContent.tsx`.

Las rutas nuevas viven bajo `/api/admin/workspace` y están protegidas por sesión y rol de administrador:

- `GET /companies`, `GET /companies/:id`
- `GET /jobs`, `GET /jobs/:id`
- `GET /participants/:id`
- `GET /queue`, `GET /operations`
- `POST /jobs/:id/assistant`

Se conserva `GET /api/admin/audit` con búsqueda, fechas, filtros y paginación. Las decisiones utilizan los endpoints existentes y mantienen la identidad del envío revisado. Archivar sólo se ofrece para vacantes cerradas y se vuelve a validar en el backend.

**No requiere una migración nueva.** Reiniciar el backend y recargar el panel incorpora las rutas nuevas. El trabajador y la API deben compartir el archivo de señal; el despliegue del piloto ya comparte el volumen correspondiente. La falta de ese archivo en desarrollo se muestra como señal no disponible.

## Autoauditoría y comprobación · 31 de octubre de 2026

| Cambio | Verificación realizada |
|---|---|
| Bandejas completas | PostgreSQL real: siete estados de vacante, tres de empresa, búsqueda, recuentos, orden, paginación y límites; navegador: filtros y regreso conservado. |
| Expedientes e historial | PostgreSQL: contenido enviado frente a contenido publicado, revisión rechazada y borrador; decisiones de empresa separadas de vacantes. Navegador: 12 decisiones y 12 eventos accesibles en dos páginas. |
| Avisos y pendientes | Enlaces codificados al caso, resolución de empresa por perfil o usuario, prioridades ordenadas y gestión individual de participante por CIF. |
| Decisiones | Confirmación, contraseña de aprobación de empresa, motivo obligatorio, cancelación sin escritura, una sola petición ante doble pulsación y conservación de texto tras error. |
| Archivado | PostgreSQL: rechazo de oferta activa y archivado de cerrada, conservando historial. Navegador: acción disponible en cerradas. |
| Actividad | Filtros de sección/tipo/búsqueda/fecha, límites invertidos, paginación y enlace al expediente. |
| Estado operativo | Señal sana, fallida, vencida o ausente; recuentos reales; sin credenciales ni metadatos privados en la respuesta. |
| IA | Tres modos, evidencia exacta, esquema incorrecto, proveedor caído o apagado, aislamiento por rol, límite de consulta, envío obsoleto y cambio durante la petición. Se comprueba que no crea decisiones ni avisos. |
| Diseño y navegación | Poppins, 8 pantallas a 320/430/768/1440 px; 6 pantallas a 320 px y texto al 200 %, sin desbordamiento de página; foco del menú, movimiento reducido y consola sin errores de hidratación en la pasada final. |

Resultados finales:

- **52 pruebas web correctas** mediante `npm test`.
- **167 pruebas de backend correctas** mediante `npm run test:integration:local`. La base temporal se crea, migra y elimina de forma aislada.
- `npx tsc --noEmit`, `npm run lint` y `npm run build` correctos.
- Las comprobaciones de navegador usan datos sintéticos e interceptan solicitudes: no modifican cuentas ni decisiones reales.
- Capturas de revisión locales en `output/playwright/`, excluidas del repositorio.
- Graphify se actualiza al cerrar los cambios.

Hallazgos corregidos durante la auditoría: orden de solicitudes reenviadas por fecha del último envío; destinos de empresa con ID de usuario; copia correcta de una revisión rechazada; separación de decisiones de empresa/vacante; acceso a todo el historial; regreso conservando filtros; sección activa en expedientes; dos etiquetas heredadas de tipo de dato; y diferencia de hidratación provocada por el estilo tipográfico inline del documento.


## Presentación de vacantes

El expediente incorpora un encabezado con estado, acceso a la empresa, cupos ofertados, postulaciones registradas y fecha límite. Las condiciones, descripción, requisitos y beneficios tienen bloques independientes. El listado utiliza etiquetas de tipo/modalidad, iconos y estados diferenciados, conservando filtros y enlaces.

El contenido se presenta con react-markdown y remark-gfm: negritas, encabezados, listas y tablas. No se permite HTML ni imágenes remotas del contenido; los enlaces conservan la transformación segura de URL del renderizador. Las tablas tienen desplazamiento propio. Poppins se conserva incluso en fragmentos de código.

Se verificaron los dos recorridos a 320, 390, 430, 768 y 1440 px sobre la compilación de producción, campos ausentes, una vacante archivada, formularios de decisión y texto al 200 %. La pasada final terminó sin errores de consola. Las nuevas pruebas comprueban formato y contenido inseguro. Las capturas locales están en output/playwright/vacancy-polish-*.png.
