library;

class CompanyNotification {
  const CompanyNotification({
    required this.id,
    required this.userId,
    required this.message,
    required this.isRead,
    required this.createdAt,
    this.type = "GENERIC",
    this.metadata = const {},
  });

  final String id;
  final String userId;
  final String message;
  final bool isRead;
  final DateTime createdAt;
  final String type;
  final Map<String, dynamic> metadata;

  factory CompanyNotification.fromJson(Map<String, dynamic> json) {
    final rawDate = json['createdAt'];
    final parsedDate = rawDate is String ? DateTime.tryParse(rawDate) : null;

    return CompanyNotification(
      id: json['id'] as String? ?? '',
      userId: json['userId'] as String? ?? '',
      message: json['message'] as String? ?? '',
      type: json['type'] as String? ?? 'GENERIC',
      metadata: Map<String, dynamic>.from(json['metadata'] as Map? ?? {}),
      isRead: json['isRead'] == true,
      createdAt: parsedDate ?? DateTime.now(),
    );
  }

  CompanyNotification copyWith({String? message, bool? isRead}) {
    return CompanyNotification(
      id: id,
      userId: userId,
      message: message ?? this.message,
      type: type,
      metadata: metadata,
      isRead: isRead ?? this.isRead,
      createdAt: createdAt,
    );
  }
}
