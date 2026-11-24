library;

import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:go_router/go_router.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/widgets/v2_security_views.dart';

class _C {
  static const background = Color(0xFFFAFDFF);
  static const textDark = Color(0xFF111827);
  static const textMuted = Color(0xFF4B5563);
  static const white = Color(0xFFFFFFFF);
  static const tealPrimary = Color(0xFF00727A);
  static const tealLight = Color(0xFFD5ECEF);
  static const tealSoft = Color(0xFFF0F9FB);
}

TextStyle _poppins({
  double? size,
  FontWeight weight = FontWeight.w400,
  Color color = _C.textDark,
  double height = 1.35,
}) {
  return GoogleFonts.poppins(
    fontSize: size,
    fontWeight: weight,
    color: color,
    height: height,
  );
}

class CompanySecuritySuccessScreen extends StatelessWidget {
  const CompanySecuritySuccessScreen({
    super.key,
    this.fromRecovery = false,
    this.participant = false,
  });

  final bool fromRecovery;
  final bool participant;

  @override
  Widget build(BuildContext context) {
    if (kIsWeb) {
      return V2SecuritySuccessView(
        fromRecovery: fromRecovery,
        participant: participant,
        onContinue: () {
          if (fromRecovery) {
            context.go(participant ? '/login' : '/company-login');
          } else {
            context.go('/company-dashboard');
          }
        },
        onLogoTap: () => context.go('/welcome'),
      );
    }

    return Scaffold(
      backgroundColor: _C.background,
      body: SafeArea(
        child: Padding(
          padding: EdgeInsets.symmetric(horizontal: 16.w, vertical: 16.h),
          child: Container(
            decoration: BoxDecoration(
              color: _C.white,
              borderRadius: BorderRadius.circular(24.r),
              boxShadow: [
                BoxShadow(
                  color: Colors.black.withValues(alpha: 0.02),
                  blurRadius: 10,
                  offset: const Offset(0, 4),
                ),
              ],
              border: Border.all(
                color: Colors.grey.withValues(alpha: 0.1),
                width: 1,
              ),
            ),
            child: Padding(
              padding: EdgeInsets.symmetric(horizontal: 24.w, vertical: 32.h),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const Spacer(),

                  // ── Icon Stack ───────────────────────────────────────────
                  Center(
                    child: SizedBox(
                      width: 140.w,
                      height: 156.h,
                      child: Stack(
                        alignment: Alignment.topCenter,
                        children: [
                          // Base Background Soft Teal Box
                          Container(
                            width: 110.w,
                            height: 110.w,
                            margin: EdgeInsets.only(top: 10.h),
                            decoration: BoxDecoration(
                              color: _C.tealSoft,
                              borderRadius: BorderRadius.circular(28.r),
                            ),
                            child: Center(
                              // Dark Teal Circle with check
                              child: Container(
                                width: 56.w,
                                height: 56.w,
                                decoration: BoxDecoration(
                                  color: _C.tealPrimary,
                                  shape: BoxShape.circle,
                                  boxShadow: [
                                    BoxShadow(
                                      color: _C.tealPrimary.withValues(
                                        alpha: 0.3,
                                      ),
                                      blurRadius: 8,
                                      offset: const Offset(0, 4),
                                    ),
                                  ],
                                ),
                                child: Icon(
                                  Icons.check_rounded,
                                  color: _C.white,
                                  size: 34.sp,
                                ),
                              ),
                            ),
                          ),

                          // Overlapping Pill "Cuenta segura"
                          Positioned(
                            bottom: 0,
                            child: Container(
                              padding: EdgeInsets.symmetric(
                                horizontal: 14.w,
                                vertical: 8.h,
                              ),
                              decoration: BoxDecoration(
                                color: _C.tealLight,
                                borderRadius: BorderRadius.circular(16.r),
                                boxShadow: [
                                  BoxShadow(
                                    color: Colors.black.withValues(alpha: 0.04),
                                    blurRadius: 6,
                                    offset: const Offset(0, 3),
                                  ),
                                ],
                              ),
                              child: Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  Icon(
                                    Icons.security_rounded,
                                    size: 16.sp,
                                    color: _C.tealPrimary,
                                  ),
                                  SizedBox(width: 8.w),
                                  Text(
                                    'Cuenta\nsegura',
                                    style: _poppins(
                                      size: 11.5.sp,
                                      weight: FontWeight.w600,
                                      color: _C.tealPrimary,
                                      height: 1.1,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),

                  SizedBox(height: 32.h),

                  // ── Título ─────────────────────────────────────────────────
                  Text(
                    '¡Contraseña\nActualizada!',
                    style: _poppins(
                      size: 28.sp,
                      weight: FontWeight.w800,
                      height: 1.15,
                    ),
                    textAlign: TextAlign.center,
                  ),

                  SizedBox(height: 14.h),

                  // ── Subtítulo ──────────────────────────────────────────────
                  Padding(
                    padding: EdgeInsets.symmetric(horizontal: 8.w),
                    child: Text(
                      fromRecovery
                          ? 'Tu contraseña ha sido restablecida con éxito. Ya puedes iniciar sesión con tu nueva contraseña.'
                          : 'Tu acceso ha sido restablecido con éxito. Ahora puedes volver a gestionar tus procesos de reclutamiento.',
                      style: _poppins(
                        size: 14.sp,
                        color: _C.textMuted,
                        height: 1.45,
                      ),
                      textAlign: TextAlign.center,
                    ),
                  ),

                  const Spacer(),

                  // ── Botón principal ────────────────────────────────────────
                  SizedBox(
                    height: 56.h,
                    child: ElevatedButton.icon(
                      onPressed: () {
                        if (fromRecovery) {
                          context.go(participant ? '/login' : '/company-login');
                        } else {
                          context.go('/company-dashboard');
                        }
                      },
                      style: ElevatedButton.styleFrom(
                        backgroundColor: const Color(0xFF00727A),
                        foregroundColor: _C.white,
                        elevation: 0,
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(14.r),
                        ),
                      ),
                      icon: Icon(
                        fromRecovery ? Icons.login_rounded : Icons.home_rounded,
                        size: 22.sp,
                      ),
                      label: Text(
                        fromRecovery
                            ? 'Volver al Inicio de Sesión'
                            : 'Volver al Inicio',
                        style: _poppins(
                          size: 15.sp,
                          weight: FontWeight.w700,
                          color: _C.white,
                        ),
                      ),
                    ),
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
