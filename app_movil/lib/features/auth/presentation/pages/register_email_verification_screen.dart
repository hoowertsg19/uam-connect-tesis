import '../widgets/registration_progress.dart';
import '../widgets/v2_student_auth_views.dart';
import '../providers/student_registration_provider.dart';
import 'dart:async';
import 'package:google_fonts/google_fonts.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:bolsa_trabajo_uam/features/auth/data/registration_service.dart';

class RegisterEmailVerificationScreen extends ConsumerStatefulWidget {
  final String requestId;
  final bool reviewRegistration;
  const RegisterEmailVerificationScreen({
    super.key,
    required this.requestId,
    this.reviewRegistration = false,
  });
  @override
  ConsumerState<RegisterEmailVerificationScreen> createState() =>
      _RegisterEmailVerificationScreenState();
}

class _RegisterEmailVerificationScreenState
    extends ConsumerState<RegisterEmailVerificationScreen> {
  final _code = TextEditingController();
  final _codeFocus = FocusNode();
  late String _requestId;
  bool _busy = false;
  int _cooldown = 60;
  Timer? _timer;
  String? _message;
  bool _messageIsError = false;
  EmailVerificationResult? _result;
  String? _pendingReviewToken;
  @override
  void initState() {
    super.initState();
    _requestId = widget.requestId;
    _timer = Timer.periodic(const Duration(seconds: 1), (_) {
      if (mounted && _cooldown > 0) setState(() => _cooldown--);
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    _codeFocus.dispose();
    _code.dispose();
    super.dispose();
  }

  Future<void> _confirm() async {
    if (_busy) return;
    if (_pendingReviewToken == null &&
        !RegExp(r'^\d{6}$').hasMatch(_code.text)) {
      setState(() {
        _messageIsError = true;
        _message = 'Ingresa los seis dígitos que recibiste por correo.';
      });
      return;
    }
    _codeFocus.unfocus();
    setState(() {
      _busy = true;
      _message = null;
    });
    try {
      final service = ref.read(registrationServiceProvider);
      if (widget.reviewRegistration) {
        if (_pendingReviewToken == null) {
          final result = await service.confirmEmailForReview(
            _requestId,
            _code.text,
          );
          if (!mounted) return;
          _pendingReviewToken = result.reviewToken;
          _code.clear();
        }
        final profile = await service.verifiedProfile(_pendingReviewToken!);
        if (!mounted) return;
        ref
            .read(studentRegistrationProvider.notifier)
            .applyVerifiedProfile(_pendingReviewToken!, profile);
        context.go('/register-name');
        return;
      }
      final result = await service.confirmEmail(_requestId, _code.text);
      if (!mounted) return;
      if (!result.verified) {
        throw Exception('El código no pudo verificarse. Solicita uno nuevo.');
      }
      _code.clear();
      setState(() => _result = result);
    } catch (error) {
      if (mounted) {
        setState(() {
          _messageIsError = true;
          _message = error.toString().replaceFirst('Exception: ', '');
        });
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _resend() async {
    if (_busy || _cooldown > 0 || _pendingReviewToken != null) return;
    _codeFocus.unfocus();
    setState(() {
      _busy = true;
      _message = null;
    });
    try {
      final id = await ref
          .read(registrationServiceProvider)
          .resendEmail(_requestId);
      if (mounted) {
        setState(() {
          _requestId = id;
          _cooldown = 60;
          _code.clear();
          _messageIsError = false;
          _message = 'Enviamos otro código a tu correo.';
        });
      }
    } catch (error) {
      if (mounted) {
        setState(() {
          _messageIsError = true;
          _message = error.toString().replaceFirst('Exception: ', '');
        });
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  static const _primary = Color(0xFF0099A8);

  void _goToLogin() {
    ref.read(studentRegistrationProvider.notifier).clearSecrets();
    context.go('/login');
  }

  TextStyle _text(
    double size, {
    FontWeight weight = FontWeight.w400,
    Color color = const Color(0xFF31565C),
  }) => GoogleFonts.poppins(
    fontSize: size,
    fontWeight: weight,
    color: color,
    height: 1.5,
  );

  Widget _primaryButton(String label, VoidCallback? onPressed) => FilledButton(
    onPressed: onPressed,
    style: FilledButton.styleFrom(
      backgroundColor: _primary,
      foregroundColor: Colors.white,
      disabledBackgroundColor: const Color(0xFF8DBDC1),
      disabledForegroundColor: Colors.white,
      minimumSize: const Size.fromHeight(52),
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
    ),
    child: Text(
      label,
      textAlign: TextAlign.center,
      style: _text(16, weight: FontWeight.w600, color: Colors.white),
    ),
  );

  Widget _codeInput() => LayoutBuilder(
    builder: (context, constraints) {
      const gap = 8.0;
      final cellWidth = (constraints.maxWidth - gap * 5) / 6;
      // Un campo real conserva pegado, autocompletado, selección y lectura accesible.
      // Las casillas sólo dibujan su valor; no crean seis campos independientes.
      return AnimatedBuilder(
        animation: Listenable.merge([_code, _codeFocus]),
        builder: (context, _) {
          final value = _code.value;
          final active =
              (value.selection.isValid
                      ? value.selection.extentOffset
                      : value.text.length)
                  .clamp(0, 5);
          return Stack(
            children: [
              ExcludeSemantics(
                child: Row(
                  children: [
                    for (var index = 0; index < 6; index++) ...[
                      if (index > 0) const SizedBox(width: gap),
                      Expanded(
                        child: AnimatedContainer(
                          key: ValueKey('otp-cell-$index'),
                          duration: const Duration(milliseconds: 160),
                          padding: const EdgeInsets.symmetric(vertical: 14),
                          decoration: BoxDecoration(
                            color: Colors.white,
                            borderRadius: BorderRadius.circular(12),
                            border: Border.all(
                              color: _messageIsError && _message != null
                                  ? const Color(0xFFB7463E)
                                  : index == active
                                  ? _primary
                                  : const Color(0xFFD2DADE),
                              width: index == active ? 2 : 1,
                            ),
                          ),
                          child: Text(
                            index < value.text.length ? value.text[index] : ' ',
                            textAlign: TextAlign.center,
                            style: _text(
                              22,
                              weight: FontWeight.w600,
                              color: const Color(0xFF30434A),
                            ).copyWith(height: 1.25),
                          ),
                        ),
                      ),
                    ],
                  ],
                ),
              ),
              Positioned.fill(
                child: Semantics(
                  label: 'Código de verificación',
                  child: TextSelectionTheme(
                    data: const TextSelectionThemeData(
                      selectionColor: Colors.transparent,
                    ),
                    child: TextField(
                      controller: _code,
                      focusNode: _codeFocus,
                      enabled: !_busy,
                      keyboardType: TextInputType.number,
                      textInputAction: TextInputAction.done,
                      maxLength: 6,
                      inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                      autofillHints: const [AutofillHints.oneTimeCode],
                      autocorrect: false,
                      enableSuggestions: false,
                      showCursor: false,
                      cursorColor: Colors.transparent,
                      // Alinea la selección táctil con el centro de cada casilla.
                      style: TextStyle(
                        fontSize: 22,
                        color: Colors.transparent,
                        letterSpacing: cellWidth + gap - 13.2,
                      ),
                      decoration: InputDecoration(
                        counterText: '',
                        filled: false,
                        fillColor: Colors.transparent,
                        hoverColor: Colors.transparent,
                        focusColor: Colors.transparent,
                        constraints: const BoxConstraints(),
                        border: InputBorder.none,
                        enabledBorder: InputBorder.none,
                        focusedBorder: InputBorder.none,
                        disabledBorder: InputBorder.none,
                        isDense: true,
                        contentPadding: EdgeInsets.fromLTRB(
                          (cellWidth - 13.2) / 2,
                          14,
                          0,
                          14,
                        ),
                        semanticCounterText: 'Código de seis dígitos',
                      ),
                      onSubmitted: (_) => _confirm(),
                    ),
                  ),
                ),
              ),
            ],
          );
        },
      );
    },
  );

  Widget _content(bool compact) {
    final confirmed = _result != null || _pendingReviewToken != null;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Image.asset(
              'assets/logos/uamletras.png',
              height: 28,
              width: 136,
              fit: BoxFit.contain,
              alignment: Alignment.centerLeft,
            ),
            IconButton.outlined(
              tooltip: 'Volver a iniciar sesión',
              onPressed: _busy ? null : _goToLogin,
              style: IconButton.styleFrom(
                foregroundColor: const Color(0xFF667A80),
                side: const BorderSide(color: Color(0xFFD9E2E8)),
                minimumSize: const Size(48, 48),
              ),
              icon: const Icon(Icons.close_rounded, size: 22),
            ),
          ],
        ),
        SizedBox(height: compact ? 24 : 40),
        Center(
          child: Container(
            padding: EdgeInsets.all(compact ? 18 : 24),
            decoration: const BoxDecoration(
              color: Color(0xFFEAF8F7),
              shape: BoxShape.circle,
            ),
            child: Icon(
              Icons.mark_email_read_outlined,
              size: compact ? 42 : 56,
              color: _primary,
            ),
          ),
        ),
        const SizedBox(height: 24),
        if (widget.reviewRegistration && !confirmed)
          const RegistrationProgress(
            step: 3,
            stages: ['Identificación', 'Cuenta', 'Verificación', 'Tu perfil'],
            description:
                'Confirma tu correo para continuar con tus datos de perfil.',
          ),
        Semantics(
          header: true,
          child: Text(
            confirmed ? 'Correo confirmado' : 'Verifica tu correo',
            textAlign: TextAlign.center,
            style: _text(
              26,
              weight: FontWeight.w600,
              color: _primary,
            ).copyWith(height: 1.25),
          ),
        ),
        const SizedBox(height: 16),
        Text(
          _result != null
              ? (_result!.canApply
                    ? 'Tu correo ya está verificado. Puedes iniciar sesión y continuar con tu cuenta.'
                    : 'Tu correo ya está verificado. Tu cuenta sigue pendiente de revisión de coordinación. Podrás postular cuando se apruebe.')
              : _pendingReviewToken != null
              ? 'Ya verificamos tu correo. Recupera tus datos para continuar con la revisión de tu registro.'
              : 'Ingresa el código de seis dígitos que enviamos a tu correo.',
          textAlign: TextAlign.center,
          style: _text(14, color: const Color(0xFF46545F)),
        ),
        SizedBox(height: compact ? 28 : 36),
        if (!confirmed) ...[
          Text(
            'Código de verificación',
            style: _text(
              14,
              weight: FontWeight.w500,
              color: const Color(0xFF30434A),
            ),
          ),
          const SizedBox(height: 12),
          _codeInput(),
          const SizedBox(height: 14),
          Text(
            'Revisa también la carpeta de spam.',
            textAlign: TextAlign.center,
            style: _text(12, color: const Color(0xFF687781)),
          ),
        ],
        if (_message != null) ...[
          const SizedBox(height: 16),
          Semantics(
            liveRegion: true,
            child: Text(
              _message!,
              textAlign: TextAlign.center,
              style: _text(
                12,
                color: _messageIsError
                    ? const Color(0xFF8A1F1F)
                    : const Color(0xFF176B64),
              ),
            ),
          ),
        ],
        const SizedBox(height: 28),
        if (_result == null) ...[
          _primaryButton(
            _busy
                ? (_pendingReviewToken != null
                      ? 'Cargando tus datos…'
                      : 'Verificando…')
                : _pendingReviewToken != null
                ? 'Reintentar carga de datos'
                : 'Confirmar correo',
            _busy ? null : _confirm,
          ),
          if (_pendingReviewToken == null) ...[
            const SizedBox(height: 22),
            Text(
              '¿No recibiste el código?',
              textAlign: TextAlign.center,
              style: _text(13, color: const Color(0xFF687781)),
            ),
            TextButton(
              onPressed: _busy || _cooldown > 0 ? null : _resend,
              style: TextButton.styleFrom(
                foregroundColor: _primary,
                disabledForegroundColor: const Color(0xFF687781),
                minimumSize: const Size(48, 48),
              ),
              child: Text(
                _cooldown > 0 ? 'Reenviar en $_cooldown s' : 'Reenviar código',
                textAlign: TextAlign.center,
                style: _text(
                  14,
                  weight: FontWeight.w500,
                  color: _busy || _cooldown > 0
                      ? const Color(0xFF687781)
                      : _primary,
                ),
              ),
            ),
          ],
          const SizedBox(height: 10),
          TextButton(
            onPressed: _busy ? null : _goToLogin,
            child: Text(
              'Volver a iniciar sesión',
              textAlign: TextAlign.center,
              style: _text(13, weight: FontWeight.w500, color: _primary),
            ),
          ),
        ] else
          _primaryButton('Ir a iniciar sesión', _goToLogin),
        const SizedBox(height: 28),
        const ExcludeSemantics(
          child: Icon(
            Icons.lock_outline_rounded,
            size: 21,
            color: Color(0xFF7A858D),
          ),
        ),
        const SizedBox(height: 8),
        Text(
          widget.reviewRegistration
              ? 'Tus datos se mostrarán después de confirmar tu correo.'
              : 'El código nos permite confirmar que este correo te pertenece.',
          textAlign: TextAlign.center,
          style: _text(11, color: const Color(0xFF687781)),
        ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    if (kIsWeb) {
      final confirmed = _result != null || _pendingReviewToken != null;
      return V2StudentEmailVerificationView(
        reviewRegistration: widget.reviewRegistration,
        confirmed: confirmed,
        canApply: _result?.canApply ?? false,
        pendingReviewToken: _pendingReviewToken,
        busy: _busy,
        cooldown: _cooldown,
        message: _message,
        messageIsError: _messageIsError,
        codeInput: _codeInput(),
        onConfirm: _confirm,
        onResend: _resend,
        onGoLogin: _goToLogin,
        onLogoTap: () => context.go('/welcome'),
      );
    }

    return Scaffold(
      backgroundColor: Colors.white,
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 520),
            child: LayoutBuilder(
              builder: (context, constraints) => Stack(
              children: [
                Positioned(
                  top: -128,
                  right: -128,
                  child: ExcludeSemantics(
                    child: IgnorePointer(
                      child: Container(
                        width: 280,
                        height: 280,
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          border: Border.all(
                            color: const Color(0xFFEFF9F8),
                            width: 26,
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
                SingleChildScrollView(
                  keyboardDismissBehavior:
                      ScrollViewKeyboardDismissBehavior.onDrag,
                  padding: const EdgeInsets.fromLTRB(24, 20, 24, 28),
                  child: _content(constraints.maxHeight < 700),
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
