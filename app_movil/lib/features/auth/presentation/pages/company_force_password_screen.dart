import 'package:dio/dio.dart';
import 'package:bolsa_trabajo_uam/core/config/api_config.dart';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:go_router/go_router.dart';
import 'package:google_fonts/google_fonts.dart';

import '../widgets/v2_security_views.dart';

class CompanyForcePasswordScreen extends ConsumerStatefulWidget {
  const CompanyForcePasswordScreen({required this.accessToken, super.key});

  final String accessToken;

  @override
  ConsumerState<CompanyForcePasswordScreen> createState() =>
      _CompanyForcePasswordScreenState();
}

class _CompanyForcePasswordScreenState
    extends ConsumerState<CompanyForcePasswordScreen> {
  final GlobalKey<FormState> _formKey = GlobalKey<FormState>();
  final TextEditingController _newPasswordController = TextEditingController();
  final TextEditingController _confirmPasswordController =
      TextEditingController();

  final RegExp _passwordRegex = RegExp(
    r'^(?=.*[0-9])(?=.*[A-Z])(?=.*[!@#\$%\^&\*\(\),\.\?":\{\}\|<>\[\]_\-\+=~`\\/;]).{8,}$',
  );

  bool _obscureNewPassword = true;
  bool _obscureConfirmPassword = true;
  bool _autoValidate = false;
  bool _isSubmitting = false;
  String? _webError;

  @override
  void dispose() {
    _newPasswordController.dispose();
    _confirmPasswordController.dispose();
    super.dispose();
  }

  void _onConfirmPressed() {
    if (_isSubmitting) {
      return;
    }

    FocusScope.of(context).unfocus();

    final bool isValid = _formKey.currentState?.validate() ?? false;
    if (!isValid) {
      setState(() {
        _autoValidate = true;
      });
      return;
    }

    _showConfirmationDialog();
  }

  String _extractErrorMessage(dynamic responseData) {
    if (responseData is Map<String, dynamic>) {
      final dynamic message = responseData['message'];
      if (message is String && message.trim().isNotEmpty) {
        return message;
      }
    }
    return 'No se pudo actualizar la contraseña. Inténtalo nuevamente.';
  }

  Future<void> _changePassword() async {
    if (widget.accessToken.trim().isEmpty) {
      if (!mounted) return;
      const expiredMessage =
          'Tu sesión de cambio de contraseña expiró. Inicia sesión nuevamente.';
      if (kIsWeb) {
        setState(() => _webError = expiredMessage);
      } else {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              expiredMessage,
              style: GoogleFonts.poppins(
                fontSize: 13.sp,
                fontWeight: FontWeight.w500,
              ),
            ),
            backgroundColor: const Color(0xFF8A1F1F),
          ),
        );
      }
      return;
    }

    setState(() {
      _isSubmitting = true;
      _webError = null;
    });

    final Dio dio = ApiConfig.createDio(
      BaseOptions(
        baseUrl: ApiConfig.baseUrl,
        connectTimeout: const Duration(seconds: 12),
        receiveTimeout: const Duration(seconds: 12),
        headers: {'Authorization': 'Bearer ${widget.accessToken}'},
      ),
    );

    try {
      await dio.patch(
        'auth/change-password',
        data: {'newPassword': _newPasswordController.text.trim()},
      );

      await ref.read(sessionProvider.notifier).logout();
      if (!mounted) return;

      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            'Contraseña actualizada. Inicia sesión nuevamente.',
            style: GoogleFonts.poppins(
              fontSize: 13.sp,
              fontWeight: FontWeight.w500,
            ),
          ),
          backgroundColor: const Color(0xFF0B5C63),
        ),
      );

      context.go('/company-login');
    } on DioException catch (e) {
      if (!mounted) return;
      final message = _extractErrorMessage(e.response?.data);
      if (kIsWeb) {
        setState(() => _webError = message);
      } else {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              message,
              style: GoogleFonts.poppins(
                fontSize: 13.sp,
                fontWeight: FontWeight.w500,
              ),
            ),
            backgroundColor: const Color(0xFF8A1F1F),
          ),
        );
      }
    } catch (_) {
      if (!mounted) return;
      const genericMessage =
          'No se pudo actualizar la contraseña. Inténtalo nuevamente.';
      if (kIsWeb) {
        setState(() => _webError = genericMessage);
      } else {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              genericMessage,
              style: GoogleFonts.poppins(
                fontSize: 13.sp,
                fontWeight: FontWeight.w500,
              ),
            ),
            backgroundColor: const Color(0xFF8A1F1F),
          ),
        );
      }
    } finally {
      dio.close(force: true);
      if (mounted) {
        setState(() {
          _isSubmitting = false;
        });
      }
    }
  }

  void _showConfirmationDialog() {
    showDialog<void>(
      context: context,
      builder: (dialogContext) {
        return AlertDialog(
          backgroundColor: Colors.white,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(18.r),
          ),
          titlePadding: EdgeInsets.fromLTRB(20.w, 20.h, 20.w, 10.h),
          contentPadding: EdgeInsets.fromLTRB(20.w, 0.h, 20.w, 14.h),
          actionsPadding: EdgeInsets.fromLTRB(12.w, 0.h, 12.w, 12.h),
          title: Text(
            '¿Actualizar contraseña?',
            style: GoogleFonts.poppins(
              fontSize: 18.sp,
              fontWeight: FontWeight.w600,
              color: const Color(0xFF20363A),
            ),
          ),
          content: Text(
            '¿Estás seguro de que deseas establecer esta nueva contraseña? '
            'Cerrarás sesión automáticamente para ingresar con tu nueva clave.',
            style: GoogleFonts.poppins(
              fontSize: 13.sp,
              fontWeight: FontWeight.w400,
              color: const Color(0xFF4B5A5E),
              height: 1.45,
            ),
          ),
          actions: [
            TextButton(
              onPressed: () {
                dialogContext.pop();
              },
              child: Text(
                'Cancelar',
                style: GoogleFonts.poppins(
                  fontSize: 13.sp,
                  fontWeight: FontWeight.w600,
                  color: const Color(0xFF7A8487),
                ),
              ),
            ),
            SizedBox(width: 8.w),
            ElevatedButton(
              onPressed: () async {
                dialogContext.pop();
                await _changePassword();
              },
              style: ElevatedButton.styleFrom(
                backgroundColor: const Color(0xFF0099A8),
                foregroundColor: Colors.white,
                elevation: 0,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(10.r),
                ),
                padding: EdgeInsets.symmetric(horizontal: 16.w, vertical: 10.h),
              ),
              child: Text(
                'Confirmar',
                style: GoogleFonts.poppins(
                  fontSize: 13.sp,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ),
          ],
        );
      },
    );
  }

  InputDecoration _inputDecoration({
    required String hintText,
    required bool obscureText,
    required VoidCallback onToggleVisibility,
  }) {
    final OutlineInputBorder baseBorder = OutlineInputBorder(
      borderRadius: BorderRadius.circular(12.r),
      borderSide: BorderSide.none,
    );

    return InputDecoration(
      hintText: hintText,
      hintStyle: GoogleFonts.poppins(
        fontSize: 13.sp,
        fontWeight: FontWeight.w400,
        color: const Color(0xFF9AA3A6),
      ),
      filled: true,
      fillColor: const Color(0xFFF9F9F9),
      contentPadding: EdgeInsets.symmetric(horizontal: 14.w, vertical: 15.h),
      border: baseBorder,
      enabledBorder: baseBorder,
      focusedBorder: baseBorder,
      errorBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12.r),
        borderSide: BorderSide(color: const Color(0xFFD93025), width: 1.2.w),
      ),
      focusedErrorBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12.r),
        borderSide: BorderSide(color: const Color(0xFFD93025), width: 1.4.w),
      ),
      errorStyle: GoogleFonts.poppins(
        fontSize: 11.sp,
        fontWeight: FontWeight.w500,
        color: const Color(0xFFD93025),
        height: 1.25,
      ),
      suffixIcon: IconButton(
        onPressed: onToggleVisibility,
        icon: Icon(
          obscureText
              ? Icons.visibility_off_outlined
              : Icons.visibility_outlined,
          size: 20.sp,
          color: const Color(0xFF7E8A8D),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    if (kIsWeb) {
      return V2ForcePasswordView(
        formKey: _formKey,
        newPasswordController: _newPasswordController,
        confirmPasswordController: _confirmPasswordController,
        obscureNewPassword: _obscureNewPassword,
        obscureConfirmPassword: _obscureConfirmPassword,
        autoValidate: _autoValidate,
        isSubmitting: _isSubmitting,
        passwordRegex: _passwordRegex,
        inlineError: _webError,
        onToggleNewPassword: () {
          setState(() => _obscureNewPassword = !_obscureNewPassword);
        },
        onToggleConfirmPassword: () {
          setState(() => _obscureConfirmPassword = !_obscureConfirmPassword);
        },
        onConfirm: _onConfirmPressed,
        onBackToLogin: () => context.go('/company-login'),
        onLogoTap: () => context.go('/welcome'),
      );
    }

    return Scaffold(
      backgroundColor: const Color(0xFFF2F9F9),
      body: Stack(
        children: [
          Positioned(
            top: -100.h,
            right: -70.w,
            child: _SoftGlow(
              size: 240.r,
              color: const Color(0xFF0099A8).withValues(alpha: 0.10),
            ),
          ),
          Positioned(
            bottom: -130.h,
            left: -90.w,
            child: _SoftGlow(
              size: 280.r,
              color: const Color(0xFF2E7D32).withValues(alpha: 0.06),
            ),
          ),
          SafeArea(
            child: LayoutBuilder(
              builder: (context, constraints) {
                return SingleChildScrollView(
                  padding: EdgeInsets.fromLTRB(
                    20.w,
                    16.h,
                    20.w,
                    24.h + MediaQuery.of(context).viewInsets.bottom,
                  ),
                  child: ConstrainedBox(
                    constraints: BoxConstraints(
                      minHeight: constraints.maxHeight,
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Padding(
                          padding: EdgeInsets.only(left: 4.w),
                          child: Image.asset(
                            'assets/logos/logo_for_business.png',
                            width: 170.w,
                            height: 45.h,
                            fit: BoxFit.contain,
                            errorBuilder: (context, error, stackTrace) {
                              return Image.asset(
                                'assets/logos/logo_secundario.png',
                                width: 170.w,
                                height: 45.h,
                                fit: BoxFit.contain,
                              );
                            },
                          ),
                        ),
                        SizedBox(height: 28.h),
                        Container(
                          width: 1.sw,
                          padding: EdgeInsets.symmetric(
                            horizontal: 24.w,
                            vertical: 28.h,
                          ),
                          decoration: BoxDecoration(
                            color: Colors.white,
                            borderRadius: BorderRadius.circular(24.r),
                            boxShadow: [
                              BoxShadow(
                                color: Colors.black.withValues(alpha: 0.05),
                                blurRadius: 20.r,
                                offset: Offset(0, 8.h),
                              ),
                            ],
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'Cambio de Contraseña\nObligatorio',
                                style: GoogleFonts.poppins(
                                  fontSize: 22.sp,
                                  fontWeight: FontWeight.w700,
                                  color: const Color(0xFF0099A8),
                                  height: 1.14,
                                ),
                              ),
                              SizedBox(height: 10.h),
                              Text(
                                'Para garantizar la seguridad de su cuenta empresarial, '
                                'por favor establezca una nueva clave de acceso.',
                                style: GoogleFonts.poppins(
                                  fontSize: 13.sp,
                                  fontWeight: FontWeight.w400,
                                  color: const Color(0xFF3F4F53),
                                  height: 1.42,
                                ),
                              ),
                              SizedBox(height: 24.h),
                              Form(
                                key: _formKey,
                                autovalidateMode: _autoValidate
                                    ? AutovalidateMode.onUserInteraction
                                    : AutovalidateMode.disabled,
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      'NUEVA CONTRASEÑA',
                                      style: GoogleFonts.poppins(
                                        fontSize: 11.sp,
                                        fontWeight: FontWeight.w700,
                                        color: const Color(0xFF39484C),
                                        letterSpacing: 0.55.w,
                                      ),
                                    ),
                                    SizedBox(height: 8.h),
                                    TextFormField(
                                      controller: _newPasswordController,
                                      autofillHints: kIsWeb
                                          ? const [AutofillHints.newPassword]
                                          : null,
                                      textInputAction: kIsWeb
                                          ? TextInputAction.next
                                          : null,
                                      obscureText: _obscureNewPassword,
                                      style: GoogleFonts.poppins(
                                        fontSize: 14.sp,
                                        fontWeight: FontWeight.w500,
                                        color: const Color(0xFF1F3135),
                                      ),
                                      decoration: _inputDecoration(
                                        hintText: 'Ingrese su nueva clave',
                                        obscureText: _obscureNewPassword,
                                        onToggleVisibility: () {
                                          setState(() {
                                            _obscureNewPassword =
                                                !_obscureNewPassword;
                                          });
                                        },
                                      ),
                                      validator: (value) {
                                        final String password =
                                            value?.trim() ?? '';

                                        if (password.isEmpty) {
                                          return 'La nueva contraseña es obligatoria';
                                        }

                                        if (!_passwordRegex.hasMatch(
                                          password,
                                        )) {
                                          return 'Debe tener al menos 8 caracteres, '
                                              'una mayúscula, un número y un símbolo';
                                        }

                                        return null;
                                      },
                                    ),
                                    SizedBox(height: 18.h),
                                    Text(
                                      'CONFIRMAR CONTRASEÑA',
                                      style: GoogleFonts.poppins(
                                        fontSize: 11.sp,
                                        fontWeight: FontWeight.w700,
                                        color: const Color(0xFF39484C),
                                        letterSpacing: 0.55.w,
                                      ),
                                    ),
                                    SizedBox(height: 8.h),
                                    TextFormField(
                                      controller: _confirmPasswordController,
                                      autofillHints: kIsWeb
                                          ? const [AutofillHints.newPassword]
                                          : null,
                                      textInputAction: kIsWeb
                                          ? TextInputAction.done
                                          : null,
                                      onFieldSubmitted: kIsWeb
                                          ? (_) => _onConfirmPressed()
                                          : null,
                                      obscureText: _obscureConfirmPassword,
                                      style: GoogleFonts.poppins(
                                        fontSize: 14.sp,
                                        fontWeight: FontWeight.w500,
                                        color: const Color(0xFF1F3135),
                                      ),
                                      decoration: _inputDecoration(
                                        hintText: 'Repita la nueva clave',
                                        obscureText: _obscureConfirmPassword,
                                        onToggleVisibility: () {
                                          setState(() {
                                            _obscureConfirmPassword =
                                                !_obscureConfirmPassword;
                                          });
                                        },
                                      ),
                                      validator: (value) {
                                        final String confirmPassword =
                                            value?.trim() ?? '';
                                        if (confirmPassword.isEmpty) {
                                          return 'Confirme la nueva contraseña';
                                        }

                                        if (confirmPassword !=
                                            _newPasswordController.text
                                                .trim()) {
                                          return 'Las contraseñas no coinciden';
                                        }

                                        return null;
                                      },
                                    ),
                                  ],
                                ),
                              ),
                              SizedBox(height: 18.h),
                              Container(
                                padding: EdgeInsets.symmetric(
                                  horizontal: 12.w,
                                  vertical: 11.h,
                                ),
                                decoration: BoxDecoration(
                                  color: const Color(0xFFE6F5F6),
                                  borderRadius: BorderRadius.circular(12.r),
                                ),
                                child: Row(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Padding(
                                      padding: EdgeInsets.only(top: 1.h),
                                      child: Icon(
                                        Icons.verified_user_rounded,
                                        size: 18.sp,
                                        color: const Color(0xFF0099A8),
                                      ),
                                    ),
                                    SizedBox(width: 8.w),
                                    Expanded(
                                      child: Text(
                                        'Su nueva contraseña debe incluir al menos '
                                        '8 caracteres, una mayúscula, un número y un símbolo.',
                                        style: GoogleFonts.poppins(
                                          fontSize: 11.sp,
                                          fontWeight: FontWeight.w500,
                                          color: const Color(0xFF0A7984),
                                          height: 1.35,
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              SizedBox(height: 24.h),
                              SizedBox(
                                width: double.infinity,
                                height: 52.h,
                                child: ElevatedButton(
                                  onPressed: _isSubmitting
                                      ? null
                                      : _onConfirmPressed,
                                  style: ElevatedButton.styleFrom(
                                    backgroundColor: const Color(0xFF0099A8),
                                    foregroundColor: Colors.white,
                                    elevation: 0,
                                    shape: RoundedRectangleBorder(
                                      borderRadius: BorderRadius.circular(14.r),
                                    ),
                                  ),
                                  child: _isSubmitting
                                      ? SizedBox(
                                          width: 20.r,
                                          height: 20.r,
                                          child: CircularProgressIndicator(
                                            strokeWidth: 2.w,
                                            color: Colors.white,
                                          ),
                                        )
                                      : FittedBox(
                                          fit: BoxFit.scaleDown,
                                          child: Row(
                                            mainAxisSize: MainAxisSize.min,
                                            children: [
                                              Text(
                                                'Confirmar Nueva Contraseña',
                                                style: GoogleFonts.poppins(
                                                  fontSize: 15.sp,
                                                  fontWeight: FontWeight.w700,
                                                  color: Colors.white,
                                                ),
                                              ),
                                              SizedBox(width: 8.w),
                                              Icon(
                                                Icons.lock_reset,
                                                size: 20.sp,
                                                color: Colors.white,
                                              ),
                                            ],
                                          ),
                                        ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                );
              },
            ),
          ),
        ],
      ),
    );
  }
}

class _SoftGlow extends StatelessWidget {
  const _SoftGlow({required this.size, required this.color});

  final double size;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        boxShadow: [
          BoxShadow(
            color: color,
            blurRadius: size * 0.34,
            spreadRadius: size * 0.03,
          ),
        ],
      ),
    );
  }
}
