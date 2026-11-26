import 'package:bolsa_trabajo_uam/core/widgets/company_contact_fields.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets('valida contacto empresarial y conserva la extensión al 200 %', (
    tester,
  ) async {
    await tester.binding.setSurfaceSize(const Size(320, 640));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    final form = GlobalKey<FormState>();
    final phone = TextEditingController();
    final extension = TextEditingController();
    addTearDown(phone.dispose);
    addTearDown(extension.dispose);
    String? selected;

    await tester.pumpWidget(
      MaterialApp(
        home: Builder(
          builder: (context) => MediaQuery(
            data: MediaQuery.of(
              context,
            ).copyWith(textScaler: const TextScaler.linear(2)),
            child: Scaffold(
              body: SingleChildScrollView(
                child: Form(
                  key: form,
                  child: Column(
                    children: [
                      RecruiterAcademicLevelField(
                        value: '',
                        onChanged: (level) => selected = level,
                        requiredForRegistration: true,
                      ),
                      CompanyCorporatePhoneFields(
                        phone: phone,
                        extension: extension,
                        requiredForRegistration: true,
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
    final semantics = tester.ensureSemantics();
    try {
      await tester.pump();
      expect(
        find.bySemanticsLabel(RegExp('Teléfono corporativo')),
        findsWidgets,
      );
      expect(
        find.bySemanticsLabel(RegExp('Extensión telefónica')),
        findsWidgets,
      );
    } finally {
      semantics.dispose();
    }
    expect(form.currentState!.validate(), false);
    await tester.pump();
    expect(find.text('Selecciona un nivel académico.'), findsOneWidget);
    expect(
      find.text('Ingresa un teléfono corporativo válido.'),
      findsOneWidget,
    );
    await tester.tap(find.byType(DropdownButtonFormField<String>));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Maestría').last);
    await tester.pumpAndSettle();
    expect(selected, 'MASTERS');
    phone.text = '+505 22550000';
    extension.text = '0042';
    expect(form.currentState!.validate(), true);
    await tester.pump();
    expect(extension.text, '0042');
    expect(tester.takeException(), isNull);
    extension.text = '';
    expect(form.currentState!.validate(), true);
    extension.text = '00-42';
    expect(form.currentState!.validate(), false);
  });
}
