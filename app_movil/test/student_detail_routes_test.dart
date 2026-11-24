import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/pages/student_detail_routes.dart';

void main() {
  testWidgets('vacante inexistente muestra estado recuperable', (tester) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          studentJobDetailByIdProvider(
            'no-existe',
          ).overrideWith((ref) async => null),
        ],
        child: const MaterialApp(
          home: StudentJobDetailRoute(jobId: 'no-existe'),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(
      find.text('Esta oportunidad ya no está disponible.'),
      findsOneWidget,
    );
    expect(find.text('Volver'), findsOneWidget);
  });

  testWidgets('postulación ausente no muestra datos ficticios', (tester) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          studentApplicationDetailByIdProvider(
            'ajena',
          ).overrideWith((ref) async => null),
        ],
        child: const MaterialApp(
          home: StudentApplicationDetailRoute(applicationId: 'ajena'),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('No se encontró esta postulación.'), findsOneWidget);
  });

  testWidgets('un error ofrece reintentar la lectura', (tester) async {
    var calls = 0;
    await tester.pumpWidget(
      ProviderScope(
        retry: (_, _) => null,
        overrides: [
          studentJobDetailByIdProvider('j').overrideWith((ref) async {
            calls++;
            if (calls == 1) throw Exception('sin conexión');
            return null;
          }),
        ],
        child: const MaterialApp(home: StudentJobDetailRoute(jobId: 'j')),
      ),
    );
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 10));
    expect(find.text('No se pudo cargar la oportunidad.'), findsOneWidget);
    await tester.tap(find.text('Reintentar'));
    await tester.pumpAndSettle();
    expect(
      find.text('Esta oportunidad ya no está disponible.'),
      findsOneWidget,
    );
    expect(calls, 2);
  });
}
