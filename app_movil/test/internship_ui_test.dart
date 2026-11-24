import 'package:bolsa_trabajo_uam/features/student/data/internship_model.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/widgets/internship_panel.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets('permite elegir una matrícula elegible', (tester) async {
    String? selection;
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: Builder(
            builder: (context) => TextButton(
              onPressed: () async {
                selection = await chooseInternshipEnrollment(context, const [
                  InternshipEnrollment('a', 'Carrera A', true),
                  InternshipEnrollment('b', 'Carrera B', false),
                  InternshipEnrollment('c', 'Carrera C', false),
                ]);
              },
              child: const Text('Elegir matrícula'),
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.text('Elegir matrícula'));
    await tester.pumpAndSettle();
    expect(
      find.text('Carrera A · Pasantía curricular completada'),
      findsOneWidget,
    );
    await tester.tap(find.text('Carrera C'));
    await tester.pumpAndSettle();
    expect(selection, 'c');
  });

  testWidgets('muestra reserva vigente mientras se resuelve la cancelación', (
    tester,
  ) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          internshipCaseProvider((true, 'app')).overrideWith(
            (ref) async => {
              'applicable': true,
              'commitment': {
                'status': 'ACCEPTED_PENDING_START',
                'kind': 'CURRICULAR',
                'cancelRequested': true,
              },
            },
          ),
        ],
        child: const MaterialApp(
          home: Scaffold(
            body: InternshipPanel(applicationId: 'app', company: true),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Aceptada · pendiente de inicio'), findsOneWidget);
    expect(find.textContaining('La reserva sigue vigente'), findsOneWidget);
    expect(find.text('Solicitar cancelación'), findsNothing);
  });
}
