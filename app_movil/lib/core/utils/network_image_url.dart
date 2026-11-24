library;

import 'package:bolsa_trabajo_uam/core/config/api_config.dart';

const Map<String, String> flutterImageHeaders = <String, String>{
  'Accept': 'image/jpeg,image/png,image/*;q=0.8',
};

String normalizeNetworkImageUrl(String? value) {
  final trimmed = value?.trim() ?? '';
  if (trimmed.isEmpty) return '';

  final unquoted = _trimWrappingQuotes(trimmed);

  final absolute = _absoluteUrl(unquoted);
  return _forceFlutterSupportedCloudinaryFormat(absolute);
}

String? nullableNetworkImageUrl(String? value) {
  final normalized = normalizeNetworkImageUrl(value);
  return normalized.isEmpty ? null : normalized;
}

String _trimWrappingQuotes(String value) {
  var next = value;
  while (next.startsWith('"') || next.startsWith("'")) {
    next = next.substring(1);
  }
  while (next.endsWith('"') || next.endsWith("'")) {
    next = next.substring(0, next.length - 1);
  }
  return next;
}

String _absoluteUrl(String value) {
  if (value.startsWith('http://') || value.startsWith('https://')) {
    return value;
  }

  if (value.startsWith('//')) {
    return 'https:$value';
  }

  if (!value.startsWith('/')) {
    return value;
  }

  final apiUri = Uri.parse(ApiConfig.baseUrl);
  return apiUri.replace(path: value, query: '').toString();
}

String _forceFlutterSupportedCloudinaryFormat(String value) {
  final uri = Uri.tryParse(value);
  if (uri == null || !uri.host.contains('cloudinary.com')) return value;

  final pathSegments = uri.pathSegments;
  final uploadIndex = pathSegments.indexOf('upload');
  if (uploadIndex == -1 || uploadIndex == pathSegments.length - 1) {
    return value.replaceAll('f_auto', 'f_jpg');
  }

  final nextSegments = List<String>.from(pathSegments);
  for (var index = uploadIndex + 1; index < nextSegments.length; index += 1) {
    final segment = nextSegments[index];
    if (segment.startsWith('v') && int.tryParse(segment.substring(1)) != null) {
      break;
    }
    if (segment.contains('f_auto')) {
      nextSegments[index] = segment.replaceAll('f_auto', 'f_jpg');
      return uri.replace(pathSegments: nextSegments).toString();
    }
    if (segment.contains('f_')) {
      return uri.replace(pathSegments: nextSegments).toString();
    }
  }

  nextSegments.insert(uploadIndex + 1, 'f_jpg,q_auto');
  return uri.replace(pathSegments: nextSegments).toString();
}
