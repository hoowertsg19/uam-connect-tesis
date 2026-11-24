library;

import 'package:bolsa_trabajo_uam/core/navigation_back.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/widgets/v2_security_views.dart';
import 'dart:async';

import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:go_router/go_router.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:bolsa_trabajo_uam/features/company/providers/company_security_provider.dart';

// ─── Paleta ──────────────────────────────────────────────────────────────────
class _C {
  static const teal1 = Color(0xFF006B75);
  static const teal2 = Color(0xFF0099A8);
  static const white = Color(0xFFFFFFFF);
  static const textDark = Color(0xFF1F2937);
  static const error = Color(0xFFDC2626);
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
class CompanyOtpVerifyScreen extends ConsumerStatefulWidget {
  const CompanyOtpVerifyScreen({
    super.key,
    required this.email,
    this.fromSettings = false,
    this.participant = false,
  });

  final String email;
  final bool fromSettings;
  final bool participant;

  @override
  ConsumerState<CompanyOtpVerifyScreen> createState() =>
      _CompanyOtpVerifyScreenState();
}

class _CompanyOtpVerifyScreenState
    extends ConsumerState<CompanyOtpVerifyScreen> {
  // 6 controllers + focus nodes
  final List<TextEditingController> _controllers = List.generate(
    6,
    (_) => TextEditingController(),
  );
  final List<FocusNode> _focusNodes = List.generate(6, (_) => FocusNode());
  final _webCode = TextEditingController();

  bool _isVerifying = false;
  bool _isResending = false;
  String? _errorMessage;
  String? _webResendNotice;

  // Tiempos de reenvío progresivos: 1 min → 5 min → 15 min
  static const List<int> _cooldowns = [60, 300, 900];
  int _resendCount = 0; // cuántas veces se ha reenviado
  int _secondsLeft = 60; // empieza en 1 min
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    _startTimer();
    // escuchar cambios en cada campo
    for (int i = 0; i < 6; i++) {
      _controllers[i].addListener(() => _onFieldChanged(i));
    }
  }

  @override
  void dispose() {
    _timer?.cancel();
    _webCode.dispose();
    for (final c in _controllers) {
      c.dispose();
    }
    for (final f in _focusNodes) {
      f.dispose();
    }
    super.dispose();
  }

  void _startTimer() {
    _timer = Timer.periodic(const Duration(seconds: 1), (_) {
      if (!mounted) return;
      if (_secondsLeft == 0) {
        _timer?.cancel();
      } else {
        setState(() => _secondsLeft--);
      }
    });
  }

  void _onFieldChanged(int index) {
    final text = _controllers[index].text;
    if (text.length == 1 && index < 5) {
      _focusNodes[index + 1].requestFocus();
    }
    setState(() => _errorMessage = null);
  }

  String get _otpValue =>
      kIsWeb ? _webCode.text : _controllers.map((c) => c.text.trim()).join();

  bool get _isComplete => _otpValue.length == 6;

  String get _timerDisplay {
    final m = _secondsLeft ~/ 60;
    final s = _secondsLeft % 60;
    return '${m.toString().padLeft(2, '0')}:${s.toString().padLeft(2, '0')}';
  }

  /// Enmascara el email: primer y último caracter del username + *** + @dominio
  /// Ej: empresa@gmail.com → e*****a@gmail.com
  String _maskEmail(String email) {
    if (!email.contains('@')) return email;
    final parts = email.split('@');
    final local = parts.first;
    final domain = parts.last;

    if (local.length <= 2) return '${local.substring(0, 1)}****@$domain';

    final firstChar = local[0];
    final lastChar = local[local.length - 1];
    final stars = '*' * 5;

    return '$firstChar$stars$lastChar@$domain';
  }

