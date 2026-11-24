library;

class StudentNotification {
  const StudentNotification({
    required this.id,
    required this.userId,
    required this.message,
    required this.isRead,
    required this.createdAt,
    this.type = 'GENERIC',
    this.metadata,
  });

  final String id;
  final String userId;
  final String message;
  final bool isRead;
  final DateTime createdAt;
  final String type;
  final Map<String, dynamic>? metadata;

  factory StudentNotification.fromJson(Map<String, dynamic> json) {
    final rawDate = json['createdAt'];
    final parsedDate = rawDate is String ? DateTime.tryParse(rawDate) : null;

    final rawType = json['type'];
    final type = (rawType is String && rawType.isNotEmpty)
        ? rawType
        : 'GENERIC';

    final rawMeta = json['metadata'];
    final metadata = rawMeta is Map<String, dynamic> ? rawMeta : null;

    return StudentNotification(
      id: json['id'] as String? ?? '',
      userId: json['userId'] as String? ?? '',
      message: json['message'] as String? ?? '',
      isRead: json['isRead'] == true,
      createdAt: parsedDate ?? DateTime.now(),
      type: type,
      metadata: metadata,
    );
  }

  StudentNotification copyWith({bool? isRead}) {
    return StudentNotification(
      id: id,
      userId: userId,
      message: message,
      isRead: isRead ?? this.isRead,
      createdAt: createdAt,
      type: type,
      metadata: metadata,
    );
  }

  bool get isApplicationStatusNotification => type == 'APPLICATION_STATUS';

  String? get applicationOutcome {
    if (!isApplicationStatusNotification) return null;
    final status = statusFromMetadata?.toUpperCase();
    return const {'ACCEPTED', 'REJECTED', 'REVIEWING'}.contains(status)
        ? status
        : null;
  }

  String? get applicationId {
    final v = metadata?['applicationId'];
    return v is String && v.isNotEmpty ? v : null;
  }

  String? get jobId {
    final v = metadata?['jobId'];
    return v is String && v.isNotEmpty ? v : null;
  }

  String? get statusFromMetadata {
    final v = metadata?['status'];
    return v is String && v.isNotEmpty ? v : null;
  }

  /// Título derivado del mensaje: texto antes de ":" o primera oración antes de ".".
  /// Fallback: "Notificación".
  String get title {
    if (type == 'COMPANY_NEW_JOB') return 'Nueva oportunidad';
    final trimmed = message.trim();
    if (trimmed.isEmpty) return 'Notificación';

    final byColon = trimmed.split(':').first.trim();
    if (byColon.length >= 6 && byColon.length <= 50) return byColon;

    final byDot = trimmed.split('.').first.trim();
    if (byDot.length >= 6 && byDot.length <= 50) return byDot;

    if (trimmed.length <= 50) return trimmed;

    return '${trimmed.substring(0, 47)}...';
  }

  /// Resto del mensaje después del separador, o el mensaje completo si no hay separador.
  String get body {
    final trimmed = message.trim();
    if (type == 'COMPANY_NEW_JOB') return trimmed;
    if (trimmed.isEmpty) return '';

    final colonIndex = trimmed.indexOf(':');
    if (colonIndex > 0 && colonIndex < 50) {
      final after = trimmed.substring(colonIndex + 1).trim();
      if (after.isNotEmpty) return after;
    }

    final dotIndex = trimmed.indexOf('.');
    if (dotIndex > 0 && dotIndex < 50 && dotIndex < trimmed.length - 1) {
      final after = trimmed.substring(dotIndex + 1).trim();
      if (after.isNotEmpty) return after;
    }

    return trimmed;
  }

  String get relativeTime {
    final now = DateTime.now();
    final diff = now.difference(createdAt);

    if (diff.inMinutes < 1) return 'AHORA';
    if (diff.inMinutes < 60) return 'HACE ${diff.inMinutes} MIN';
    if (diff.inHours < 24) return 'HACE ${diff.inHours} HORAS';
    if (diff.inDays == 1) return 'AYER';
    return 'HACE ${diff.inDays} DÍAS';
  }
}
