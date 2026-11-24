import 'package:bolsa_trabajo_uam/core/widgets/app_adaptive_controls.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/pages/register_email_verification_screen.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/widgets/auth_workspace.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/widgets/web_login_form.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';

void main() {
  GoogleFonts.config.allowRuntimeFetching = false;

  Future<void> pumpAtSize(
    WidgetTester tester,
    Size size,
    Widget child,
  ) async {
    tester.view.devicePixelRatio = 1.0;
    tester.view.physicalSize = size;
    addTearDown(() async {
      await tester.pumpWidget(const SizedBox.shrink());
      tester.view.resetPhysicalSize();
      tester.view.resetDevicePixelRatio();
    });
    await tester.pumpWidget(ProviderScope(child: MaterialApp(home: child)));
    await tester.pumpAndSettle();
  }

  for (final track in [AuthTrack.participant, AuthTrack.company]) {
    for (final width in [
      320.0,
      390.0,
      600.0,
      720.0,
      840.0,
      862.0,
      1024.0,
      1280.0,
      1440.0,
    ]) {
      testWidgets('WebLoginForm (${track.name}) has no overflow at $width', (
        tester,
      ) async {
        final email = TextEditingController();
        final password = TextEditingController();
        addTearDown(() {
          email.dispose();
          password.dispose();
        });
        await pumpAtSize(
          tester,
          Size(width, 900),
          WebLoginForm(
            track: track,
            email: email,
            password: password,
            busy: false,
            error: null,
            onSubmit: () {},
            onBack: () {},
            onRecovery: () {},
            onRegister: () {},
          ),
        );
        expect(find.text('Te damos la bienvenida'), findsOneWidget);
      });
    }
  }

  testWidgets('V2PublicTopbar handles narrow compact labels without overflow', (
    tester,
  ) async {
    await pumpAtSize(
      tester,
      const Size(320, 400),
      Scaffold(
        body: V2PublicTopbar(
          activeTrack: V2PublicTrack.participant,
          compactActionLabel: 'Cambiar tipo de cuenta',
          onCompactActionTap: () {},
          onLogoTap: () {},
        ),
      ),
    );
    expect(find.text('Cambiar tipo de cuenta'), findsOneWidget);
  });

  testWidgets('OTP overlay TextField stays unfilled and transparent over cells', (
    tester,
  ) async {
    await pumpAtSize(
      tester,
      const Size(430, 900),
      Theme(
        data: ThemeData(
          inputDecorationTheme: const InputDecorationTheme(
            filled: true,
            fillColor: Colors.white,
            constraints: BoxConstraints(minHeight: 48),
          ),
        ),
        child: const RegisterEmailVerificationScreen(requestId: 'req-test'),
      ),
    );
    final field = tester.widget<TextField>(find.byType(TextField).first);
    expect(field.decoration?.filled, isFalse);
    expect(field.decoration?.fillColor, Colors.transparent);
    expect(field.decoration?.hoverColor, Colors.transparent);
    expect(field.decoration?.focusColor, Colors.transparent);
  });
}
