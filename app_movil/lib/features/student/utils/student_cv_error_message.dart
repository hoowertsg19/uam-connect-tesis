import 'package:dio/dio.dart';

import '../../../core/services/auth_error_handler.dart';

/// El transporte no debe mostrar detalles internos de Dio, CORS o la solicitud.
String studentCvUploadErrorMessage(Object error) {
  if (error is FormatException) return error.message;
  if (error is DioException && error.response == null) {
    return 'No se pudo subir tu CV. Revisa tu conexión e inténtalo nuevamente.';
  }
  return authAwareMessage(error, fallback: 'No se pudo actualizar tu CV.');
}
