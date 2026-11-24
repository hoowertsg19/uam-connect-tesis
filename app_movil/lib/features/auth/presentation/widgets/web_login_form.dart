import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/layout/app_breakpoints.dart';
import '../../../../core/motion.dart';
import '../../../../core/theme/app_adaptive_theme.dart';
import '../../../../core/theme/app_adaptive_tokens.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_text_styles.dart';
import '../../../../core/widgets/app_adaptive_controls.dart';
import '../../data/participant_login.dart';
import 'auth_workspace.dart';

class WebLoginForm extends StatefulWidget {
  const WebLoginForm({
    super.key,
    required this.track,
    required this.email,
    required this.password,
    required this.busy,
    required this.error,
    required this.onSubmit,
    required this.onBack,
    required this.onRecovery,
    required this.onRegister,
    this.useCif = false,
    this.onSwitchIdentifier,
  });

  final AuthTrack track;
  final TextEditingController email;
  final TextEditingController password;
  final bool busy;
  final String? error;
  final VoidCallback onSubmit;
  final VoidCallback onBack;
  final VoidCallback onRecovery;
  final VoidCallback onRegister;
  final bool useCif;
  final VoidCallback? onSwitchIdentifier;

  @override
  State<WebLoginForm> createState() => _WebLoginFormState();
}

class _WebLoginFormState extends State<WebLoginForm> {
  final _form = GlobalKey<FormState>();
  final _formContainerKey = GlobalKey();
  final _emailFocus = FocusNode();
  final _passwordFocus = FocusNode();
  bool _obscure = true;

  bool get _usesCif => widget.track == AuthTrack.participant && widget.useCif;

  String? _identifierError(String? value) {
    final identifier = (value ?? '').trim();
    if (_usesCif) return participantCifError(identifier);
    return identifier.isEmpty ? 'Ingresa tu correo electrónico.' : null;
  }

  void _submit() {
    if (widget.busy) return;
    if (_form.currentState!.validate()) {
      widget.onSubmit();
      return;
    }
    if (_identifierError(widget.email.text) != null) {
      _emailFocus.requestFocus();
    } else {
      _passwordFocus.requestFocus();
    }
  }

  void _navigateTrack(String target) {
    if (widget.busy) return;
    final router = GoRouter.maybeOf(context);
    if (router != null) {
      router.go(target);
      return;
    }
    widget.onBack();
  }

