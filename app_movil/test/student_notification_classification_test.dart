import 'package:flutter_test/flutter_test.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_notification_model.dart';

void main() {
  test('un rechazo no se interpreta como selección', () {
    final notification = StudentNotification.fromJson({
      'message': 'No seleccionado para la oportunidad',
      'type': 'APPLICATION_STATUS',
      'metadata': {'status': 'REJECTED'},
    });
    expect(notification.applicationOutcome, 'REJECTED');
  });

  test('aviso antiguo sin estado conserva clasificación neutral', () {
    final notification = StudentNotification.fromJson({
      'message': 'Tu postulación fue seleccionada',
      'type': 'APPLICATION_STATUS',
    });
    expect(notification.applicationOutcome, isNull);
  });
}
