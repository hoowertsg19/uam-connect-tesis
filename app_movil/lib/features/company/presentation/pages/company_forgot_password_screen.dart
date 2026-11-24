library;

import 'package:bolsa_trabajo_uam/core/navigation_back.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/widgets/v2_security_views.dart';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:go_router/go_router.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:bolsa_trabajo_uam/features/auth/domain/registration_validation.dart';
import 'package:bolsa_trabajo_uam/features/company/providers/company_security_provider.dart';

// ─── Paleta ──────────────────────────────────────────────────────────────────
class _C {
  static const teal1 = Color(0xFF006B75);
  static const teal2 = Color(0xFF0099A8);
  static const white = Color(0xFFFFFFFF);
  static const textDark = Color(0xFF1F2937);
}

TextStyle _poppins({
  double? size,
  FontWeight weight = FontWeight.w400,
  Color color = _C.textDark,
  double height = 1.35,
}) => GoogleFonts.poppins(
  fontSize: size,
  fontWeight: weight,
  color: color,
  height: height,
);

// ─── Screen ──────────────────────────────────────────────────────────────────
class CompanyForgotPasswordScreen extends ConsumerStatefulWidget {
  /// [fromSettings] = true → al finalizar vuelve a /company-settings
  /// [fromSettings] = false (default) → al finalizar vuelve a /company-login
  const CompanyForgotPasswordScreen({
    super.key,
    this.fromSettings = false,
    this.participant = false,
  });

  final bool fromSettings;
  final bool participant;

  @override
  ConsumerState<CompanyForgotPasswordScreen> createState() =>
      _CompanyForgotPasswordScreenState();
}

