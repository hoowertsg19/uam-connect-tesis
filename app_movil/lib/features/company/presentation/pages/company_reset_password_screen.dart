library;

import 'package:bolsa_trabajo_uam/core/navigation_back.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/widgets/v2_security_views.dart';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:go_router/go_router.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:bolsa_trabajo_uam/features/company/providers/company_security_provider.dart';

// ─── Paleta (idéntica a change_password_screen) ──────────────────────────────
class _C {
  static const accent = Color(0xFF0099A8);
  static const background = Color(0xFFEEF2F4);
  static const textDark = Color(0xFF111827);
  static const textMuted = Color(0xFF4B5563);
  static const white = Color(0xFFFFFFFF);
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

// ─── Screen ──────────────────────────────────────────────────────────────────
class CompanyResetPasswordScreen extends ConsumerStatefulWidget {
  const CompanyResetPasswordScreen({
    super.key,
    required this.email,
    required this.otp,
    this.fromSettings = false,
    this.participant = false,
  });

  final String email;
  final String otp;
  final bool fromSettings;
  final bool participant;

  @override
  ConsumerState<CompanyResetPasswordScreen> createState() =>
      _CompanyResetPasswordScreenState();
}

class _CompanyResetPasswordScreenState
    extends ConsumerState<CompanyResetPasswordScreen> {
  final _formKey = GlobalKey<FormState>();
  final _newPasswordCtrl = TextEditingController();
  final _confirmPasswordCtrl = TextEditingController();

  bool _obscureNew = true;
  bool _obscureConfirm = true;
  bool _autoValidate = false;
  bool _isSubmitting = false;
  String? _webError;

  // ── Validaciones ────────────────────────────────────────────────────────
  bool get _hasMinLength => _newPasswordCtrl.text.trim().length >= 8;
  bool get _hasUppercase => RegExp(r'[A-Z]').hasMatch(_newPasswordCtrl.text);
  bool get _hasNumber => RegExp(r'\d').hasMatch(_newPasswordCtrl.text);
  bool get _hasSymbol => RegExp(
    r'[!@#\$%\^\&\*\(\),\.\?\":\{\}\|<>\[\]_\-\+=~`\\/;]',
  ).hasMatch(_newPasswordCtrl.text);

  int get _strengthScore {
    int s = 0;
    if (_hasMinLength) s++;
    if (_hasUppercase) s++;
    if (_hasNumber) s++;
    if (_hasSymbol) s++;
    return s;
  }

  String get _strengthText {
    if (_strengthScore >= 4) return 'Seguridad alta';
    if (_strengthScore >= 2) return 'Seguridad media';
    return 'Seguridad baja';
  }

  Color get _strengthColor {
    if (_strengthScore >= 4) return const Color(0xFF0A7F88);
    if (_strengthScore >= 2) return const Color(0xFF0F8A99);
    return const Color(0xFF9CA3AF);
  }

  @override
  void dispose() {
    _newPasswordCtrl.dispose();
    _confirmPasswordCtrl.dispose();
    super.dispose();
  }

  InputDecoration _fieldDecoration({
    required String hintText,
    required bool obscure,
    required VoidCallback onToggle,
  }) {
    return InputDecoration(
      hintText: hintText,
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
        onPressed: onToggle,
        icon: Icon(
          obscure ? Icons.visibility_off_outlined : Icons.visibility_outlined,
          color: const Color(0xFF6B7280),
          size: 20.sp,
        ),
      ),
    );
  }

  Widget _requirementRow(bool ok, String label) {
    return Row(
      children: [
        Icon(
          ok ? Icons.check_circle : Icons.radio_button_unchecked,
          size: 16.sp,
          color: ok ? _C.accent : const Color(0xFF6B7280),
        ),
        SizedBox(width: 8.w),
        Text(
          label,
          style: _poppins(
            size: 14.sp,
            weight: FontWeight.w500,
            color: ok ? _C.accent : const Color(0xFF6B7280),
          ),
        ),
      ],
    );
  }

