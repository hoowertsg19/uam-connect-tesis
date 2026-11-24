library;

import 'cv_open_result.dart';

Future<CvOpenResult> openCvUrlPlatform(
  String url, {
  required String filename,
  required String authToken,
}) async {
  return const CvOpenResult(
    opened: false,
    message: 'No se puede abrir el CV en esta plataforma.',
  );
}
