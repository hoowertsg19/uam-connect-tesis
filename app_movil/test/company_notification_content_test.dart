import 'package:flutter_test/flutter_test.dart';
import 'package:bolsa_trabajo_uam/features/company/data/company_notification_model.dart';

void main() {
  test(
    'aviso de mantenimiento conserva mensaje, tipo y metadatos al marcar leído',
    () {
      const message = 'Mantenimiento del sistema el lunes';
      final n = CompanyNotification.fromJson({
        'id': 'n',
        'message': message,
        'type': 'SYSTEM',
        'metadata': {'event': 'maintenance'},
      }).copyWith(isRead: true);
      expect(n.message, message);
      expect(n.type, 'SYSTEM');
      expect(n.metadata['event'], 'maintenance');
    },
  );
}