  Future<void> _verify() async {
    if (_isVerifying) return;
    if (!_isComplete) {
      setState(() => _errorMessage = 'Ingresa los 6 dígitos del código.');
      return;
    }
    final code = _otpValue;
    FocusScope.of(context).unfocus();
    setState(() {
      _isVerifying = true;
      _errorMessage = null;
    });

    try {
      await ref
          .read(companySecurityServiceProvider)
          .verifyOtp(email: widget.email, otp: code);
      if (!mounted) return;
      context.push(
        '/company-reset-password',
        extra: {
          'email': widget.email,
          'otp': code,
          'fromSettings': widget.fromSettings,
          'participant': widget.participant,
        },
      );
      _webCode.clear();
    } catch (e) {
      if (!mounted) return;
      setState(
        () => _errorMessage = e.toString().replaceFirst('Exception: ', ''),
      );
      _webCode.clear();
      // Limpiar campos en error
      for (final c in _controllers) {
        c.clear();
      }
      _focusNodes[0].requestFocus();
    } finally {
      if (mounted) setState(() => _isVerifying = false);
    }
  }

  Future<void> _resend() async {
    if (_secondsLeft > 0 || _isResending) return;
    setState(() => _isResending = true);
    try {
      await ref
          .read(companySecurityServiceProvider)
          .forgotPassword(email: widget.email);
      if (!mounted) return;
      // Avanzar al siguiente cooldown (máx 2 reenvíos → 15 min)
      _resendCount = (_resendCount + 1).clamp(0, _cooldowns.length - 1);
      final nextCooldown = _cooldowns[_resendCount];
      setState(() {
        _secondsLeft = nextCooldown;
        _errorMessage = null;
        if (kIsWeb) {
          _webResendNotice = 'Nuevo código enviado a ${widget.email}.';
        }
      });
      _timer?.cancel();
      _startTimer();
      if (!kIsWeb) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            backgroundColor: _C.teal1,
            content: Text(
              'Nuevo código enviado a ${widget.email}.',
              style: _poppins(size: 13.sp, color: _C.white),
            ),
          ),
        );
      }
    } catch (error) {
      if (mounted && kIsWeb) {
        setState(() {
          _webResendNotice = null;
          _errorMessage = error.toString().replaceFirst('Exception: ', '');
        });
      }
    } finally {
      if (mounted) setState(() => _isResending = false);
    }
  }

  Widget _otpFieldWeb() => TextField(
    controller: _webCode,
    focusNode: _focusNodes.first,
    enabled: !_isVerifying,
    keyboardType: TextInputType.number,
    autofillHints: const [AutofillHints.oneTimeCode],
    textInputAction: TextInputAction.done,
    inputFormatters: [
      FilteringTextInputFormatter.digitsOnly,
      LengthLimitingTextInputFormatter(6),
    ],
    decoration: const InputDecoration(
      labelText: 'Código de verificación',
      floatingLabelBehavior: FloatingLabelBehavior.always,
      hintText: '6 dígitos',
    ),
    onChanged: (_) => setState(() => _errorMessage = null),
    onSubmitted: (_) {
      if (_secondsLeft > 0) _verify();
    },
  );

  // ─── OTP Cell Widget (flexible) ───────────────────────────────────────────
  Widget _otpCell(int index) {
    final hasError = _errorMessage != null;
    return AspectRatio(
      aspectRatio: 0.85,
      child: KeyboardListener(
        focusNode: FocusNode(skipTraversal: true),
        onKeyEvent: (event) {
          if (event is KeyDownEvent &&
              event.logicalKey == LogicalKeyboardKey.backspace &&
              _controllers[index].text.isEmpty &&
              index > 0) {
            _focusNodes[index - 1].requestFocus();
          }
        },
        child: TextFormField(
          controller: _controllers[index],
          focusNode: _focusNodes[index],
          textAlign: TextAlign.center,
          keyboardType: TextInputType.number,
          maxLength: 1,
          inputFormatters: [FilteringTextInputFormatter.digitsOnly],
          style: TextStyle(
            fontSize: 20.sp,
            fontWeight: FontWeight.w800,
            color: hasError ? _C.error : _C.teal1,
          ),
          decoration: InputDecoration(
            counterText: '',
            filled: true,
            fillColor: hasError
                ? const Color(0xFFFEF2F2)
                : const Color(0xFFF0FDFE),
            contentPadding: EdgeInsets.zero,
            border: OutlineInputBorder(
              borderRadius: BorderRadius.circular(10.r),
              borderSide: BorderSide(
                color: hasError
                    ? _C.error.withValues(alpha: 0.50)
                    : _C.teal2.withValues(alpha: 0.30),
              ),
            ),
            enabledBorder: OutlineInputBorder(
              borderRadius: BorderRadius.circular(10.r),
              borderSide: BorderSide(
                color: hasError
                    ? _C.error.withValues(alpha: 0.50)
                    : _C.teal2.withValues(alpha: 0.30),
              ),
            ),
            focusedBorder: OutlineInputBorder(
              borderRadius: BorderRadius.circular(10.r),
              borderSide: BorderSide(
                color: hasError ? _C.error : _C.teal2,
                width: 2,
              ),
            ),
          ),
          onChanged: (v) {
            if (v.length > 1) {
              _controllers[index].text = v[v.length - 1];
            }
          },
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    if (kIsWeb) {
      return V2OtpVerifyView(
        participant: widget.participant,
        maskedEmail: _maskEmail(widget.email),
        codeController: _webCode,
        focusNode: _focusNodes.first,
        isVerifying: _isVerifying,
        isResending: _isResending,
        isComplete: _isComplete,
        secondsLeft: _secondsLeft,
        timerDisplay: _timerDisplay,
        errorMessage: _errorMessage,
        resendNotice: _webResendNotice,
        onCodeChanged: () => setState(() {
          _errorMessage = null;
          _webResendNotice = null;
        }),
        onVerify: _verify,
        onResend: _resend,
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
          // Fondo degradado glass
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
          Positioned(
            top: -60.h,
            right: -40.w,
            child: _GlassOrb(size: 280.w, opacity: 0.16),
          ),
          Positioned(
            bottom: 60.h,
            left: -70.w,
            child: _GlassOrb(size: 240.w, opacity: 0.12),
          ),

          SafeArea(
            child: Column(
              children: [
                // AppBar
                Padding(
                  padding: EdgeInsets.symmetric(horizontal: 8.w, vertical: 4.h),
                  child: Row(
                    children: [
                      IconButton(
                        onPressed: () => context.popOrGo(
                          widget.participant ? '/login' : '/company-login',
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
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        SizedBox(height: 12.h),

                        // Icono
                        Center(
                          child: Container(
                            width: 76.w,
                            height: 76.w,
                            decoration: BoxDecoration(
                              color: Colors.white.withValues(alpha: 0.15),
                              borderRadius: BorderRadius.circular(22.r),
                              border: Border.all(
                                color: Colors.white.withValues(alpha: 0.28),
                                width: 1.5,
                              ),
                            ),
                            child: Icon(
                              Icons.mark_email_read_outlined,
                              color: _C.white,
                              size: 34.sp,
                            ),
                          ),
                        ).animate().scale(
                          duration: 360.ms,
                          curve: Curves.easeOutBack,
                        ),

                        SizedBox(height: 20.h),

                        Text(
                          'Verifica tu\nidentidad',
                          textAlign: TextAlign.center,
                          style: _poppins(
                            size: 28.sp,
                            weight: FontWeight.w800,
                            color: _C.white,
                            height: 1.15,
                          ),
                        ).animate().fadeIn(delay: 60.ms),

                        SizedBox(height: 10.h),

                        RichText(
                          textAlign: TextAlign.center,
                          text: TextSpan(
                            style: _poppins(
                              size: 13.5.sp,
                              color: Colors.white.withValues(alpha: 0.80),
                            ),
                            children: [
                              const TextSpan(
                                text:
                                    'Ingresa el código de 6 dígitos\nque enviamos a ',
                              ),
                              TextSpan(
                                text: _maskEmail(widget.email),
                                style: _poppins(
                                  size: 13.5.sp,
                                  weight: FontWeight.w700,
                                  color: _C.white,
                                ),
                              ),
                            ],
                          ),
                        ).animate().fadeIn(delay: 100.ms),

                        SizedBox(height: 32.h),

                        // Card glass con OTP + botón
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
                                children: [
                                  // ── 6 cajas: [X][X][X] ─ [X][X][X] ────────────────────
                                  if (kIsWeb)
                                    _otpFieldWeb()
                                  else
                                    Row(
                                      mainAxisAlignment:
                                          MainAxisAlignment.center,
                                      children: [
                                        Expanded(child: _otpCell(0)),
                                        SizedBox(width: 6.w),
                                        Expanded(child: _otpCell(1)),
                                        SizedBox(width: 6.w),
                                        Expanded(child: _otpCell(2)),

                                        Padding(
                                          padding: EdgeInsets.symmetric(
                                            horizontal: 10.w,
                                          ),
                                          child: Text(
                                            '–',
                                            style: TextStyle(
                                              fontSize: 22.sp,
                                              fontWeight: FontWeight.w200,
                                              color: Colors.white.withValues(
                                                alpha: 0.70,
                                              ),
                                            ),
                                          ),
                                        ),

                                        Expanded(child: _otpCell(3)),
                                        SizedBox(width: 6.w),
                                        Expanded(child: _otpCell(4)),
                                        SizedBox(width: 6.w),
                                        Expanded(child: _otpCell(5)),
                                      ],
                                    ),

                                  // Error
                                  if (_errorMessage != null) ...[
                                    SizedBox(height: 10.h),
                                    Text(
                                      _errorMessage!,
                                      textAlign: TextAlign.center,
                                      style: _poppins(
                                        size: 12.5.sp,
                                        color: const Color(0xFFFFCDD2),
                                        weight: FontWeight.w500,
                                      ),
                                    ),
                                  ],

                                  SizedBox(height: 22.h),

                                  // Timer
                                  Row(
                                    mainAxisAlignment: MainAxisAlignment.center,
                                    children: [
                                      Icon(
                                        Icons.timer_outlined,
                                        color: Colors.white.withValues(
                                          alpha: 0.70,
                                        ),
                                        size: 14.sp,
                                      ),
                                      SizedBox(width: 4.w),
                                      Text(
                                        'El código expira en $_timerDisplay',
                                        style: _poppins(
                                          size: 12.sp,
                                          color: Colors.white.withValues(
                                            alpha: 0.70,
                                          ),
                                        ),
                                      ),
                                    ],
                                  ),

                                  SizedBox(height: 18.h),

                                  // Botón verificar
                                  SizedBox(
                                    width: double.infinity,
                                    height: 54.h,
                                    child: ElevatedButton(
                                      onPressed:
                                          (_isVerifying ||
                                              !_isComplete ||
                                              _secondsLeft == 0)
                                          ? null
                                          : _verify,
                                      style: ElevatedButton.styleFrom(
                                        backgroundColor: _C.white,
                                        disabledBackgroundColor: Colors.white
                                            .withValues(alpha: 0.40),
                                        elevation: 0,
                                        shape: RoundedRectangleBorder(
                                          borderRadius: BorderRadius.circular(
                                            14.r,
                                          ),
                                        ),
                                      ),
                                      child: _isVerifying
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
                                              'Verificar código',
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
                            .fadeIn(delay: 140.ms)
                            .slideY(begin: 0.06, end: 0),

                        SizedBox(height: 18.h),

                        // Reenviar
                        Center(
                          child: _secondsLeft > 0
                              ? Text(
                                  'Puedes reenviar en $_timerDisplay',
                                  style: _poppins(
                                    size: 13.sp,
                                    weight: FontWeight.w400,
                                    color: Colors.white.withValues(alpha: 0.55),
                                  ),
                                )
                              : TextButton(
                                  onPressed: _isResending ? null : _resend,
                                  child: Text(
                                    '¿No recibiste el código? Reenviar',
                                    style: _poppins(
                                      size: 13.5.sp,
                                      weight: FontWeight.w600,
                                      color: _C.white,
                                    ),
                                  ),
                                ),
                        ).animate().fadeIn(delay: 220.ms),
                      ],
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
  Widget build(BuildContext context) => Container(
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
