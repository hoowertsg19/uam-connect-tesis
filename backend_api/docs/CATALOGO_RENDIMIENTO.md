# Decisión de rendimiento del catálogo para beta

Se mantiene la implementación actual después de medirla; no se añadió un servicio ni se alteró la semántica de búsqueda/recomendación. La paginación en memoria sigue siendo un límite conocido, no una optimización declarada como realizada.

## Medición reproducible

Desde `backend_api`, establecer temporalmente `RUN_CATALOG_BENCHMARK=1` en el proceso y ejecutar `npm run test:integration:local -- catalog_performance_postgres.test.js`. El runner exige PostgreSQL loopback, crea una base nueva `uam_test_*`, aplica migraciones y elimina exclusivamente esa base. No ejecutar el fixture directamente contra otra base. Desactivar la bandera al terminar.

El escenario crea 250, 1.000 y 3.000 ofertas publicadas con texto, versiones, modalidades/ubicaciones variadas, perfil/habilidades y 30 guardadas. Mide explorar, recomendar, filtrar y guardadas; tres muestras calientes por escenario. Cuenta eventos SQL Prisma reales (sin guardar sentencias), latencia total, delta de heap y RSS al finalizar. GC explícito antes de las muestras reduce la influencia de la siembra. No mide pico de memoria, concurrencia ni SLA del servidor destino. Comprueba repetibilidad y que no se repiten IDs entre páginas.

| Ofertas | Explorar mediana/máximo ms | Recomendar mediana/máximo ms | Filtrar mediana/máximo ms | Guardadas mediana/máximo ms |
|---:|---:|---:|---:|---:|
| 250 | 22,26 / 24,31 | 34,91 / 35,34 | 17,45 / 17,78 | 5,82 / 5,83 |
| 1.000 | 52,25 / 55,20 | 123,28 / 123,61 | 53,99 / 57,96 | 5,96 / 6,14 |
| 3.000 | 153,51 / 170,70 | 343,75 / 357,94 | 169,48 / 175,25 | 9,29 / 10,70 |

Se observaron nueve consultas SQL por solicitud. RSS del proceso al finalizar las muestras: hasta 174,06 MiB en el tramo 250, 233,16 MiB en 1.000 y 376,64 MiB en 3.000; delta de heap máximo por solicitud de la medición completa: 31,14 MiB. RSS incluye runtime, siembra, Prisma y memoria retenida; no equivale al consumo incremental de una solicitud ni es una reserva de memoria garantizada.

## Justificación y límite

No se reprodujo una degradación que justifique rehacer el catálogo para una beta limitada en este host. Las facetas globales, comparación de texto sin acentos, disponibilidad por cupos y orden por compatibilidad se calculan sobre la copia publicada; introducir `take/skip` antes de esos cálculos cambiaría resultados/totales y páginas. Eso sería una regresión, no una mejora segura.

No se inventa un número autorizado de usuarios/ofertas ni un SLA a partir de estas muestras. Antes de abrir el entorno destino, medir con el volumen/concurrencia esperados y sus recursos; si no cumple el presupuesto acordado, optimizar consulta/proyección y paginación conservando esos contratos. Estos resultados locales no acreditan capacidad productiva. Las evidencias detalladas están en `outputs/cierre_auditoria_beta/catalogo-mediciones-final.json` y el log del benchmark, ignorados por Git.
