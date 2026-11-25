import 'package:bolsa_trabajo_uam/features/auth/presentation/pages/company_login_screen.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/pages/login_screen_student.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_test/flutter_test.dart';

import 'helpers/local_google_fonts.dart';

void main() {
  useLocalGoogleFonts(bundledPoppins: true);
  for (final (portal, page) in [
    ('participantes', const LoginScreenStudent()),
    ('empresas', const CompanyLoginScreen()),
  ]) {
    testWidgets(
      'Acceso nativo de $portal identifica el control de contraseña',
      (tester) async {
        tester.view.devicePixelRatio = 1;
        tester.view.physicalSize = const Size(390, 844);
        addTearDown(tester.view.reset);

        await tester.pumpWidget(
          ProviderScope(
            child: ScreenUtilInit(
              designSize: const Size(390, 844),
              builder: (_, child) => MaterialApp(home: child),
              child: page,
            ),
          ),
        );
        final password = find.byType(EditableText).last;
        final show = find.byTooltip('Mostrar contraseña');
        expect(show, findsOneWidget);
        expect(tester.widget<EditableText>(password).obscureText, isTrue);
        final button = tester.widget<IconButton>(
          find.byWidgetPredicate(
            (widget) =>
                widget is IconButton && widget.tooltip == 'Mostrar contraseña',
          ),
        );
        button.onPressed!();
        await tester.pump();
        expect(find.byTooltip('Ocultar contraseña'), findsOneWidget);
        expect(tester.widget<EditableText>(password).obscureText, isFalse);
        await tester.pumpWidget(const SizedBox());
      },
    );
  }
}
