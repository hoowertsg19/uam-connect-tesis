class ApplicationHistoryEvent {
  final String id, eventType, actorId, actorName, actorRole;
  final DateTime? createdAt;
  final String? fromStatus,
      toStatus,
      reason,
      previousCvDocumentId,
      newCvDocumentId;
  ApplicationHistoryEvent.fromJson(Map<String, dynamic> json)
    : id = json['id'] as String? ?? '',
      eventType = json['eventType'] as String? ?? '',
      actorId = (json['actor'] as Map?)?['id'] as String? ?? '',
      actorName = (json['actor'] as Map?)?['name'] as String? ?? 'Sistema',
      actorRole = (json['actor'] as Map?)?['role'] as String? ?? '',
      createdAt = DateTime.tryParse(json['createdAt'] as String? ?? ''),
      fromStatus = json['fromStatus'] as String?,
      toStatus = json['toStatus'] as String?,
      reason = json['reason'] as String?,
      previousCvDocumentId = json['previousCvDocumentId'] as String?,
      newCvDocumentId = json['newCvDocumentId'] as String?;
}

class ApplicationDocument {
  final String id, originalName, sha256;
  final int byteSize;
  ApplicationDocument.fromJson(Map<String, dynamic> json)
    : id = json['id'] as String? ?? '',
      originalName = json['originalName'] as String? ?? 'CV.pdf',
      sha256 = json['sha256'] as String? ?? '',
      byteSize = (json['byteSize'] as num?)?.toInt() ?? 0;
}

class ApplicationHistory {
  final String applicationId;
  final Map<String, dynamic> jobVersion;
  final List<ApplicationHistoryEvent> events;
  final List<ApplicationDocument> documents;
  ApplicationHistory.fromJson(Map<String, dynamic> json)
    : applicationId = json['applicationId'] as String? ?? '',
      jobVersion = Map<String, dynamic>.from(json['jobVersion'] as Map? ?? {}),
      events = (json['events'] as List? ?? [])
          .map(
            (e) => ApplicationHistoryEvent.fromJson(
              Map<String, dynamic>.from(e as Map),
            ),
          )
          .toList(),
      documents = (json['documents'] as List? ?? [])
          .map(
            (e) => ApplicationDocument.fromJson(
              Map<String, dynamic>.from(e as Map),
            ),
          )
          .toList();
}
