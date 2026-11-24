import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../../../core/theme/app_adaptive_tokens.dart';
import '../../../../core/theme/app_text_styles.dart';
import '../../../../core/widgets/app_adaptive_controls.dart';
import '../../domain/registration_validation.dart';
import 'v2_auth_shells.dart';

List<V2AuthStepItem> _recoverySteps(int activeStep) => [
  V2AuthStepItem(
    title: 'Correo registrado',
    detail: 'Solicita el código temporal',
    status: activeStep > 1 ? V2StepStatus.done : V2StepStatus.active,
  ),
  V2AuthStepItem(
    title: 'Código OTP',
    detail: 'Valida el código de 6 dígitos',
    status: activeStep > 2
        ? V2StepStatus.done
        : activeStep == 2
        ? V2StepStatus.active
        : V2StepStatus.upcoming,
  ),
  V2AuthStepItem(
    title: 'Nueva contraseña',
    detail: 'Actualiza tu clave de acceso',
    status: activeStep > 3
        ? V2StepStatus.done
        : activeStep == 3
        ? V2StepStatus.active
        : V2StepStatus.upcoming,
  ),
];

/// Vista Web V2 para solicitud de código OTP (`AUTH-02` / empresa).
class V2ForgotPasswordView extends StatelessWidget {
  const V2ForgotPasswordView({
    super.key,
    required this.participant,
    required this.fromSettings,
    required this.formKey,
    required this.emailController,
    required this.emailFocusNode,
    required this.isLoading,
    required this.inlineError,
    required this.onSend,
    required this.onBack,
    required this.onLogoTap,
  });

  final bool participant;
  final bool fromSettings;
  final GlobalKey<FormState> formKey;
  final TextEditingController emailController;
  final FocusNode emailFocusNode;
  final bool isLoading;
  final String? inlineError;
  final VoidCallback onSend;
  final VoidCallback onBack;
  final VoidCallback onLogoTap;

  @override
  Widget build(BuildContext context) {
    final track = participant
        ? V2PublicTrack.participant
        : V2PublicTrack.company;

    return V2SecurityCardLayout(
      activeTrack: track,
      icon: Icons.lock_reset_rounded,
      eyebrow: participant
          ? 'PARTICIPANTE / RECUPERACIÓN'
          : 'EMPRESA / RECUPERACIÓN',
      title: 'Recuperar acceso',
      subtitle: participant
          ? 'Ingresa tu correo registrado y te enviaremos un código de 6 dígitos.'
          : 'Ingresa el correo registrado de tu empresa y te enviaremos un código de 6 dígitos.',
      steps: _recoverySteps(1),
      onLogoTap: onLogoTap,
      compactActionLabel: fromSettings ? 'Ajustes' : 'Volver',
      onCompactActionTap: onBack,
      banner: inlineError == null
          ? null
          : V2InlineBanner(kind: V2BannerKind.error, message: inlineError!),
      body: Form(
        key: formKey,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            AppFormField(
              label: participant
                  ? 'Correo registrado'
                  : 'Correo de la empresa',
              hint: participant
                  ? 'nombre@correo.com'
                  : 'empresa@ejemplo.com',
              help:
                  'Si existe una cuenta asociada, recibirás un código temporal de 6 dígitos.',
              controller: emailController,
              focusNode: emailFocusNode,
              keyboardType: TextInputType.emailAddress,
              autofillHints: const [AutofillHints.email],
              textInputAction: TextInputAction.done,
              onSubmitted: (_) => onSend(),
              validator: (value) {
                final val = value?.trim() ?? '';
                if (val.isEmpty) return 'El correo es requerido.';
                if (!isValidRegistrationEmail(val)) {
                  return 'Ingresa un correo válido.';
                }
                return null;
              },
            ),
            const SizedBox(height: 20),
            AppActionButton(
              label: 'Enviar código',
              loading: isLoading,
              loadingLabel: 'Enviando código…',
              icon: Icons.mark_email_read_outlined,
              onPressed: isLoading ? null : onSend,
            ),
            const SizedBox(height: 10),
            AppActionButton(
              label: 'Volver',
              secondary: true,
              icon: Icons.arrow_back_rounded,
              onPressed: isLoading ? null : onBack,
            ),
          ],
        ),
      ),
    );
  }
}

