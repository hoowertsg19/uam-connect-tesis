import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:bolsa_trabajo_uam/features/student/data/application_history.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/widgets/application_history_section.dart';

void main() {
  testWidgets('historial traduce el catálogo EV_APP real del backend', (
    tester,
  ) async {
    final history = ApplicationHistory.fromJson({
      'applicationId': 'a1',
      'jobVersion': {
        'id': 'v1',
        'versionNumber': 1,
        'snapshot': {'title': 'Analista'},
      },
      'documents': [],
      'events': [
        for (final code in ['EV_APP_01', 'EV_APP_02', 'EV_APP_03', 'EV_APP_04'])
          {
            'id': code,
            'eventType': code,
            'actor': {'id': 'u1', 'name': 'Prueba', 'role': 'STUDENT'},
            'createdAt': '2026-10-25T12:00:00Z',
            'fromStatus': 'PENDING',
            'toStatus': 'PENDING',
          },
      ],
    });
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          applicationHistoryProvider(
            'participants/applications/a1',
          ).overrideWith((ref) async => history),
        ],
        child: const MaterialApp(
          home: Scaffold(
            body: SingleChildScrollView(
              child: ApplicationHistorySection(applicationId: 'a1'),
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    for (final text in [
      'Postulación enviada',
      'Cambio de estado',
      'Retiro permanente',
      'CV reemplazado',
    ]) {
      expect(find.text(text), findsOneWidget);
    }
    expect(tester.takeException(), isNull);
  });
}
