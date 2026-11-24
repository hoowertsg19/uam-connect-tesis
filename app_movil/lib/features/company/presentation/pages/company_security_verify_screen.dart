library;

import 'package:bolsa_trabajo_uam/core/widgets/institutional_surface.dart';
import 'package:bolsa_trabajo_uam/core/navigation_back.dart';
import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart' show kIsWeb;
import '../../../../core/providers/session_provider.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:go_router/go_router.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:bolsa_trabajo_uam/features/company/providers/company_security_provider.dart';

class _C {
  static const accent = Color(0xFF0099A8);
  static const background = Color(0xFFEEF2F4);
  static const textDark = Color(0xFF111827);
  static const textMuted = Color(0xFF4B5563);
  static const white = Color(0xFFFFFFFF);
  static const cardSoft = Color(0xFFE5F4F7);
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

class CompanySecurityVerifyScreen extends ConsumerStatefulWidget {
  const CompanySecurityVerifyScreen({super.key});

  @override
  ConsumerState<CompanySecurityVerifyScreen> createState() =>
      _CompanySecurityVerifyScreenState();
}

class _CompanySecurityVerifyScreenState
    extends ConsumerState<CompanySecurityVerifyScreen> {
  final _formKey = GlobalKey<FormState>();
  final _currentPasswordCtrl = TextEditingController();

  bool _obscureCurrentPassword = true;
  bool _autoValidate = false;
  bool _isVerifying = false;

  @override
  void dispose() {
    _currentPasswordCtrl.dispose();
    super.dispose();
  }

  Future<void> _continueToChangePassword() async {
    if (_isVerifying) return;

    FocusScope.of(context).unfocus();

    final isValid = _formKey.currentState?.validate() ?? false;
    if (!isValid) {
      setState(() => _autoValidate = true);
      return;
    }

    final owner = ref.read(sessionProvider).asData?.value ?? '';
    final password = _currentPasswordCtrl.text.trim();
    setState(() => _isVerifying = true);
    try {
      await ref
          .read(companySecurityServiceProvider)
          .verifyCurrentPassword(currentPassword: password);

      if (!mounted || ref.read(sessionProvider).asData?.value != owner) return;
      if (kIsWeb) _currentPasswordCtrl.clear();
      context.push(
        '/company-security-change',
        extra: {
          'currentPassword': password,
          if (kIsWeb) 'account': sessionAccountIdFromToken(owner),
        },
      );
    } catch (error) {
      if (!mounted || ref.read(sessionProvider).asData?.value != owner) return;
      final raw = error.toString();
      final message = raw.replaceFirst('Exception: ', '').trim();
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          backgroundColor: const Color(0xFF8A1F1F),
          content: Text(
            message.isNotEmpty
                ? message
                : 'La contraseña actual no es correcta.',
            style: _poppins(size: 13.sp, color: _C.white),
          ),
        ),
      );
    } finally {
      if (mounted) {
        setState(() => _isVerifying = false);
      }
    }
  }

  InputDecoration _fieldDecoration() {
    return InputDecoration(
      hintText: 'Ingresa tu contraseña actual',
      hintStyle: _poppins(size: 13.sp, color: const Color(0xFF9CA3AF)),
      filled: true,
      fillColor: const Color(0xFFF3F4F6),
      contentPadding: EdgeInsets.symmetric(horizontal: 14.w, vertical: 14.h),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12.r),
        borderSide: BorderSide.none,
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12.r),
        borderSide: BorderSide.none,
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12.r),
        borderSide: BorderSide(color: _C.accent.withValues(alpha: 0.35)),
      ),
      suffixIcon: IconButton(
        onPressed: () {
          setState(() => _obscureCurrentPassword = !_obscureCurrentPassword);
        },
        icon: Icon(
          _obscureCurrentPassword
              ? Icons.visibility_off_outlined
              : Icons.visibility_outlined,
          color: const Color(0xFF6B7280),
          size: 20.sp,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: _C.background,
      appBar: AppBar(
        flexibleSpace: SectionBackdrop(
          figure: SectionFigure.settings,
          child: const SizedBox.expand(),
        ),
        backgroundColor: _C.background,
        elevation: 0,
        scrolledUnderElevation: 0,
        leading: IconButton(
          onPressed: () => context.popOrGo('/company-settings'),
          icon: Icon(Icons.arrow_back_rounded, color: _C.accent, size: 23.sp),
        ),
        title: Text(
          'Ajustes de Seguridad',
          style: _poppins(
            size: 18.sp,
            weight: FontWeight.w700,
            color: _C.accent,
          ),
        ),
      ),
      body: SectionBackdrop(
        figure: SectionFigure.subtle,
        child: SingleChildScrollView(
          padding: EdgeInsets.fromLTRB(16.w, 14.h, 16.w, 24.h),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Container(
                padding: EdgeInsets.symmetric(horizontal: 20.w, vertical: 26.h),
                decoration: BoxDecoration(
                  color: _C.white,
                  borderRadius: BorderRadius.circular(22.r),
                ),
                child: Column(
                  children: [
                    Container(
                      width: 76.w,
                      height: 76.w,
                      decoration: BoxDecoration(
                        color: const Color(0xFFD2EFF2),
                        borderRadius: BorderRadius.circular(22.r),
                      ),
                      child: Icon(
                        Icons.shield_outlined,
                        color: const Color(0xFF0A727C),
                        size: 34.sp,
                      ),
                    ),
                    SizedBox(height: 14.h),
                    Text(
                      'Verificar\nidentidad',
                      style: _poppins(size: 19.sp, weight: FontWeight.w700),
                      textAlign: TextAlign.center,
                    ),
                    SizedBox(height: 8.h),
                    Text(
                      'Para proteger tu cuenta, por favor confirma tu identidad ingresando tu contraseña actual antes de continuar con el cambio.',
                      style: _poppins(
                        size: 13.5.sp,
                        color: _C.textMuted,
                        height: 1.45,
                      ),
                      textAlign: TextAlign.center,
                    ),
                  ],
                ),
              ),
              SizedBox(height: 14.h),
              Container(
                padding: EdgeInsets.symmetric(horizontal: 14.w, vertical: 16.h),
                decoration: BoxDecoration(
                  color: _C.white,
                  borderRadius: BorderRadius.circular(20.r),
                ),
                child: Form(
                  key: _formKey,
                  autovalidateMode: _autoValidate
                      ? AutovalidateMode.onUserInteraction
                      : AutovalidateMode.disabled,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Text(
                        'Contraseña actual',
                        style: _poppins(
                          size: 14.sp,
                          weight: FontWeight.w700,
                          height: 1.3,
                        ),
                      ),
                      SizedBox(height: 8.h),
                      TextFormField(
                        controller: _currentPasswordCtrl,
                        obscureText: _obscureCurrentPassword,
                        style: _poppins(size: 15.sp),
                        decoration: _fieldDecoration(),
                        validator: (value) {
                          final text = value?.trim() ?? '';
                          if (text.isEmpty) {
                            return 'La contraseña actual es obligatoria.';
                          }
                          if (text.length < 6) {
                            return 'Ingresa una contraseña válida.';
                          }
                          return null;
                        },
                      ),
                      SizedBox(height: 12.h),
                      Container(
                        padding: EdgeInsets.symmetric(
                          horizontal: 12.w,
                          vertical: 12.h,
                        ),
                        decoration: BoxDecoration(
                          color: _C.cardSoft,
                          borderRadius: BorderRadius.circular(14.r),
                        ),
                        child: Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Container(
                              width: 36.w,
                              height: 36.w,
                              decoration: BoxDecoration(
                                shape: BoxShape.circle,
                                color: const Color(0xFFBEE4EA),
                              ),
                              child: Icon(
                                Icons.tips_and_updates,
                                size: 18.sp,
                                color: const Color(0xFF456770),
                              ),
                            ),
                            SizedBox(width: 10.w),
                            Expanded(
                              child: Text(
                                'Consejo Jaguar: Mantener tu contraseña actualizada garantiza que tus logros profesionales y datos personales permanezcan seguros.',
                                style: _poppins(
                                  size: 12.3.sp,
                                  color: const Color(0xFF385A61),
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                      SizedBox(height: 16.h),
                      SizedBox(
                        height: 58.h,
                        child: ElevatedButton(
                          onPressed: _isVerifying
                              ? null
                              : () => _continueToChangePassword(),
                          style: ElevatedButton.styleFrom(
                            backgroundColor: const Color(0xFF067C88),
                            disabledBackgroundColor: const Color(0xFF95A5A8),
                            foregroundColor: _C.white,
                            elevation: 0,
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(14.r),
                            ),
                          ),
                          child: _isVerifying
                              ? SizedBox(
                                  width: 18.w,
                                  height: 18.w,
                                  child: CircularProgressIndicator(
                                    strokeWidth: 2.3,
                                    valueColor:
                                        const AlwaysStoppedAnimation<Color>(
                                          _C.white,
                                        ),
                                  ),
                                )
                              : Text(
                                  'Continuar al cambio de contraseña',
                                  textAlign: TextAlign.center,
                                  maxLines: 2,
                                  style: _poppins(
                                    size: 14.sp,
                                    weight: FontWeight.w700,
                                    color: _C.white,
                                    height: 1.2,
                                  ),
                                ),
                        ),
                      ),
                      if (_isVerifying) ...[
                        SizedBox(height: 8.h),
                        Text(
                          'Verificando contraseña actual...',
                          textAlign: TextAlign.center,
                          style: _poppins(
                            size: 12.sp,
                            weight: FontWeight.w500,
                            color: const Color(0xFF6B7280),
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
              ),
              SizedBox(height: 12.h),
              TextButton(
                onPressed: () {
                  context.push(
                    '/company-forgot-password',
                    extra: {'fromSettings': true},
                  );
                },
                child: Text(
                  '¿Olvidaste tu contraseña?',
                  textAlign: TextAlign.center,
                  style: _poppins(
                    size: 15.sp,
                    weight: FontWeight.w600,
                    color: const Color(0xFF0A727C),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