  @override
  void dispose() {
    _emailFocus.dispose();
    _passwordFocus.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final company = widget.track == AuthTrack.company;
    return LayoutBuilder(
      builder: (context, constraints) {
        final width = AppWidth.fromWidth(constraints.maxWidth);
        final compact = width == AppWidth.compact;
        final textLarge = MediaQuery.textScalerOf(context).scale(16) > 24;
        final horizontal = compact ? 16.0 : 32.0;
        final available = math.max(240.0, constraints.maxWidth - horizontal * 2);
        final splitAvailable = math.min(1184.0, available);
        final nominalGap = width == AppWidth.wide ? 56.0 : 36.0;
        const minIdentityWidth = 360.0;
        const minSplitFormWidth = 380.0;
        final split =
            width.index >= AppWidth.expanded.index &&
            !textLarge &&
            splitAvailable >=
                minIdentityWidth + nominalGap + minSplitFormWidth;
        final gap = split ? nominalGap : 24.0;
        final formWidth = split
            ? math
                  .min(432.0, splitAvailable - minIdentityWidth - gap)
                  .toDouble()
            : math.min(480.0, available).toDouble();
        final identityWidth = split
            ? math
                  .min(
                    580.0,
                    math.max(
                      minIdentityWidth,
                      splitAvailable - formWidth - gap,
                    ),
                  )
                  .toDouble()
            : formWidth;

        return Theme(
          data: AppAdaptiveTheme.data(
            width,
            reducedMotion: AppMotion.reduced(context),
          ),
          child: Scaffold(
            backgroundColor: AppColors.surface,
            body: SafeArea(
              child: Column(
                children: [
                  V2PublicTopbar(
                    activeTrack: company
                        ? V2PublicTrack.company
                        : V2PublicTrack.participant,
                    compactActionLabel: 'Cambiar',
                    onCompactActionTap: widget.busy ? null : widget.onBack,
                    onLogoTap: widget.busy
                        ? null
                        : () => _navigateTrack('/role-selection'),
                    onParticipantTap: () {
                      if (company) _navigateTrack('/login');
                    },
                    onCompanyTap: () {
                      if (!company) _navigateTrack('/company-login');
                    },
                    onLoginTap: widget.busy ? null : _emailFocus.requestFocus,
                  ),
                  Expanded(
                    child: LayoutBuilder(
                      builder: (context, viewport) => SingleChildScrollView(
                        child: ConstrainedBox(
                          constraints: BoxConstraints(
                            minHeight: viewport.maxHeight,
                          ),
                          child: Column(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              Padding(
                                padding: EdgeInsets.symmetric(
                                  horizontal: horizontal,
                                  vertical: compact ? 20 : 36,
                                ),
                                child: Center(
                                  child: ConstrainedBox(
                                    constraints: const BoxConstraints(
                                      maxWidth: 1184,
                                    ),
                                    child: Flex(
                                      direction: split
                                          ? Axis.horizontal
                                          : Axis.vertical,
                                      mainAxisAlignment:
                                          MainAxisAlignment.center,
                                      crossAxisAlignment:
                                          CrossAxisAlignment.center,
                                      mainAxisSize: MainAxisSize.min,
                                      children: [
                                        SizedBox(
                                          width: identityWidth,
                                          child: V2AuthIdentityPanel(
                                            track: widget.track,
                                            compactBanner: compact,
                                          ),
                                        ),
                                        SizedBox(
                                          width: split ? gap : 0,
                                          height: split ? 0 : 24,
                                        ),
                                        KeyedSubtree(
                                          key: _formContainerKey,
                                          child: SizedBox(
                                            width: formWidth,
                                            child: _buildForm(
                                              context,
                                              company: company,
                                              compact: compact,
                                            ),
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                ),
                              ),
                              const V2InstitutionalFooter(),
                            ],
                          ),
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        );
      },
    );
  }

  Widget _buildForm(
    BuildContext context, {
    required bool company,
    required bool compact,
  }) {
    final text = Theme.of(context).textTheme;
    return CallbackShortcuts(
      bindings: {
        const SingleActivator(LogicalKeyboardKey.escape): () {
          if (_emailFocus.hasFocus || _passwordFocus.hasFocus) {
            FocusManager.instance.primaryFocus?.unfocus();
          }
        },
      },
      child: AutofillGroup(
        onDisposeAction: AutofillContextAction.cancel,
        child: Form(
          key: _form,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                company ? 'ESPACIO EMPRESA' : 'ESTUDIANTES Y EGRESADOS',
                style: AppTextStyles.poppins(
                  size: 12,
                  weight: FontWeight.w600,
                  color: AppAdaptiveTokens.v2Action,
                  letterSpacing: 0.7,
                ),
              ),
              const SizedBox(height: AppAdaptiveTokens.sm),
              Semantics(
                header: true,
                child: Text(
                  'Te damos la bienvenida',
                  style: AppTextStyles.poppins(
                    size: 24,
                    weight: FontWeight.w600,
                    color: AppAdaptiveTokens.v2Ink,
                    height: 1.2,
                  ),
                ),
              ),
              const SizedBox(height: AppAdaptiveTokens.xs),
              Text(
                company
                    ? 'Ingresa a tu espacio de gestión empresarial.'
                    : 'Ingresa y continúa construyendo tu futuro.',
                style: AppTextStyles.poppins(
                  size: 14,
                  color: AppAdaptiveTokens.v2Muted,
                  height: 1.45,
                ),
              ),
              const SizedBox(height: AppAdaptiveTokens.xl),
              AppFormField(
                key: ValueKey(_usesCif),
                label: _usesCif ? 'CIF' : 'Correo electrónico',
                hint: _usesCif
                    ? 'Tu CIF de ocho dígitos'
                    : company
                    ? 'Correo de tu empresa'
                    : 'Tu correo electrónico',
                controller: widget.email,
                focusNode: _emailFocus,
                keyboardType: _usesCif
                    ? TextInputType.number
                    : TextInputType.emailAddress,
                autofillHints: const [AutofillHints.username],
                textInputAction: TextInputAction.next,
                onSubmitted: (_) => _passwordFocus.requestFocus(),
                validator: _identifierError,
              ),
              if (!company && widget.onSwitchIdentifier != null)
                Align(
                  alignment: AlignmentDirectional.centerStart,
                  child: TextButton(
                    onPressed: widget.busy
                        ? null
                        : () {
                            widget.onSwitchIdentifier?.call();
                            WidgetsBinding.instance.addPostFrameCallback((_) {
                              if (mounted) _emailFocus.requestFocus();
                            });
                          },
                    child: Text(
                      _usesCif ? 'Usar correo electrónico' : 'Usar CIF',
                    ),
                  ),
                ),
              const SizedBox(height: AppAdaptiveTokens.lg),
              AppFormField(
                label: 'Contraseña',
                hint: 'Ingresa tu contraseña',
                controller: widget.password,
                focusNode: _passwordFocus,
                keyboardType: TextInputType.visiblePassword,
                autofillHints: const [AutofillHints.password],
                obscureText: _obscure,
                textInputAction: TextInputAction.done,
                onSubmitted: (_) => _submit(),
                validator: (value) =>
                    (value ?? '').isEmpty ? 'Ingresa tu contraseña.' : null,
                suffixIcon: IconButton(
                  tooltip: _obscure
                      ? 'Mostrar contraseña'
                      : 'Ocultar contraseña',
                  onPressed: () => setState(() => _obscure = !_obscure),
                  icon: Icon(
                    _obscure
                        ? Icons.visibility_outlined
                        : Icons.visibility_off_outlined,
                    color: AppAdaptiveTokens.v2Muted,
                  ),
                ),
              ),
              const SizedBox(height: AppAdaptiveTokens.xs),
              Align(
                alignment: AlignmentDirectional.centerEnd,
                child: TextButton(
                  onPressed: widget.busy ? null : widget.onRecovery,
                  child: const Text('¿Olvidaste tu contraseña?'),
                ),
              ),
              if (widget.error case final message?) ...[
                const SizedBox(height: AppAdaptiveTokens.sm),
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 12,
                    vertical: 10,
                  ),
                  decoration: BoxDecoration(
                    color: AppColors.errorSoft,
                    borderRadius: BorderRadius.circular(8),
                    border: Border.all(
                      color: AppAdaptiveTokens.errorText.withValues(
                        alpha: 0.35,
                      ),
                    ),
                  ),
                  child: Semantics(
                    liveRegion: true,
                    child: Text(
                      message,
                      style: text.bodyMedium?.copyWith(
                        fontSize: 13,
                        color: AppAdaptiveTokens.errorText,
                      ),
                    ),
                  ),
                ),
              ],
              const SizedBox(height: AppAdaptiveTokens.lg),
              SizedBox(
                width: double.infinity,
                child: AppActionButton(
                  label: 'Iniciar sesión',
                  loading: widget.busy,
                  onPressed: _submit,
                ),
              ),
              const SizedBox(height: AppAdaptiveTokens.md),
              Center(
                child: TextButton(
                  onPressed: widget.busy ? null : widget.onRegister,
                  child: Text(
                    company
                        ? '¿Tu empresa aún no es parte? Solicita el registro.'
                        : '¿Aún no tienes cuenta? Regístrate.',
                    textAlign: TextAlign.center,
                  ),
                ),
              ),
              Center(
                child: TextButton.icon(
                  onPressed: widget.busy ? null : widget.onBack,
                  icon: const Icon(Icons.arrow_back_rounded, size: 16),
                  label: const Text('Cambiar tipo de cuenta'),
                  style: TextButton.styleFrom(
                    foregroundColor: AppAdaptiveTokens.v2Muted,
                  ),
                ),
              ),
              if (compact) ...[
                const SizedBox(height: AppAdaptiveTokens.md),
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 12,
                    vertical: 10,
                  ),
                  decoration: BoxDecoration(
                    color: AppAdaptiveTokens.v2SurfaceSoft,
                    borderRadius: BorderRadius.circular(8),
                    border: Border.all(color: AppAdaptiveTokens.v2Line),
                  ),
                  child: Row(
                    children: [
                      const Icon(
                        Icons.lock_outline_rounded,
                        size: 16,
                        color: AppAdaptiveTokens.v2Action,
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          'Tu sesión web es privada e independiente en cada pestaña.',
                          style: AppTextStyles.poppins(
                            size: 11.5,
                            color: AppAdaptiveTokens.v2Muted,
                            height: 1.35,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