class _CompanyForgotPasswordScreenState
    extends ConsumerState<CompanyForgotPasswordScreen> {
  final _emailCtrl = TextEditingController();
  final _emailFocus = FocusNode();
  final _formKey = GlobalKey<FormState>();
  bool _isLoading = false;
  String? _webError;

  @override
  void dispose() {
    _emailCtrl.dispose();
    _emailFocus.dispose();
    super.dispose();
  }

  Future<void> _sendOtp() async {
    if (_isLoading) return;
    if (!(_formKey.currentState?.validate() ?? false)) {
      if (kIsWeb) _emailFocus.requestFocus();
      return;
    }
    final email = normalizeRegistrationEmail(_emailCtrl.text);
    FocusScope.of(context).unfocus();
    setState(() {
      _isLoading = true;
      _webError = null;
    });
    try {
      await ref
          .read(companySecurityServiceProvider)
          .forgotPassword(email: email);
      if (!mounted) return;
      context.push(
        '/company-otp-verify',
        extra: {
          'email': email,
          'fromSettings': widget.fromSettings,
          'participant': widget.participant,
        },
      );
    } catch (e) {
      if (!mounted) return;
      final message = e.toString().replaceFirst('Exception: ', '');
      if (kIsWeb) {
        setState(() => _webError = message);
      } else {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            backgroundColor: const Color(0xFF8A1F1F),
            content: Text(message, style: _poppins(size: 13.sp, color: _C.white)),
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _isLoading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (kIsWeb) {
      return V2ForgotPasswordView(
        participant: widget.participant,
        fromSettings: widget.fromSettings,
        formKey: _formKey,
        emailController: _emailCtrl,
        emailFocusNode: _emailFocus,
        isLoading: _isLoading,
        inlineError: _webError,
        onSend: _sendOtp,
        onBack: () => context.popOrGo(
          widget.fromSettings
              ? '/company-settings'
              : widget.participant
              ? '/login'
              : '/company-login',
        ),
        onLogoTap: () => context.go('/welcome'),
      );
    }

    return Scaffold(
      body: Stack(
        children: [
          // ── Fondo degradado glass ──────────────────────────────────────
          Container(
            decoration: const BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
                colors: [
                  Color(0xFF004D55),
                  Color(0xFF0099A8),
                  Color(0xFF00D4E8),
                ],
                stops: [0.0, 0.55, 1.0],
              ),
            ),
          ),
          // Orbs decorativos
          Positioned(
            top: -80.h,
            right: -60.w,
            child: _GlassOrb(size: 300.w, opacity: 0.18),
          ),
          Positioned(
            bottom: 80.h,
            left: -80.w,
            child: _GlassOrb(size: 260.w, opacity: 0.13),
          ),
          Positioned(
            top: 200.h,
            left: 50.w,
            child: _GlassOrb(size: 120.w, opacity: 0.10),
          ),

          // ── Contenido principal ────────────────────────────────────────
          SafeArea(
            child: Column(
              children: [
                // AppBar manual
                Padding(
                  padding: EdgeInsets.symmetric(horizontal: 8.w, vertical: 4.h),
                  child: Row(
                    children: [
                      IconButton(
                        onPressed: () => context.popOrGo(
                          widget.fromSettings
                              ? '/company-settings'
                              : widget.participant
                              ? '/login'
                              : '/company-login',
                        ),
                        icon: Icon(
                          Icons.arrow_back_rounded,
                          color: _C.white,
                          size: 24.sp,
                        ),
                      ),
                    ],
                  ),
                ),

                Expanded(
                  child: SingleChildScrollView(
                    padding: EdgeInsets.fromLTRB(20.w, 8.h, 20.w, 24.h),
                    child: Form(
                      key: _formKey,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          SizedBox(height: 16.h),

                          // Icono central
                          Center(
                            child: Container(
                              width: 80.w,
                              height: 80.w,
                              decoration: BoxDecoration(
                                color: Colors.white.withValues(alpha: 0.15),
                                borderRadius: BorderRadius.circular(24.r),
                                border: Border.all(
                                  color: Colors.white.withValues(alpha: 0.30),
                                  width: 1.5,
                                ),
                              ),
                              child: Icon(
                                Icons.lock_reset_rounded,
                                color: _C.white,
                                size: 36.sp,
                              ),
                            ),
                          ).animate().scale(
                            duration: 380.ms,
                            curve: Curves.easeOutBack,
                          ),

                          SizedBox(height: 22.h),

                          // Título
                          Text(
                            'Recuperar\nacceso',
                            textAlign: TextAlign.center,
                            style: _poppins(
                              size: 30.sp,
                              weight: FontWeight.w800,
                              color: _C.white,
                              height: 1.15,
                            ),
                          ).animate().fadeIn(delay: 60.ms, duration: 300.ms),

                          SizedBox(height: 10.h),

                          Text(
                            widget.participant
                                ? 'Ingresa el correo registrado en tu cuenta y te enviaremos un código de 6 dígitos.'
                                : 'Ingresa el correo registrado de tu empresa y te enviaremos un código de 6 dígitos.',
                            textAlign: TextAlign.center,
                            style: _poppins(
                              size: 14.sp,
                              color: Colors.white.withValues(alpha: 0.80),
                              height: 1.5,
                            ),
                          ).animate().fadeIn(delay: 100.ms, duration: 300.ms),

                          SizedBox(height: 32.h),

                          // Card de formulario glass
                          Container(
                                padding: EdgeInsets.all(22.r),
                                decoration: BoxDecoration(
                                  color: Colors.white.withValues(alpha: 0.14),
                                  borderRadius: BorderRadius.circular(24.r),
                                  border: Border.all(
                                    color: Colors.white.withValues(alpha: 0.22),
                                    width: 1.2,
                                  ),
                                ),
                                child: Column(
                                  crossAxisAlignment:
                                      CrossAxisAlignment.stretch,
                                  children: [
                                    Text(
                                      widget.participant
                                          ? 'Correo electrónico registrado'
                                          : 'Correo de la empresa',
                                      style: _poppins(
                                        size: 13.sp,
                                        weight: FontWeight.w600,
                                        color: Colors.white.withValues(
                                          alpha: 0.90,
                                        ),
                                      ),
                                    ),
                                    SizedBox(height: 8.h),
                                    TextFormField(
                                      controller: _emailCtrl,
                                      focusNode: kIsWeb ? _emailFocus : null,
                                      autofillHints: kIsWeb
                                          ? const [AutofillHints.email]
                                          : null,
                                      onFieldSubmitted: kIsWeb
                                          ? (_) => _sendOtp()
                                          : null,
                                      keyboardType: TextInputType.emailAddress,
                                      style: _poppins(
                                        size: 15.sp,
                                        color: _C.textDark,
                                      ),
                                      decoration: InputDecoration(
                                        hintText: widget.participant
                                            ? 'nombre@correo.com'
                                            : 'empresa@ejemplo.com',
                                        hintStyle: _poppins(
                                          size: 14.sp,
                                          color: const Color(0xFF9CA3AF),
                                        ),
                                        filled: true,
                                        fillColor: Colors.white.withValues(
                                          alpha: 0.92,
                                        ),
                                        contentPadding: EdgeInsets.symmetric(
                                          horizontal: 16.w,
                                          vertical: 14.h,
                                        ),
                                        prefixIcon: Icon(
                                          Icons.email_outlined,
                                          color: _C.teal2,
                                          size: 20.sp,
                                        ),
                                        border: OutlineInputBorder(
                                          borderRadius: BorderRadius.circular(
                                            14.r,
                                          ),
                                          borderSide: BorderSide.none,
                                        ),
                                        enabledBorder: OutlineInputBorder(
                                          borderRadius: BorderRadius.circular(
                                            14.r,
                                          ),
                                          borderSide: BorderSide.none,
                                        ),
                                        focusedBorder: OutlineInputBorder(
                                          borderRadius: BorderRadius.circular(
                                            14.r,
                                          ),
                                          borderSide: BorderSide(
                                            color: _C.teal2.withValues(
                                              alpha: 0.60,
                                            ),
                                            width: 1.5,
                                          ),
                                        ),
                                        errorBorder: OutlineInputBorder(
                                          borderRadius: BorderRadius.circular(
                                            14.r,
                                          ),
                                          borderSide: const BorderSide(
                                            color: Color(0xFFDC2626),
                                          ),
                                        ),
                                        focusedErrorBorder: OutlineInputBorder(
                                          borderRadius: BorderRadius.circular(
                                            14.r,
                                          ),
                                          borderSide: const BorderSide(
                                            color: Color(0xFFDC2626),
                                          ),
                                        ),
                                      ),
                                      validator: (v) {
                                        final val = v?.trim() ?? '';
                                        if (val.isEmpty) {
                                          return 'El correo es requerido.';
                                        }
                                        if (!isValidRegistrationEmail(val)) {
                                          return 'Ingresa un correo válido.';
                                        }
                                        return null;
                                      },
                                    ),
                                    SizedBox(height: 20.h),
                                    SizedBox(
                                      height: 54.h,
                                      child: ElevatedButton(
                                        onPressed: _isLoading ? null : _sendOtp,
                                        style: ElevatedButton.styleFrom(
                                          backgroundColor: _C.white,
                                          disabledBackgroundColor: Colors.white
                                              .withValues(alpha: 0.50),
                                          elevation: 0,
                                          shape: RoundedRectangleBorder(
                                            borderRadius: BorderRadius.circular(
                                              14.r,
                                            ),
                                          ),
                                        ),
                                        child: _isLoading
                                            ? SizedBox(
                                                width: 20.w,
                                                height: 20.w,
                                                child: CircularProgressIndicator(
                                                  strokeWidth: 2.5,
                                                  valueColor:
                                                      AlwaysStoppedAnimation<
                                                        Color
                                                      >(_C.teal1),
                                                ),
                                              )
                                            : Text(
                                                'Enviar código',
                                                style: _poppins(
                                                  size: 15.sp,
                                                  weight: FontWeight.w700,
                                                  color: _C.teal1,
                                                ),
                                              ),
                                      ),
                                    ),
                                  ],
                                ),
                              )
                              .animate()
                              .fadeIn(delay: 140.ms, duration: 350.ms)
                              .slideY(begin: 0.06, end: 0),

                          SizedBox(height: 20.h),

                          // Volver al login
                          Center(
                            child: TextButton(
                              onPressed: () => context.popOrGo(
                                widget.fromSettings
                                    ? '/company-settings'
                                    : widget.participant
                                    ? '/login'
                                    : '/company-login',
                              ),
                              child: Text(
                                '← Volver al inicio de sesión',
                                style: _poppins(
                                  size: 14.sp,
                                  weight: FontWeight.w500,
                                  color: Colors.white.withValues(alpha: 0.75),
                                ),
                              ),
                            ),
                          ).animate().fadeIn(delay: 220.ms, duration: 300.ms),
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
    );
  }
}

class _GlassOrb extends StatelessWidget {
  const _GlassOrb({required this.size, required this.opacity});
  final double size;
  final double opacity;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        gradient: RadialGradient(
          colors: [
            Colors.white.withValues(alpha: opacity),
            Colors.white.withValues(alpha: 0),
          ],
        ),
      ),
    );
  }
}
