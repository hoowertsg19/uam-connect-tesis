import 'package:bolsa_trabajo_uam/features/auth/data/participant_login.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/widgets/auth_workspace.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/widgets/web_login_form.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'helpers/local_google_fonts.dart';

void main() {
  useLocalGoogleFonts(bundledPoppins: true);

  test(
    'envía un identificador por solicitud y preserva los ceros y contraseña',
    () {
      expect(participantCifError('00112233'), isNull);
      expect(participantCifError('112233'), isNotNull);
      expect(participantCifError('A0112233'), isNotNull);
      for (final useCif in [true, false]) {
        final key = useCif ? 'cif' : 'email';
        final value = useCif ? '00112233' : 'student@example.invalid';
        expect(
          participantLoginPayload(
            identifier: ' $value ',
            password: ' Synthetic password ',
            useCif: useCif,
          ),
          {key: value, 'password': ' Synthetic password '},
        );
      }
    },
  );

  testWidgets(
    'el formulario Flutter Web valida CIF y permite volver al correo',
    (tester) async {
      tester.view.devicePixelRatio = 1;
      tester.view.physicalSize = const Size(390, 844);
      addTearDown(tester.view.reset);
      final identifier = TextEditingController();
      final password = TextEditingController();
      addTearDown(identifier.dispose);
      addTearDown(password.dispose);
      var useCif = true;
      Map<String, String>? sent;
      await tester.pumpWidget(
        MaterialApp(
          home: StatefulBuilder(
            builder: (_, setState) => WebLoginForm(
              track: AuthTrack.participant,
              email: identifier,
              password: password,
              busy: false,
              error: null,
              useCif: useCif,
              onSwitchIdentifier: () => setState(() {
                identifier.clear();
                useCif = !useCif;
              }),
              onSubmit: () => sent = participantLoginPayload(
                identifier: identifier.text,
                password: password.text,
                useCif: useCif,
              ),
              onBack: () {},
              onRecovery: () {},
              onRegister: () {},
            ),
          ),
        ),
      );
      final fields = find.byType(EditableText);
      final submit = find.widgetWithText(FilledButton, 'Iniciar sesión');
      await tester.enterText(fields.first, '112233');
      await tester.enterText(fields.last, 'SyntheticPassword');
      await tester.ensureVisible(submit);
      await tester.tap(submit);
      await tester.pumpAndSettle();
      expect(find.text('Ingresa tu CIF de ocho dígitos.'), findsOneWidget);
      expect(
        tester.widget<EditableText>(fields.first).focusNode.hasFocus,
        isTrue,
      );
      expect(sent, isNull);

      await tester.enterText(fields.first, '00112233');
      await tester.ensureVisible(submit);
      await tester.tap(submit);
      expect(sent, {'cif': '00112233', 'password': 'SyntheticPassword'});

      final switchButton = find.text('Usar correo electrónico');
      await tester.ensureVisible(switchButton);
      await tester.tap(switchButton);
      await tester.pumpAndSettle();
      expect(find.text('Correo electrónico'), findsOneWidget);
      expect(identifier.text, isEmpty);
      await tester.enterText(fields.first, 'student@example.invalid');
      await tester.ensureVisible(submit);
      await tester.tap(submit);
      expect(sent, {
        'email': 'student@example.invalid',
        'password': 'SyntheticPassword',
      });
      expect(tester.takeException(), isNull);
    },
  );
}
