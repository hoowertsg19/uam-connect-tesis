import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:bolsa_trabajo_uam/features/student/utils/student_cv_error_message.dart';

void main() {
  final request = RequestOptions(path: '/profile/student/cv');

  test('un fallo de red no expone diagnósticos ni datos de solicitud', () {
    final error = DioException(
      requestOptions: request,
      type: DioExceptionType.connectionError,
      message: 'XMLHttpRequest CORS Authorization Bearer synthetic-secret',
    );
    final message = studentCvUploadErrorMessage(error);
    expect(
      message,
      'No se pudo subir tu CV. Revisa tu conexión e inténtalo nuevamente.',
    );
    expect(message, isNot(contains('synthetic-secret')));
    expect(message, isNot(contains('XMLHttpRequest')));
  });

  test('conserva la validación PDF', () {
    expect(
      studentCvUploadErrorMessage(
        const FormatException('El archivo debe ser PDF.'),
      ),
      'El archivo debe ser PDF.',
    );
  });

  test('conserva el rechazo del servidor', () {
    final error = DioException(
      requestOptions: request,
      response: Response(
        requestOptions: request,
        statusCode: 413,
        data: <String, dynamic>{
          'message': 'El PDF supera el límite permitido.',
        },
      ),
    );
    expect(
      studentCvUploadErrorMessage(error),
      'El PDF supera el límite permitido.',
    );
  });

  test('conserva la indicación de sesión vencida', () {
    final error = DioException(
      requestOptions: request,
      response: Response(requestOptions: request, statusCode: 401),
    );
    expect(
      studentCvUploadErrorMessage(error),
      'Tu sesion expiro. Inicia sesion nuevamente.',
    );
  });
}