/// Vista Web V2 para verificación OTP de recuperación (`AUTH-02` / empresa).
class V2OtpVerifyView extends StatelessWidget {
  const V2OtpVerifyView({
    super.key,
    required this.participant,
    required this.maskedEmail,
    required this.codeController,
    required this.focusNode,
    required this.isVerifying,
    required this.isResending,
    required this.isComplete,
    required this.secondsLeft,
    required this.timerDisplay,
    required this.errorMessage,
    required this.resendNotice,
    required this.onCodeChanged,
    required this.onVerify,
    required this.onResend,
    required this.onBack,
    required this.onLogoTap,
  });

  final bool participant;
  final String maskedEmail;
  final TextEditingController codeController;
  final FocusNode focusNode;
  final bool isVerifying;
  final bool isResending;
  final bool isComplete;
  final int secondsLeft;
  final String timerDisplay;
  final String? errorMessage;
  final String? resendNotice;
  final VoidCallback onCodeChanged;
  final VoidCallback onVerify;
  final VoidCallback onResend;
  final VoidCallback onBack;
  final VoidCallback onLogoTap;

  @override
  Widget build(BuildContext context) {
    final track = participant
        ? V2PublicTrack.participant
        : V2PublicTrack.company;
    final banner = errorMessage != null
        ? V2InlineBanner(kind: V2BannerKind.error, message: errorMessage!)
        : resendNotice != null
        ? V2InlineBanner(kind: V2BannerKind.success, message: resendNotice!)
        : null;

    return V2SecurityCardLayout(
      activeTrack: track,
      icon: Icons.verified_user_outlined,
      eyebrow: 'VERIFICACIÓN OTP',
      title: 'Código de verificación',
      subtitle:
          'Enviamos un código de 6 dígitos a $maskedEmail para confirmar tu identidad.',
      steps: _recoverySteps(2),
      onLogoTap: onLogoTap,
      compactActionLabel: 'Atrás',
      onCompactActionTap: onBack,
      banner: banner,
      body: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          TextField(
            controller: codeController,
            focusNode: focusNode,
            enabled: !isVerifying,
            keyboardType: TextInputType.number,
            autofillHints: const [AutofillHints.oneTimeCode],
            textInputAction: TextInputAction.done,
            inputFormatters: [
              FilteringTextInputFormatter.digitsOnly,
              LengthLimitingTextInputFormatter(6),
            ],
            style: AppTextStyles.poppins(
              size: 18,
              weight: FontWeight.w600,
              color: AppAdaptiveTokens.v2HeadingInk,
            ),
            decoration: const InputDecoration(
              labelText: 'Código de verificación',
              floatingLabelBehavior: FloatingLabelBehavior.always,
              hintText: '6 dígitos',
            ),
            onChanged: (_) => onCodeChanged(),
            onSubmitted: (_) {
              if (secondsLeft > 0) onVerify();
            },
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              const Icon(
                Icons.timer_outlined,
                size: 16,
                color: AppAdaptiveTokens.v2Muted,
              ),
              const SizedBox(width: 6),
              Expanded(
                child: Text(
                  'El código expira en $timerDisplay',
                  style: AppTextStyles.poppins(
                    size: 13,
                    color: AppAdaptiveTokens.v2SecondaryText,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 20),
          AppActionButton(
            label: 'Verificar código',
            loading: isVerifying,
            loadingLabel: 'Verificando…',
            icon: Icons.check_circle_outline_rounded,
            onPressed: (isVerifying || !isComplete || secondsLeft == 0)
                ? null
                : onVerify,
          ),
          const SizedBox(height: 12),
          Center(
            child: secondsLeft > 0
                ? Text(
                    'Puedes reenviar en $timerDisplay',
                    style: AppTextStyles.poppins(
                      size: 13,
                      color: AppAdaptiveTokens.v2Muted,
                    ),
                  )
                : TextButton(
                    onPressed: isResending ? null : onResend,
                    child: Text(
                      isResending
                          ? 'Reenviando código…'
                          : '¿No recibiste el código? Reenviar',
                      style: AppTextStyles.poppins(
                        size: 13.5,
                        weight: FontWeight.w600,
                        color: AppAdaptiveTokens.v2ActionContrast,
                      ),
                    ),
                  ),
          ),
          const SizedBox(height: 6),
          AppActionButton(
            label: 'Volver',
            secondary: true,
            icon: Icons.arrow_back_rounded,
            onPressed: isVerifying ? null : onBack,
          ),
        ],
      ),
    );
  }
}

/// Vista Web V2 de creación de nueva contraseña tras OTP (`AUTH-02` / empresa).
class V2ResetPasswordView extends StatelessWidget {
  const V2ResetPasswordView({
    super.key,
    required this.participant,
    required this.formKey,
    required this.newPasswordController,
    required this.confirmPasswordController,
    required this.obscureNew,
    required this.obscureConfirm,
    required this.autoValidate,
    required this.isSubmitting,
    required this.hasMinLength,
    required this.hasUppercase,
    required this.hasNumber,
    required this.hasSymbol,
    required this.strengthScore,
    required this.strengthText,
    required this.strengthColor,
    required this.inlineError,
    required this.onNewPasswordChanged,
    required this.onToggleNew,
    required this.onToggleConfirm,
    required this.onSubmit,
    required this.onBack,
    required this.onLogoTap,
  });

