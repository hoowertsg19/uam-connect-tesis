library;

import 'cv_format.dart';

String cvFilenameFromUrl(String? url, {String fallback = 'CV adjuntado'}) {
  final trimmedUrl = url?.trim() ?? '';
  if (trimmedUrl.isEmpty) return fallback;

  try {
    final uri = Uri.parse(trimmedUrl);
    final rawSegment = uri.pathSegments.lastWhere(
      (segment) => segment.trim().isNotEmpty,
      orElse: () => '',
    );
    if (rawSegment.isEmpty) return fallback;

    var name = Uri.decodeComponent(rawSegment);
    name = name.replaceAll(RegExp(r'\?.*$'), '');
    name = name.replaceAll(RegExp(r'^v\d+_'), '');
    name = name.replaceFirst(
      RegExp(r'^student_cv_[0-9a-fA-F-]{32,36}_?', caseSensitive: false),
      '',
    );
    name = name.replaceFirst(
      RegExp(
        r'^application_cv_[0-9a-fA-F-]{32,36}_[0-9a-fA-F-]{32,36}_\d+_?',
        caseSensitive: false,
      ),
      '',
    );

    if (['pdf', 'download', 'cv'].contains(name.toLowerCase()) ||
        name.trim().isEmpty) {
      return fallback;
    }
    if (cvMimeForName(name) == null) name = '$name.pdf';

    name = name
        .replaceAll(RegExp(r'[_-]+'), ' ')
        .replaceAll(RegExp(r'\s+'), ' ')
        .trim();
    if (name.isEmpty || name.toLowerCase() == '.pdf') return fallback;
    return _truncateFilename(name);
  } catch (_) {
    return fallback;
  }
}

String _truncateFilename(String name) {
  if (name.length <= 34) return name;
  final dot = name.lastIndexOf('.');
  final extension = dot > 0 ? name.substring(dot) : '';
  final base = dot > 0 ? name.substring(0, dot) : name;
  final maxBase = 31 - extension.length;
  if (maxBase <= 8) return '${name.substring(0, 31)}...';
  return '${base.substring(0, maxBase)}...$extension';
}
