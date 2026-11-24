# Diagnóstico de la asistencia de IA

Ejecutar desde `backend_api`. Estos comandos cargan la configuración de ejecución sin imprimir claves, respuestas completas ni ofertas reales. No modifican datos ni activan facturación.

```powershell
npm run ai:verify -- --connection
npm run ai:verify -- --basic
npm run ai:verify
```

- `--connection`: verifica autenticación y disponibilidad del modelo mediante el catálogo. No demuestra que la generación esté operativa.
- `--basic`: solicita una respuesta mínima, con plazo de 20 segundos. Consume una consulta del proveedor.
- Sin opciones: analiza una oferta ficticia y valida esquema y referencias; también consume consultas. El análisis tiene un plazo total de 60 segundos y como máximo un reintento ante HTTP 500, 502 o 503.

Un resultado `AI_PROVIDER_BUSY` con `providerStatus: 503` indica una respuesta temporal de indisponibilidad del proveedor. La autenticación puede funcionar mientras la generación falla. Esperar y reintentar; no confundir este resultado con una clave incorrecta.

Los errores de cuota no se reintentan automáticamente. Revisar disponibilidad y uso en Google AI Studio cuando aparezcan `AI_QUOTA_EXCEEDED` o `AI_QUOTA_UNAVAILABLE`. No hay cambio automático a otro proveedor en este asistente.

El panel recibe un código permitido y una explicación en español, nunca la respuesta privada de Gemini. Los errores de configuración requieren reiniciar el backend después de corregir su configuración. El verificador respeta el bloqueo de IA externa del piloto en producción.
