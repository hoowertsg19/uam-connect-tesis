import 'package:flutter_test/flutter_test.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_recommendation_model.dart';
import 'package:bolsa_trabajo_uam/features/student/data/application_coach_model.dart';

void main() {
  test('condiciones heredadas y estipendio', () {
    final job = StudentRecommendedJob.fromJson({
      'id': 'j',
      'title': 'Oferta',
      'offersSalary': true,
      'salaryRange': 'USD 300 - 800',
      'schedule': 'No especificado',
      'contactDetails': 'No definido',
      'benefitsConditions': 'No especificado',
    });
    expect(job.scheduleDisplay, 'Horario no informado');
    expect(job.contactDisplay, 'Contacto no informado');
    expect(job.benefitsDisplay, 'Beneficios no informados');
    expect(job.compensationDisplay, 'USD 300 - 800');
  });
  test('orientación conserva versión y usa términos respetuosos', () {
    final coach = ApplicationCoach.fromJson({
      'jobId': 'j',
      'jobVersionId': 'v1',
      'rows': [
        {'requirement': 'Python', 'status': 'AUSENCIA_O_DUDA'},
      ],
    });
    expect(coach.jobVersionId, 'v1');
    expect(coach.rows.single.statusLabel, 'Por completar');
  });
}
