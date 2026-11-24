library;

import 'package:bolsa_trabajo_uam/core/utils/cv_filename.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/core/config/api_config.dart';

import 'cv_opener_stub.dart'
    if (dart.library.io) 'cv_opener_io.dart'
    if (dart.library.js_interop) 'cv_opener_web.dart';
import 'cv_open_result.dart';

/// Los documentos privados y el JWT sólo se envían al origen de la API.
bool isTrustedCvUrl(String value, String apiBase) {
  final target = Uri.tryParse(value);
  final base = Uri.tryParse(apiBase);
  if (target == null ||
      base == null ||
      !target.isAbsolute ||
      target.userInfo.isNotEmpty ||
      target.hasQuery ||
      target.hasFragment) {
    return false;
  }
  if (target.pathSegments.any(
    (segment) =>
        segment == '.' ||
        segment == '..' ||
        segment.contains('/') ||
        segment.contains('\\'),
  )) {
    return false;
  }
  final prefix = base.path.endsWith('/') ? base.path : '${base.path}/';
  return (target.scheme == 'https' || target.scheme == 'http') &&
      target.scheme == base.scheme &&
      target.host == base.host &&
      target.port == base.port &&
      target.path.startsWith(prefix);
}

Future<CvOpenResult> openCvUrl(
  String? url, {
  String? filename,
  String? downloadUrl,
}) async {
  final normalized = url?.trim() ?? '';
  if (normalized.isEmpty) {
    return Future.value(
      const CvOpenResult(opened: false, message: 'No hay CV disponible.'),
    );
  }

  final normalizedDownloadUrl = downloadUrl?.trim();
  final target = normalizedDownloadUrl?.isNotEmpty == true
      ? normalizedDownloadUrl!
      : normalized;
  if (!isTrustedCvUrl(target, ApiConfig.baseUrl)) {
    return const CvOpenResult(
      opened: false,
      message:
          'Este CV necesita una ruta privada del servicio. Solicita actualizar el documento.',
    );
  }
  final token = await readStoredSessionToken();
  if (token.isEmpty) {
    return const CvOpenResult(
      opened: false,
      message: 'Inicia sesión para abrir el CV.',
    );
  }

  return openCvUrlPlatform(
    target,
    filename: filename?.trim().isNotEmpty == true
        ? filename!.trim()
        : cvFilenameFromUrl(normalized),
    authToken: token,
  );
}
