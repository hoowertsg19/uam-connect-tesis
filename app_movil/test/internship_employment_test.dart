import 'package:bolsa_trabajo_uam/features/company/data/company_internship.dart';
import 'package:bolsa_trabajo_uam/features/company/presentation/pages/company_internships_screen.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_test/flutter_test.dart';
import 'helpers/local_google_fonts.dart';

class TestSession extends SessionNotifier {
  @override
  Future<String> build() async => 'synthetic-session';
}

void main() {
  useLocalGoogleFonts();
  testWidgets('visualiza el resultado pendiente en el expediente finalizado', (
    tester,
  ) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          sessionProvider.overrideWith(TestSession.new),
          companyInternshipProvider('app').overrideWith(
            (ref) async => CompanyInternship.fromJson({
              'applicationId': 'app',
              'title': 'Pasantía QA',
              'participant': 'Persona QA',
              'commitment': {'status': 'COMPLETED'},
              'enrollment': {'name': 'Carrera QA'},
              'outcome': null,
            }),
          ),
        ],
        child: ScreenUtilInit(
          designSize: const Size(390, 844),
          builder: (_, _) => const MaterialApp(
            home: CompanyInternshipsScreen(applicationId: 'app'),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Matrícula · Carrera QA'), findsOneWidget);
    expect(find.text('Resultado laboral pendiente'), findsOneWidget);
    expect(find.text('Registrar resultado laboral'), findsOneWidget);
  });

  test('distingue un compromiso finalizado pendiente de un no contratado', () {
    final row = {
      'applicationId': 'app-01',
      'title': 'Pasantía QA',
      'participant': 'Persona QA',
      'commitment': {'status': 'COMPLETED'},
      'outcome': null,
    };
    expect(CompanyInternship.fromJson(row).outcome, isNull);
    row['outcome'] = {
      'status': 'NOT_HIRED',
      'hiredOn': null,
      'position': null,
      'decidedAt': '2026-10-10T06:00:00Z',
    };
    final result = CompanyInternship.fromJson(row).outcome!;
    expect(result.label, 'No contratado');
    expect(result.hiredOn, isNull);
  });

  testWidgets('la contratación pide una fecha antes de pasar a confirmación', (
    tester,
  ) async {
    await tester.pumpWidget(
      const MaterialApp(home: Scaffold(body: EmploymentResultDialog())),
    );
    await tester.tap(find.byType(DropdownButtonFormField<String>));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Contratado').last);
    await tester.pumpAndSettle();
    expect(find.text('Seleccionar fecha de contratación'), findsOneWidget);
    final review = tester.widget<FilledButton>(
      find.widgetWithText(FilledButton, 'Revisar'),
    );
    expect(review.onPressed, isNull);
  });

  testWidgets('confirma un no contratado y entrega solo el resultado', (
    tester,
  ) async {
    Map<String, String>? saved;
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: Builder(
            builder: (context) => TextButton(
              onPressed: () async {
                saved = await showDialog<Map<String, String>>(
                  context: context,
                  builder: (_) => const EmploymentResultDialog(),
                );
              },
              child: const Text('Abrir formulario'),
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.text('Abrir formulario'));
    await tester.pumpAndSettle();
    await tester.tap(find.byType(DropdownButtonFormField<String>));
    await tester.pumpAndSettle();
    await tester.tap(find.text('No contratado').last);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Revisar'));
    await tester.pumpAndSettle();
    expect(find.text('Confirmar resultado laboral'), findsOneWidget);
    expect(saved, isNull);
    await tester.tap(find.text('Confirmar'));
    await tester.pumpAndSettle();
    expect(saved, {'status': 'NOT_HIRED'});
  });
}
