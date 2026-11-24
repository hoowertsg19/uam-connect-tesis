import 'dart:async';
import 'dart:js_interop';
import 'package:web/web.dart' as web;
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/core/utils/cv_format.dart';
import 'cv_open_result.dart';
import 'session_signals_web.dart';

Future<CvOpenResult> openCvUrlPlatform(
  String url, {
  required String filename,
  required String authToken,
}) async {
  try {
    final headers = web.Headers()
      ..set('Authorization', 'Bearer $authToken')
      ..set('Accept', cvMimeExtensions.keys.join(', '));
    final response = await web.window
        .fetch(
          url.toJS,
          web.RequestInit(
            method: 'GET',
            headers: headers,
            redirect: 'error',
            cache: 'no-store',
          ),
        )
        .toDart;
    if (!response.ok) {
      return const CvOpenResult(
        opened: false,
        message:
            'No se pudo descargar el CV. Comprueba tu sesión y vuelve a intentarlo.',
      );
    }
    final blob = await response.blob().toDart;
    if (await readStoredSessionToken() != authToken) {
      return const CvOpenResult(
        opened: false,
        message: 'La sesión cambió mientras se descargaba el CV.',
      );
    }
    final mime = blob.type.split(';').first.trim().toLowerCase();
    if (blob.size == 0 ||
        blob.size > cvMaxBytes ||
        !cvMimeExtensions.containsKey(mime)) {
      return const CvOpenResult(
        opened: false,
        message: 'El documento no es válido o supera el tamaño permitido.',
      );
    }
    final objectUrl = web.URL.createObjectURL(blob);
    final signals = createSessionSignals();
    Timer? expiry;
    StreamSubscription<void>? subscription;
    var released = false;
    void release() {
      if (released) return;
      released = true;
      expiry?.cancel();
      subscription?.cancel();
      signals.dispose();
      web.URL.revokeObjectURL(objectUrl);
    }

    try {
      subscription = signals.changes.listen((_) => release());
      final anchor = web.document.createElement('a') as web.HTMLAnchorElement;
      anchor.href = objectUrl;
      anchor.download = cvDownloadName(
        response.headers.get('Content-Disposition'),
        mime,
      );
      anchor.click();
      expiry = Timer(const Duration(seconds: 30), release);
    } catch (_) {
      release();
      rethrow;
    }
    return const CvOpenResult(opened: true);
  } catch (_) {
    return const CvOpenResult(
      opened: false,
      message:
          'No se pudo descargar el CV. Comprueba tu conexión y vuelve a intentarlo.',
    );
  }
}