  final bool participant;
  final GlobalKey<FormState> formKey;
  final TextEditingController newPasswordController;
  final TextEditingController confirmPasswordController;
  final bool obscureNew;
  final bool obscureConfirm;
  final bool autoValidate;
  final bool isSubmitting;
  final bool hasMinLength;
  final bool hasUppercase;
  final bool hasNumber;
  final bool hasSymbol;
  final int strengthScore;
  final String strengthText;
  final Color strengthColor;
  final String? inlineError;
  final VoidCallback onNewPasswordChanged;
  final VoidCallback onToggleNew;
  final VoidCallback onToggleConfirm;
  final VoidCallback onSubmit;
  final VoidCallback onBack;
  final VoidCallback onLogoTap;

  @override
  Widget build(BuildContext context) {
    final track = participant
        ? V2PublicTrack.participant
        : V2PublicTrack.company;

    return V2SecurityCardLayout(
      activeTrack: track,
      icon: Icons.key_rounded,
      eyebrow: 'PRIVACY FIRST · NUEVA CLAVE',
      title: 'Nueva Contraseña',
      subtitle: participant
          ? 'Crea una contraseña fuerte para proteger tu cuenta institucional.'
          : 'Crea una contraseña fuerte para proteger tu cuenta de empresa.',
      steps: _recoverySteps(3),
      onLogoTap: onLogoTap,
      compactActionLabel: 'Cancelar',
      onCompactActionTap: onBack,
      banner: inlineError == null
          ? null
          : V2InlineBanner(kind: V2BannerKind.error, message: inlineError!),
      body: Form(
        key: formKey,
        autovalidateMode: autoValidate
            ? AutovalidateMode.onUserInteraction
            : AutovalidateMode.disabled,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            AppFormField(
              label: 'Nueva Contraseña',
              hint: 'Mínimo 8 caracteres',
              controller: newPasswordController,
              obscureText: obscureNew,
              autofillHints: const [AutofillHints.newPassword],
              textInputAction: TextInputAction.next,
              onChanged: (_) => onNewPasswordChanged(),
              suffixIcon: IconButton(
                onPressed: onToggleNew,
                tooltip: obscureNew
                    ? 'Mostrar contraseña'
                    : 'Ocultar contraseña',
                icon: Icon(
                  obscureNew
                      ? Icons.visibility_off_outlined
                      : Icons.visibility_outlined,
                ),
              ),
              validator: (value) {
                final text = value?.trim() ?? '';
                if (text.isEmpty) return 'La nueva contraseña es obligatoria.';
                if (text.length < 8) return 'Debe tener al menos 8 caracteres.';
                return null;
              },
            ),
            const SizedBox(height: 12),
            _StrengthMeter(
              score: strengthScore,
              text: strengthText,
              color: strengthColor,
            ),
            const SizedBox(height: 16),
            AppFormField(
              label: 'Confirmar Contraseña',
              hint: 'Repite la contraseña',
              controller: confirmPasswordController,
              obscureText: obscureConfirm,
              autofillHints: const [AutofillHints.newPassword],
              textInputAction: TextInputAction.done,
              onSubmitted: (_) => onSubmit(),
              suffixIcon: IconButton(
                onPressed: onToggleConfirm,
                tooltip: obscureConfirm
                    ? 'Mostrar contraseña'
                    : 'Ocultar contraseña',
                icon: Icon(
                  obscureConfirm
                      ? Icons.visibility_off_outlined
                      : Icons.visibility_outlined,
                ),
              ),
              validator: (value) {
                final text = value?.trim() ?? '';
                if (text.isEmpty) return 'Debes confirmar la contraseña.';
                if (text != newPasswordController.text.trim()) {
                  return 'Las contraseñas no coinciden.';
                }
                return null;
              },
            ),
            const SizedBox(height: 16),
            _PasswordRequirementsCard(
              hasMinLength: hasMinLength,
              hasNumber: hasNumber,
              hasUppercase: hasUppercase,
              hasSymbol: hasSymbol,
            ),
            const SizedBox(height: 20),
            AppActionButton(
              label: 'Establecer Contraseña',
              loading: isSubmitting,
              loadingLabel: 'Actualizando...',
              icon: Icons.lock_reset_rounded,
              onPressed: isSubmitting ? null : onSubmit,
            ),
          ],
        ),
      ),
    );
  }
}

