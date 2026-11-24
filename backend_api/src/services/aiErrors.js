"use strict";
const MESSAGES = {
  AI_DISABLED:
    "La asistencia externa no está habilitada en este entorno. Continúa la revisión manual; su activación requiere configuración y autorización del entorno.",
  AI_KEY_REQUIRED:
    "Falta la clave de Gemini en el backend. Completa la clave en la configuración del backend y reinicia el servidor.",
  AI_KEY_INVALID:
    "Gemini rechazó la clave de acceso. Revisa la clave en Google AI Studio, actualízala en el backend y reinicia el servidor.",
  AI_PERMISSION_DENIED:
    "La clave no tiene permiso para consultar Gemini o está bloqueada. Revisa el proyecto y las restricciones de la clave en Google AI Studio.",
  AI_MODEL_UNAVAILABLE:
    "El modelo configurado no está disponible para este proyecto o esta versión de la API. Revisa los modelos habilitados en Google AI Studio.",
  AI_QUOTA_EXCEEDED:
    "Gemini informó que se alcanzó el límite de consultas o la cuota del proyecto. Espera a su renovación o revisa el uso en Google AI Studio. No se cambió de proveedor.",
  AI_QUOTA_UNAVAILABLE:
    "El proyecto no tiene cuota disponible para el modelo seleccionado. Revisa su disponibilidad en el nivel gratuito de Google AI Studio. No se activó consumo de pago.",
  AI_REGION_UNSUPPORTED:
    "El nivel gratuito de Gemini no está disponible para la región del proyecto. Revisa la disponibilidad en Google AI Studio.",
  AI_REQUEST_REJECTED:
    "Gemini rechazó los parámetros de la consulta. Revisa la compatibilidad del modelo configurado.",
  AI_PROVIDER_BUSY:
    "El proveedor de IA está temporalmente ocupado. Intenta de nuevo dentro de unos momentos.",
  AI_TIMEOUT:
    "El proveedor de IA tardó demasiado en responder. Intenta de nuevo dentro de unos momentos.",
  AI_CONNECTION_FAILED:
    "No pudimos conectar con el proveedor de IA. Revisa la conexión a Internet y que el servicio esté disponible.",
  AI_RESPONSE_TRUNCATED:
    "La respuesta de IA quedó incompleta. Intenta de nuevo; no se ha aplicado ninguna decisión.",
  AI_CONTENT_BLOCKED:
    "El proveedor no generó un análisis para este contenido. Puedes continuar la revisión manual.",
  AI_RESPONSE_INVALID:
    "El proveedor devolvió una respuesta que no pudimos interpretar. Intenta de nuevo; no se ha aplicado ninguna decisión.",
  AI_EVIDENCE_INVALID:
    "La respuesta incluyó referencias que no pudimos comprobar en la oferta. Intenta de nuevo o continúa la revisión manual.",
  AI_PROVIDER_UNSUPPORTED:
    "El proveedor de IA configurado no es compatible con este asistente.",
  AI_POLICY_DISABLED:
    "La política actual del piloto no permite IA externa en producción.",
  AI_VERIFICATION_FAILED:
    "No se pudo comprobar la asistencia de IA. No se mostraron credenciales ni contenido privado.",
};
function aiError(code, statusCode = 503, providerStatus) {
  const safe = Object.hasOwn(MESSAGES, code) ? code : "AI_VERIFICATION_FAILED";
  return Object.assign(new Error(MESSAGES[safe]), {
    code: safe,
    statusCode,
    ...(Number.isInteger(providerStatus) ? { providerStatus } : {}),
  });
}
function providerError(status, payload) {
  const error = payload?.error || {},
    text = typeof error.message === "string" ? error.message : "";
  const reasons = Array.isArray(error.details)
    ? error.details.map((d) => d?.reason).filter((v) => typeof v === "string")
    : [];
  if (
    status === 401 ||
    reasons.some((r) => ["API_KEY_INVALID", "API_KEY_EXPIRED"].includes(r))
  )
    return aiError("AI_KEY_INVALID", 503, status);
  if (status === 403) return aiError("AI_PERMISSION_DENIED", 503, status);
  if (status === 404) return aiError("AI_MODEL_UNAVAILABLE", 503, status);
  if (status === 429) {
    const zero =
      Array.isArray(error.details) &&
      error.details.some(
        (d) =>
          Array.isArray(d?.violations) &&
          d.violations.some((v) => String(v.quotaValue) === "0"),
      );
    return aiError(
      zero || /limit:\s*0\b/i.test(text)
        ? "AI_QUOTA_UNAVAILABLE"
        : "AI_QUOTA_EXCEEDED",
      429,
      status,
    );
  }
  if (status === 400) {
    if (/api key not valid|invalid api key|key expired/i.test(text))
      return aiError("AI_KEY_INVALID", 503, status);
    if (
      /free tier.*(?:not available|not supported).*country|region.*not supported/i.test(
        text,
      )
    )
      return aiError("AI_REGION_UNSUPPORTED", 503, status);
    return aiError("AI_REQUEST_REJECTED", 502, status);
  }
  if (status === 408 || status === 504)
    return aiError("AI_TIMEOUT", 504, status);
  return aiError("AI_PROVIDER_BUSY", 503, status);
}
module.exports = { MESSAGES, aiError, providerError };
