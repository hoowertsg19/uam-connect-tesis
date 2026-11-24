library;

import 'package:flutter/services.dart';

import 'cv_open_result.dart';

const MethodChannel _channel = MethodChannel('uam_connect/cv_opener');

Future<CvOpenResult> openCvUrlPlatform(
  String url, {
  required String filename,
  required String authToken,
}) async {
  try {
    final opened = await _channel.invokeMethod<bool>(
      'openUrl',
      <String, String>{
        'url': url,
        'filename': filename,
        'authToken': authToken,
      },
    );

    if (opened == true) return const CvOpenResult(opened: true);
    return const CvOpenResult(
      opened: false,
      message: 'No se encontró una app compatible para abrir el CV.',
    );
  } on PlatformException catch (error) {
    return CvOpenResult(
      opened: false,
      message: error.message ?? 'No se pudo abrir el CV.',
    );
  } catch (_) {
    return const CvOpenResult(
      opened: false,
      message: 'No se pudo abrir el CV.',
    );
  }
}