  Future<void> _submit() async {
    if (_isSubmitting) return;
    FocusScope.of(context).unfocus();

    final isValid = _formKey.currentState?.validate() ?? false;
    if (!isValid) {
      setState(() => _autoValidate = true);
      return;
    }

    if (!(_hasMinLength && _hasUppercase && _hasNumber && _hasSymbol)) {
      if (kIsWeb) {
        setState(
          () => _webError =
              'La contraseña no cumple los requisitos de seguridad.',
        );
        return;
      }
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          backgroundColor: const Color(0xFF6B7280),
          content: Text(
            'La contraseña no cumple los requisitos de seguridad.',
            style: _poppins(size: 13.sp, color: _C.white),
          ),
        ),
      );
      return;
    }

    setState(() {
      _isSubmitting = true;
      _webError = null;
    });
    try {
      await ref
          .read(companySecurityServiceProvider)
          .resetPasswordWithOtp(
            email: widget.email,
            otp: widget.otp,
            newPassword: _newPasswordCtrl.text,
          );

      if (!mounted) return;
      context.go(
        '/company-security-success',
        extra: {'fromRecovery': true, 'participant': widget.participant},
      );
    } catch (error) {
      if (!mounted) return;
      final message = error.toString().replaceFirst('Exception: ', '').trim();
      final resolved = message.isNotEmpty
          ? message
          : 'No se pudo actualizar la contraseña. Inténtalo nuevamente.';
      if (kIsWeb) {
        setState(() => _webError = resolved);
      } else {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            backgroundColor: const Color(0xFF8A1F1F),
            content: Text(resolved, style: _poppins(size: 13.sp, color: _C.white)),
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _isSubmitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (kIsWeb) {
      return V2ResetPasswordView(
        participant: widget.participant,
        formKey: _formKey,
        newPasswordController: _newPasswordCtrl,
        confirmPasswordController: _confirmPasswordCtrl,
        obscureNew: _obscureNew,
        obscureConfirm: _obscureConfirm,
        autoValidate: _autoValidate,
        isSubmitting: _isSubmitting,
        hasMinLength: _hasMinLength,
        hasUppercase: _hasUppercase,
        hasNumber: _hasNumber,
        hasSymbol: _hasSymbol,
        strengthScore: _strengthScore,
        strengthText: _strengthText,
        strengthColor: _strengthColor,
        inlineError: _webError,
        onNewPasswordChanged: () => setState(() => _webError = null),
        onToggleNew: () => setState(() => _obscureNew = !_obscureNew),
        onToggleConfirm: () =>
            setState(() => _obscureConfirm = !_obscureConfirm),
        onSubmit: _submit,
        onBack: () =>
            context.popOrGo(widget.participant ? '/login' : '/company-login'),
        onLogoTap: () => context.go('/welcome'),
      );
    }

    return Scaffold(
      backgroundColor: _C.background,
      appBar: AppBar(
        backgroundColor: _C.background,
        elevation: 0,
        scrolledUnderElevation: 0,
        leading: IconButton(
          onPressed: () =>
              context.popOrGo(widget.participant ? '/login' : '/company-login'),
          icon: Icon(Icons.arrow_back_rounded, color: _C.accent, size: 23.sp),
        ),
        title: Text(
          'Recuperar Acceso',
          style: _poppins(
            size: 18.sp,
            weight: FontWeight.w700,
            color: _C.accent,
          ),
        ),
      ),
      body: SingleChildScrollView(
        padding: EdgeInsets.fromLTRB(16.w, 14.h, 16.w, 24.h),
        child: Form(
          key: _formKey,
          autovalidateMode: _autoValidate
              ? AutovalidateMode.onUserInteraction
              : AutovalidateMode.disabled,
          child: Container(
            padding: EdgeInsets.symmetric(horizontal: 16.w, vertical: 18.h),
            decoration: BoxDecoration(
              color: _C.white,
              borderRadius: BorderRadius.circular(20.r),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  'PRIVACY FIRST',
                  style: _poppins(
                    size: 11.sp,
                    weight: FontWeight.w700,
                    color: _C.accent,
                    height: 1,
                  ),
                ),
                SizedBox(height: 8.h),
                Text(
                  'Nueva\nContraseña',
                  style: _poppins(size: 24.sp, weight: FontWeight.w700),
                ),
                SizedBox(height: 8.h),
                Text(
                  'Crea una contraseña fuerte para proteger tu cuenta de empresa.',
                  style: _poppins(size: 13.5.sp, color: _C.textMuted),
                ),
                SizedBox(height: 16.h),

                // ── Nueva contraseña ───────────────────────────────────────
                Text(
                  'Nueva Contraseña',
                  style: _poppins(size: 14.sp, weight: FontWeight.w700),
                ),
                SizedBox(height: 8.h),
                TextFormField(
                  controller: _newPasswordCtrl,
                  autofillHints: kIsWeb
                      ? const [AutofillHints.newPassword]
                      : null,
                  textInputAction: kIsWeb ? TextInputAction.next : null,
                  obscureText: _obscureNew,
                  style: _poppins(size: 15.sp),
                  onChanged: (_) => setState(() {}),
                  decoration: _fieldDecoration(
                    hintText: 'Mínimo 8 caracteres',
                    obscure: _obscureNew,
                    onToggle: () => setState(() => _obscureNew = !_obscureNew),
                  ),
                  validator: (value) {
                    final text = value?.trim() ?? '';
                    if (text.isEmpty) {
                      return 'La nueva contraseña es obligatoria.';
                    }
                    if (text.length < 8) {
                      return 'Debe tener al menos 8 caracteres.';
                    }
                    return null;
                  },
                ),

                // ── Barra de fortaleza ─────────────────────────────────────
                SizedBox(height: 12.h),
                Row(
                  children: [
                    Expanded(
                      child: Container(
                        height: 6.h,
                        decoration: BoxDecoration(
                          color: _strengthScore >= 1
                              ? _strengthColor
                              : const Color(0xFFD1D5DB),
                          borderRadius: BorderRadius.circular(999.r),
                        ),
                      ),
                    ),
                    SizedBox(width: 6.w),
                    Expanded(
                      child: Container(
                        height: 6.h,
                        decoration: BoxDecoration(
                          color: _strengthScore >= 2
                              ? _strengthColor
                              : const Color(0xFFD1D5DB),
                          borderRadius: BorderRadius.circular(999.r),
                        ),
                      ),
                    ),
                    SizedBox(width: 6.w),
                    Expanded(
                      child: Container(
                        height: 6.h,
                        decoration: BoxDecoration(
                          color: _strengthScore >= 4
                              ? _strengthColor
                              : const Color(0xFFD1D5DB),
                          borderRadius: BorderRadius.circular(999.r),
                        ),
                      ),
                    ),
                  ],
                ),
                SizedBox(height: 8.h),
                Text(
                  _strengthText,
                  style: _poppins(
                    size: 13.sp,
                    weight: FontWeight.w600,
                    color: _strengthColor,
                  ),
                ),

                // ── Confirmar contraseña ───────────────────────────────────
                SizedBox(height: 14.h),
                Text(
                  'Confirmar Contraseña',
                  style: _poppins(size: 14.sp, weight: FontWeight.w700),
                ),
                SizedBox(height: 8.h),
                TextFormField(
                  controller: _confirmPasswordCtrl,
                  autofillHints: kIsWeb
                      ? const [AutofillHints.newPassword]
                      : null,
                  textInputAction: kIsWeb ? TextInputAction.done : null,
                  onFieldSubmitted: kIsWeb ? (_) => _submit() : null,
                  obscureText: _obscureConfirm,
                  style: _poppins(size: 15.sp),
                  decoration: _fieldDecoration(
                    hintText: 'Repite la contraseña',
                    obscure: _obscureConfirm,
                    onToggle: () =>
                        setState(() => _obscureConfirm = !_obscureConfirm),
                  ),
                  validator: (value) {
                    final text = value?.trim() ?? '';
                    if (text.isEmpty) return 'Debes confirmar la contraseña.';
                    if (text != _newPasswordCtrl.text.trim()) {
                      return 'Las contraseñas no coinciden.';
                    }
                    return null;
                  },
                ),

                // ── Requerimientos ─────────────────────────────────────────
                SizedBox(height: 14.h),
                Container(
                  padding: EdgeInsets.symmetric(
                    horizontal: 12.w,
                    vertical: 12.h,
                  ),
                  decoration: BoxDecoration(
                    color: const Color(0xFFF0F7F8),
                    borderRadius: BorderRadius.circular(14.r),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'REQUERIMIENTOS',
                        style: _poppins(
                          size: 13.sp,
                          weight: FontWeight.w700,
                          color: const Color(0xFF0B7280),
                        ),
                      ),
                      SizedBox(height: 10.h),
                      _requirementRow(_hasMinLength, 'Mínimo 8 caracteres'),
                      SizedBox(height: 8.h),
                      _requirementRow(_hasNumber, 'Al menos un número'),
                      SizedBox(height: 8.h),
                      _requirementRow(_hasUppercase, 'Una letra mayúscula'),
                      SizedBox(height: 8.h),
                      _requirementRow(_hasSymbol, 'Un símbolo especial'),
                    ],
                  ),
                ),

                // ── Botón ──────────────────────────────────────────────────
                SizedBox(height: 20.h),
                SizedBox(
                  width: double.infinity,
                  child: ElevatedButton.icon(
                    onPressed: _isSubmitting ? null : _submit,
                    style: ElevatedButton.styleFrom(
                      elevation: 0,
                      backgroundColor: _C.accent,
                      foregroundColor: _C.white,
                      minimumSize: Size(double.infinity, 46.h),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(14.r),
                      ),
                    ),
                    icon: _isSubmitting
                        ? SizedBox(
                            width: 16.sp,
                            height: 16.sp,
                            child: CircularProgressIndicator(
                              strokeWidth: 2,
                              valueColor: AlwaysStoppedAnimation<Color>(
                                _C.white,
                              ),
                            ),
                          )
                        : Icon(Icons.lock_reset_rounded, size: 18.sp),
                    label: Text(
                      _isSubmitting
                          ? 'Actualizando...'
                          : 'Establecer Contraseña',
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
    );
  }
}
