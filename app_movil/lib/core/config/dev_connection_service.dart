import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';

import 'api_config.dart';

/// Resultados diagnósticos diferenciados para comprobación de red en DEBUG.
enum DevDiagnosticOutcome {
  connected,
  connectedRegistrationDisabled,
  backendUnavailable,
  wrongIpOrUnreachable,
  timeout,
  unexpectedResponse,
  invalidUrl,
}

class DevDiagnosticResult {
  const DevDiagnosticResult({
    required this.outcome,
    required this.isReachable,
    required this.title,
    required this.message,
    this.normalizedUrl,
    this.statusCode,
  });

  final DevDiagnosticOutcome outcome;
  final bool isReachable;
  final String title;
  final String message;
  final String? normalizedUrl;
  final int? statusCode;
}

/// Comprueba conectividad contra un endpoint público sin enviar credenciales.
class DevConnectionService {
  const DevConnectionService._();

  static Future<DevDiagnosticResult> testConnectivity(
    String rawInput, {
    Dio? dioOverride,
  }) async {
    if (!kDebugMode) {
      return const DevDiagnosticResult(
        outcome: DevDiagnosticOutcome.invalidUrl,
        isReachable: false,
        title: 'No disponible',
        message: 'La configuración de desarrollo solo existe en modo DEBUG.',
      );
    }

    final validation = ApiConfig.validateAndNormalizeDevUrl(rawInput);
    if (!validation.isValid || validation.normalizedUrl == null) {
      return DevDiagnosticResult(
        outcome: DevDiagnosticOutcome.invalidUrl,
        isReachable: false,
        title: 'Dirección inválida',
        message: validation.errorMessage ?? 'Revisa el formato ingresado.',
      );
    }

    final targetBaseUrl = validation.normalizedUrl!;
    final ownsDio = dioOverride == null;
    final dio = dioOverride ??
        Dio(
          BaseOptions(
            connectTimeout: const Duration(seconds: 4),
            receiveTimeout: const Duration(seconds: 5),
            sendTimeout: const Duration(seconds: 4),
          ),
        );

    final targetUri = Uri.parse(targetBaseUrl).resolve('auth/privacy-policy');

    try {
      // Endpoint público sin Authorization ni cookies de sesión.
      final response = await dio.getUri<dynamic>(
        targetUri,
        options: Options(
          headers: const {'Accept': 'application/json'},
          validateStatus: (_) => true,
        ),
      );

      final code = response.statusCode ?? 0;
      final body = response.data;
      if (code == 200 && body is Map && body['success'] == true) {
        final data = body['data'];
        if (data is Map) {
          final registrationAvailable = data['registrationAvailable'] == true;
          if (registrationAvailable) {
            return DevDiagnosticResult(
              outcome: DevDiagnosticOutcome.connected,
              isReachable: true,
              title: 'Conectado',
              message: 'Servidor conectado correctamente.',
              normalizedUrl: targetBaseUrl,
              statusCode: code,
            );
          }
          return DevDiagnosticResult(
            outcome: DevDiagnosticOutcome.connectedRegistrationDisabled,
            isReachable: true,
            title: 'Servidor alcanzable',
            message:
                'El servidor respondió, pero el registro no está disponible actualmente.',
            normalizedUrl: targetBaseUrl,
            statusCode: code,
          );
        }
      }

      return DevDiagnosticResult(
        outcome: DevDiagnosticOutcome.unexpectedResponse,
        isReachable: false,
        title: 'Respuesta HTTP inesperada',
        message: code > 0
            ? 'El servidor respondió con HTTP $code o un formato distinto al esperado de UAM Connect.'
            : 'El servicio en esa dirección devolvió una respuesta incompatible con UAM Connect.',
        normalizedUrl: targetBaseUrl,
        statusCode: code > 0 ? code : null,
      );
    } on DioException catch (error) {
      return _classifyDioError(error, targetBaseUrl);
    } catch (_) {
      return DevDiagnosticResult(
        outcome: DevDiagnosticOutcome.unexpectedResponse,
        isReachable: false,
        title: 'Error de comprobación',
        message:
            'No se pudo interpretar la respuesta del servidor. Verifica que backend_api esté activo.',
        normalizedUrl: targetBaseUrl,
      );
    } finally {
      if (ownsDio) {
        dio.close(force: true);
      }
    }
  }

  static DevDiagnosticResult _classifyDioError(
    DioException error,
    String normalizedUrl,
  ) {
    if (error.type == DioExceptionType.connectionTimeout ||
        error.type == DioExceptionType.receiveTimeout ||
        error.type == DioExceptionType.sendTimeout) {
      return DevDiagnosticResult(
        outcome: DevDiagnosticOutcome.timeout,
        isReachable: false,
        title: 'Tiempo de espera agotado',
        message:
            'No hubo respuesta a tiempo. Puede deberse a una IP incorrecta, firewall en Windows bloqueando el puerto 5000 o aislamiento de clientes en la red Wi-Fi.',
        normalizedUrl: normalizedUrl,
      );
    }

    final detail = '${error.message ?? ''} ${error.error ?? ''}'.toLowerCase();

    if (detail.contains('refused') ||
        detail.contains('errno = 111') ||
        detail.contains('errno = 10061') ||
        detail.contains('econnrefused')) {
      return DevDiagnosticResult(
        outcome: DevDiagnosticOutcome.backendUnavailable,
        isReachable: false,
        title: 'Backend no disponible',
        message:
            'Se alcanzó el equipo, pero backend_api no está escuchando en ese puerto. Verifica que el servidor Node esté encendido.',
        normalizedUrl: normalizedUrl,
      );
    }

    if (detail.contains('no route') ||
        detail.contains('network is unreachable') ||
        detail.contains('failed host lookup') ||
        detail.contains('timed out') ||
        detail.contains('errno = 113') ||
        detail.contains('errno = 101') ||
        detail.contains('errno = 10051') ||
        detail.contains('errno = 10065')) {
      return DevDiagnosticResult(
        outcome: DevDiagnosticOutcome.wrongIpOrUnreachable,
        isReachable: false,
        title: 'Servidor inaccesible',
        message:
            'No se encontró el servidor. Verifica que ambos dispositivos estén conectados a la misma red, revisa la IPv4 con ipconfig y descarta aislamiento de clientes o firewall.',
        normalizedUrl: normalizedUrl,
      );
    }

    if (error.type == DioExceptionType.connectionError) {
      return DevDiagnosticResult(
        outcome: DevDiagnosticOutcome.wrongIpOrUnreachable,
        isReachable: false,
        title: 'Sin conexión al servidor',
        message:
            'No se pudo establecer conexión con el backend. Verifica que ambos dispositivos estén en la misma red y sin bloqueo de firewall en el puerto 5000.',
        normalizedUrl: normalizedUrl,
      );
    }

    return DevDiagnosticResult(
      outcome: DevDiagnosticOutcome.unexpectedResponse,
      isReachable: false,
      title: 'Respuesta inesperada',
      message:
          'No se pudo completar la prueba contra el servidor. Comprueba que la dirección corresponda a backend_api.',
      normalizedUrl: normalizedUrl,
      statusCode: error.response?.statusCode,
    );
  }
}
