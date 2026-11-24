import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:bolsa_trabajo_uam/core/services/auth_error_handler.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';

class TestSession extends SessionNotifier {
  @override
  Future<String> build() async => 'account-b';
  @override
  Future<void> logout() async {
    state = const AsyncData('');
  }

  @override
  Future<bool> logoutIfToken(String expected, {bool revoke = false}) async {
    if (state.asData?.value != expected) return false;
    await logout();
    return true;
  }
}

DioException denied(int status, String message, {String? code}) {
  final request = RequestOptions(path: '/protected');
  return DioException(
    requestOptions: request,
    response: Response(
      requestOptions: request,
      statusCode: status,
      data: {'success': false, 'message': message, 'code': ?code},
    ),
    type: DioExceptionType.badResponse,
  );
}

void main() {
  test(
    'una respuesta antigua 401 no cierra la sesión de otra cuenta',
    () async {
      final request = RequestOptions(
        path: '/protected',
        headers: {'Authorization': 'Bearer account-a'},
      );
      final error = DioException(
        requestOptions: request,
        response: Response(requestOptions: request, statusCode: 401),
      );
      final action = Provider<Future<bool> Function(Object)>(
        (ref) =>
            (e) => logoutOnUnauthorized(ref, e),
      );
      final container = ProviderContainer(
        overrides: [sessionProvider.overrideWith(TestSession.new)],
      );
      addTearDown(container.dispose);
      await container.read(sessionProvider.future);
      expect(await container.read(action)(error), isFalse);
      expect(container.read(sessionProvider).value, 'account-b');
    },
  );
  test('sesión revocada y 401 genérico obligan a autenticar nuevamente', () {
    expect(
      isUnauthorizedError(
        denied(
          401,
          'La sesión fue revocada. Vuelve a iniciar sesión.',
          code: 'SESSION_REVOKED',
        ),
      ),
      isTrue,
    );
    expect(
      isUnauthorizedError(
        denied(401, 'Inicia sesión para continuar.', code: 'AUTH_REQUIRED'),
      ),
      isTrue,
    );
  });
  test(
    '403 cambio obligatorio y empresa deshabilitada requieren nuevo acceso',
    () {
      expect(
        isUnauthorizedError(
          denied(
            403,
            'Debes cambiar tu contraseña antes de continuar.',
            code: 'PASSWORD_CHANGE_REQUIRED',
          ),
        ),
        isTrue,
      );
      expect(
        isUnauthorizedError(
          denied(
            403,
            'La empresa no está habilitada.',
            code: 'COMPANY_NOT_ENABLED',
          ),
        ),
        isTrue,
      );
    },
  );
  test(
    'rechazo de permisos y contraseña actual incorrecta conservan sesión',
    () {
      expect(
        isUnauthorizedError(denied(403, 'Acceso denegado: Solo empresas.')),
        isFalse,
      );
      expect(
        isUnauthorizedError(
          denied(401, 'La contraseña actual no es correcta.'),
        ),
        isFalse,
      );
      expect(
        isUnauthorizedError(
          denied(
            503,
            'No se puede comprobar la sesión en este momento.',
            code: 'AUTH_SERVICE_UNAVAILABLE',
          ),
        ),
        isFalse,
      );
    },
  );
}
