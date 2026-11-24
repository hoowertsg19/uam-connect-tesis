# Perfil público y comunidad de empresa

El perfil es consultable por participantes autenticados. Sólo presenta empresas aprobadas, información pública, fotos de su galería y ofertas abiertas con capacidad disponible. No incluye el correo de la cuenta, NIF, teléfono privado, contacto administrativo ni lista de seguidores.

## Seguimiento y avisos

- `GET /api/participants/companies/:companyId`: presentación, métricas, galería, relación de seguimiento y ofertas paginadas.
- Filtros de ofertas: `search`, `modality`, `opportunityType`, `sort=recent|closing`, `page`. Se limita la respuesta a 12 ofertas por página y se corrige una página que dejó de existir.
- `PUT /api/participants/companies/:companyId/follow`: admite `following` y/o `notificationsEnabled`, exclusivamente booleanos. La identidad se obtiene del token, nunca del cuerpo.
- Seguir activa inicialmente los avisos. Silenciar conserva el seguimiento y el contador. Dejar de seguir elimina la suscripción. Las operaciones son idempotentes y se serializan por empresa.
- Al aprobar la **primera publicación** se crean avisos `COMPANY_NEW_JOB` en el buzón `IN_APP`, en la misma transacción que publica la oferta. Las revisiones, pausas y reanudaciones no generan otro aviso de oferta nueva.
- La entrega por lotes conserva la clave única oportunidad/persona/canal, respeta la campana de cada suscripción y no envía correo. No depende de un trabajador adicional.
- El aviso abre el detalle vigente de la oferta. Los avisos anteriores permanecen en el historial si se silencia o deja de seguir a la empresa.

## Métricas

El perfil privado `GET /api/company/profile` incluye `metrics: { followers, publishedVacancies, activeVacancies }` de la empresa autenticada. Debajo del encabezado se muestran seguidores, vacantes publicadas y vacantes activas (`OPEN`), en un bloque separado que conserva el efecto de contracción, identidad compacta y estiramiento del encabezado original. Los borradores nunca cuentan como publicaciones y una nueva versión no suma otra vacante. En Flutter, deslizar hacia abajo actualiza los datos sin descartar los cambios pendientes del formulario. Los indicadores se apilan con texto ampliado.

- **Seguidores:** suscripciones vigentes, sin revelar identidades.
- **Publicadas:** vacantes distintas con evidencia de publicación; las versiones no se cuentan como ofertas adicionales.
- **Procesos con selección:** porcentaje de vacantes publicadas y cerradas o archivadas que tienen al menos una candidatura `ACCEPTED`. Varias candidaturas seleccionadas en una misma vacante cuentan como un proceso.
- Sin procesos cerrados se devuelve `selectionRate: null`, presentado como «—».
- Este indicador no certifica una contratación formal. La interfaz explica su base al tocarlo.
- Las métricas se leen en una transacción `RepeatableRead` para no mezclar denominadores y resultados de instantes distintos.

## Galería

- `GET /api/company/profile/gallery`: galería de la empresa autenticada.
- `POST /api/company/profile/gallery`: multipart con `image` y `caption` opcional de hasta 120 caracteres.
- `DELETE /api/company/profile/gallery/:photoId`: sólo permite retirar fotos de la empresa autenticada.
- Máximo ocho fotos, JPG/PNG de hasta 2 MB, validación de firma y procesamiento como imagen en Cloudinary. No admite URLs suministradas por el cliente.
- El límite se valida bajo bloqueo en PostgreSQL. Si una subida pierde un cupo ante otra petición concurrente, se limpia la imagen remota que no se pudo guardar.
- Los identificadores internos de Cloudinary no se exponen en el perfil público.
- En Flutter se gestiona desde **Perfil de empresa → Galería de la empresa → Fotos de tu empresa**. El participante puede ampliar las fotos y leer sus descripciones.

## Despliegue y comprobación

Migración aditiva: `20261031000000_company_community`.

Desde `backend_api`:

```text
npm run prisma:generate
npx prisma migrate deploy
npm test
```

Integración con PostgreSQL desechable:

```text
npm run test:integration
```

Si se utiliza PostgreSQL local y no Docker:

```text
npm run test:integration:local
```

El ejecutor local sólo admite un servidor en loopback, crea una base `uam_test_community_*` con nombre aleatorio, aplica las migraciones y elimina únicamente esa base al terminar. Necesita permiso para crear bases. No imprime configuración y desactiva correo e IA externa para las pruebas.

La integración prueba la aprobación por HTTP, seguimiento concurrente, campana, deduplicación, métricas, filtros, privacidad y subidas concurrentes con el servicio de imágenes simulado.

La revisión manual pendiente es seleccionar y subir una foto real desde el dispositivo, comprobar su apertura desde el perfil público y revisar la apariencia con las imágenes de cada empresa.
