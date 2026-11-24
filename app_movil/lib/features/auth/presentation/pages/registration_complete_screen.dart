import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:go_router/go_router.dart';
import 'package:google_fonts/google_fonts.dart';

import '../widgets/v2_student_auth_views.dart';

final registrationCompleteProvider =
    NotifierProvider<RegistrationCompleteNotifier, bool?>(
      RegistrationCompleteNotifier.new,
    );

class RegistrationCompleteNotifier extends Notifier<bool?> {
  @override
  bool? build() => null;
  void setResult({required bool pending}) => state = pending;
  void clear() => state = null;
}

class RegistrationCompleteScreen extends ConsumerWidget {
  const RegistrationCompleteScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final pending = ref.watch(registrationCompleteProvider) ?? false;
    if (kIsWeb) {
      return V2RegistrationCompleteView(
        pendingApproval: pending,
        onLogoTap: () => context.go('/welcome'),
        onLogin: () {
          ref.read(registrationCompleteProvider.notifier).clear();
          context.go('/login');
        },
      );
    }
    return Scaffold(
      backgroundColor: Colors.white,
      body: SafeArea(
        child: LayoutBuilder(
          builder: (context, constraints) => SingleChildScrollView(
            padding: EdgeInsets.fromLTRB(24.w, 36.h, 24.w, 32.h),
            child: ConstrainedBox(
              constraints: BoxConstraints(
                minHeight: (constraints.maxHeight - 68.h).clamp(
                  0,
                  double.infinity,
                ),
              ),
              child: Column(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    'Cuenta creada',
                    textAlign: TextAlign.center,
                    style: GoogleFonts.poppins(
                      fontSize: 32.sp,
                      fontWeight: FontWeight.bold,
                      color: const Color(0xFF0099A8),
                    ),
                  ),
                  Padding(
                    padding: EdgeInsets.symmetric(vertical: 28.h),
                    child: Image.asset(
                      'assets/logos/logo_33_aniversario.png',
                      height: 0.25.sh,
                      fit: BoxFit.contain,
                    ),
                  ),
                  Column(
                    children: [
                      Text(
                        pending
                            ? 'Tu registro está completo. La aprobación de tu cuenta de egresado está pendiente.'
                            : 'Tus datos fueron confirmados. Ya puedes iniciar sesión.',
                        textAlign: TextAlign.center,
                        style: GoogleFonts.poppins(fontSize: 13.sp),
                      ),
                      SizedBox(height: 20.h),
                      SizedBox(
                        width: double.infinity,
                        child: ElevatedButton(
                          onPressed: () {
                            ref
                                .read(registrationCompleteProvider.notifier)
                                .clear();
                            context.go('/login');
                          },
                          style: ElevatedButton.styleFrom(
                            backgroundColor: const Color(0xFF0099A8),
                            foregroundColor: Colors.white,
                            padding: EdgeInsets.symmetric(vertical: 16.h),
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(14.r),
                            ),
                          ),
                          child: Text(
                            'Iniciar sesión',
                            style: GoogleFonts.poppins(
                              fontSize: 16.sp,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
