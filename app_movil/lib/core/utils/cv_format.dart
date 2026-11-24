const cvMaxBytes = 5 * 1024 * 1024;
const cvExtensions = ['pdf', 'docx', 'jpg', 'jpeg', 'png'];
const cvMimeExtensions = {
  'application/pdf': 'pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
      'docx',
  'image/jpeg': 'jpg',
  'image/png': 'png',
};

const cvSignatures = {
  'pdf': [37, 80, 68, 70, 45],
  'docx': [80, 75, 3, 4],
  'jpg': [255, 216, 255],
  'jpeg': [255, 216, 255],
  'png': [137, 80, 78, 71, 13, 10, 26, 10],
};

String? cvMimeForName(String name) {
  final extension = name.split('.').last.toLowerCase();
  for (final format in cvMimeExtensions.entries) {
    if (format.value == extension ||
        (format.value == 'jpg' && extension == 'jpeg')) {
      return format.key;
    }
  }
  return null;
}

String cvDownloadName(String? disposition, String mimeType) {
  final extension = cvMimeExtensions[mimeType]!;
  final name = RegExp(
    r'(?:^|;\s*)filename="([a-zA-Z0-9 _-]+\.[a-zA-Z]+)"',
  ).firstMatch(disposition ?? '')?.group(1);
  final ext = name?.split('.').last.toLowerCase();
  if (name != null &&
      (ext == extension || (extension == 'jpg' && ext == 'jpeg'))) {
    return name;
  }
  return 'curriculum.$extension';
}

class CvMetadata {
  const CvMetadata(this.name, this.mimeType, this.bytes, this.createdAt);

  final String name;
  final String? mimeType;
  final int? bytes;
  final DateTime? createdAt;

  static CvMetadata? fromJson(Object? value) {
    if (value is! Map || value['originalName'] is! String) return null;
    return CvMetadata(
      value['originalName'] as String,
      value['mimeType'] as String?,
      (value['byteSize'] as num?)?.toInt(),
      DateTime.tryParse(value['createdAt'] as String? ?? ''),
    );
  }

  String? get format {
    final extension = cvMimeExtensions[mimeType];
    return extension == 'jpg' ? 'JPEG' : extension?.toUpperCase();
  }

  String get description {
    final date = createdAt?.toLocal();
    return [
      ?format,
      if (bytes != null && bytes! > 0)
        '${(bytes! / 1000).toStringAsFixed(1)} kB',
      if (date != null) '${date.day}/${date.month}/${date.year}',
    ].join(' · ');
  }
}