class _StrengthMeter extends StatelessWidget {
  const _StrengthMeter({
    required this.score,
    required this.text,
    required this.color,
  });

  final int score;
  final String text;
  final Color color;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      Row(
        children: [
          for (final threshold in [1, 2, 4]) ...[
            Expanded(
              child: Container(
                height: 6,
                decoration: BoxDecoration(
                  color: score >= threshold ? color : const Color(0xFFD1D5DB),
                  borderRadius: BorderRadius.circular(999),
                ),
              ),
            ),
            if (threshold != 4) const SizedBox(width: 6),
          ],
        ],
      ),
      const SizedBox(height: 6),
      Text(
        text,
        style: AppTextStyles.poppins(
          size: 13,
          weight: FontWeight.w600,
          color: color,
        ),
      ),
    ],
  );
}

class _PasswordRequirementsCard extends StatelessWidget {
  const _PasswordRequirementsCard({
    required this.hasMinLength,
    required this.hasNumber,
    required this.hasUppercase,
    required this.hasSymbol,
  });

  final bool hasMinLength;
  final bool hasNumber;
  final bool hasUppercase;
  final bool hasSymbol;

  @override
  Widget build(BuildContext context) {
    final rows = [
      (hasMinLength, 'Mínimo 8 caracteres'),
      (hasNumber, 'Al menos un número'),
      (hasUppercase, 'Una letra mayúscula'),
      (hasSymbol, 'Un símbolo especial'),
    ];

    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppAdaptiveTokens.v2Tint,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: const Color(0xFFBAE6E8)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'REQUERIMIENTOS',
            style: AppTextStyles.poppins(
              size: 12,
              weight: FontWeight.w700,
              color: AppAdaptiveTokens.v2ActionContrast,
            ),
          ),
          const SizedBox(height: 8),
          for (final (ok, label) in rows)
            Padding(
              padding: const EdgeInsets.only(bottom: 6),
              child: Row(
                children: [
                  Icon(
                    ok ? Icons.check_circle : Icons.radio_button_unchecked,
                    size: 16,
                    color: ok
                        ? AppAdaptiveTokens.v2ActionContrast
                        : AppAdaptiveTokens.v2Muted,
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      label,
                      style: AppTextStyles.poppins(
                        size: 13.5,
                        weight: FontWeight.w500,
                        color: ok
                            ? AppAdaptiveTokens.v2ActionContrast
                            : AppAdaptiveTokens.v2SecondaryText,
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

/// Vista Web V2 de éxito al actualizar contraseña (`AUTH-02` / empresa).
class V2SecuritySuccessView extends StatelessWidget {
  const V2SecuritySuccessView({
    super.key,
    required this.fromRecovery,
    required this.participant,
    required this.onContinue,
    required this.onLogoTap,
  });

  final bool fromRecovery;
  final bool participant;
  final VoidCallback onContinue;
  final VoidCallback onLogoTap;

  @override
  Widget build(BuildContext context) {
    final track = participant
        ? V2PublicTrack.participant
        : V2PublicTrack.company;

    return V2SecurityCardLayout(
      activeTrack: track,
      successTone: true,
      icon: Icons.security_rounded,
      eyebrow: 'CUENTA SEGURA',
      title: '¡Contraseña Actualizada!',
      subtitle: fromRecovery
          ? 'Tu contraseña ha sido restablecida con éxito. Ya puedes iniciar sesión con tu nueva contraseña.'
          : 'Tu acceso ha sido restablecido con éxito. Ahora puedes volver a gestionar tus procesos de reclutamiento.',
      onLogoTap: onLogoTap,
      banner: const V2InlineBanner(
        kind: V2BannerKind.success,
        message: 'Las credenciales anteriores dejaron de ser válidas.',
      ),
      body: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          AppActionButton(
            label: fromRecovery
                ? 'Volver al Inicio de Sesión'
                : 'Volver al Inicio',
            icon: fromRecovery ? Icons.login_rounded : Icons.home_rounded,
            onPressed: onContinue,
          ),
        ],
      ),
    );
  }
}

/// Vista Web V2 para cambio obligatorio de contraseña empresarial (`AUTH-03`).
class V2ForcePasswordView extends StatelessWidget {
  const V2ForcePasswordView({
    super.key,
    required this.formKey,
    required this.newPasswordController,
    required this.confirmPasswordController,
    required this.obscureNewPassword,
    required this.obscureConfirmPassword,
    required this.autoValidate,
    required this.isSubmitting,
    required this.passwordRegex,
    required this.inlineError,
    required this.onToggleNewPassword,
    required this.onToggleConfirmPassword,
    required this.onConfirm,
    required this.onBackToLogin,
    required this.onLogoTap,
  });

  final GlobalKey<FormState> formKey;
  final TextEditingController newPasswordController;
  final TextEditingController confirmPasswordController;
  final bool obscureNewPassword;
  final bool obscureConfirmPassword;
  final bool autoValidate;
  final bool isSubmitting;
  final RegExp passwordRegex;
  final String? inlineError;
  final VoidCallback onToggleNewPassword;
  final VoidCallback onToggleConfirmPassword;
  final VoidCallback onConfirm;
  final VoidCallback onBackToLogin;
  final VoidCallback onLogoTap;

  @override
  Widget build(BuildContext context) => V2SecurityCardLayout(
    activeTrack: V2PublicTrack.company,
    icon: Icons.password_rounded,
    eyebrow: 'PRIMER ACCESO EMPRESARIAL',
    title: 'Cambio de Contraseña Obligatorio',
    subtitle:
        'Para garantizar la seguridad de su cuenta empresarial, por favor establezca una nueva clave de acceso.',
    onLogoTap: onLogoTap,
    compactActionLabel: 'Acceso empresa',
    onCompactActionTap: onBackToLogin,
    banner: inlineError == null
        ? null
        : V2InlineBanner(kind: V2BannerKind.error, message: inlineError!),
    body: Form(
      key: formKey,
      autovalidateMode: autoValidate
          ? AutovalidateMode.onUserInteraction
          : AutovalidateMode.disabled,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          AppFormField(
            label: 'NUEVA CONTRASEÑA',
            hint: 'Ingrese su nueva clave',
            controller: newPasswordController,
            obscureText: obscureNewPassword,
            autofillHints: const [AutofillHints.newPassword],
            textInputAction: TextInputAction.next,
            suffixIcon: IconButton(
              onPressed: onToggleNewPassword,
              tooltip: obscureNewPassword
                  ? 'Mostrar contraseña'
                  : 'Ocultar contraseña',
              icon: Icon(
                obscureNewPassword
                    ? Icons.visibility_off_outlined
                    : Icons.visibility_outlined,
              ),
            ),
            validator: (value) {
              final password = value?.trim() ?? '';
              if (password.isEmpty) return 'La nueva contraseña es obligatoria';
              if (!passwordRegex.hasMatch(password)) {
                return 'Debe tener al menos 8 caracteres, una mayúscula, un número y un símbolo';
              }
              return null;
            },
          ),
          const SizedBox(height: 16),
          AppFormField(
            label: 'CONFIRMAR CONTRASEÑA',
            hint: 'Repita la nueva clave',
            controller: confirmPasswordController,
            obscureText: obscureConfirmPassword,
            autofillHints: const [AutofillHints.newPassword],
            textInputAction: TextInputAction.done,
            onSubmitted: (_) => onConfirm(),
            suffixIcon: IconButton(
              onPressed: onToggleConfirmPassword,
              tooltip: obscureConfirmPassword
                  ? 'Mostrar contraseña'
                  : 'Ocultar contraseña',
              icon: Icon(
                obscureConfirmPassword
                    ? Icons.visibility_off_outlined
                    : Icons.visibility_outlined,
              ),
            ),
            validator: (value) {
              final confirmPassword = value?.trim() ?? '';
              if (confirmPassword.isEmpty) return 'Confirme la nueva contraseña';
              if (confirmPassword != newPasswordController.text.trim()) {
                return 'Las contraseñas no coinciden';
              }
              return null;
            },
          ),
          const SizedBox(height: 16),
          const V2InlineBanner(
            kind: V2BannerKind.info,
            message:
                'Su nueva contraseña debe incluir al menos 8 caracteres, una mayúscula, un número y un símbolo.',
          ),
          const SizedBox(height: 20),
          AppActionButton(
            label: 'Confirmar Nueva Contraseña',
            loading: isSubmitting,
            icon: Icons.lock_reset_rounded,
            onPressed: isSubmitting ? null : onConfirm,
          ),
        ],
      ),
    ),
  );
}
