class InternshipEnrollment {
  const InternshipEnrollment(this.id, this.name, this.completed);

  final String id;
  final String name;
  final bool completed;

  static List<InternshipEnrollment> fromList(Object? raw) {
    if (raw is! List) return const [];
    return [
      for (final row in raw.whereType<Map>())
        if (row['id'] is String && row['programName'] is String)
          InternshipEnrollment(
            row['id'] as String,
            row['programName'] as String,
            row['completed'] == true,
          ),
    ];
  }
}

class InternshipApplyOptions {
  const InternshipApplyOptions(
    this.eligible,
    this.message,
    this.applicationId,
    this.enrollments,
  );

  final bool eligible;
  final String? message;
  final String? applicationId;
  final List<InternshipEnrollment> enrollments;

  static InternshipApplyOptions? fromJson(Object? json) {
    if (json is! Map) return null;
    return InternshipApplyOptions(
      json['eligible'] == true,
      json['message'] as String?,
      json['applicationId'] as String?,
      InternshipEnrollment.fromList(json['enrollments']),
    );
  }
}

String? internshipStatusLabel(Object? value) => switch (value) {
  'ACCEPTED_PENDING_START' => 'Aceptada · pendiente de inicio',
  'ACTIVE' => 'Activa',
  'COMPLETED' => 'Finalizada',
  'CANCELLED' => 'Cancelada',
  _ => null,
};
