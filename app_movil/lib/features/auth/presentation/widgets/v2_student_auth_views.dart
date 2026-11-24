import 'package:flutter/material.dart';

import '../../../../core/theme/app_adaptive_tokens.dart';
import '../../../../core/theme/app_text_styles.dart';
import '../../../../core/widgets/app_adaptive_controls.dart';
import '../../domain/registration_validation.dart';
import 'v2_auth_shells.dart';
import 'v2_brand_assets.dart';

List<V2AuthStepItem> _participantFlowSteps(int activeStep) {
  const labels = <String>[
    'Identificación',
    'Cuenta',
    'Verificación',
    'Tu perfil',
  ];
  return [
    for (var i = 0; i < labels.length; i++)
      V2AuthStepItem(
        title: labels[i],
        status: i + 1 < activeStep
            ? V2StepStatus.done
            : i + 1 == activeStep
            ? V2StepStatus.active
            : V2StepStatus.upcoming,
      ),
  ];
}

/// Vista Web V2 para paso 1 de registro participante (`AUTH-04` `/register-cif`).
class V2StudentRegisterCifView extends StatelessWidget {
  const V2StudentRegisterCifView({
    super.key,
    required this.formKey,
    required this.cifController,
    required this.validator,
    required this.checking,
    required this.checkError,
    required this.mayRequestAlumniReview,
    required this.onContinue,
    required this.onAlumniReview,
    required this.onClose,
    required this.onLogoTap,
  });

  final GlobalKey<FormState> formKey;
  final TextEditingController cifController;
  final String? Function(String?) validator;
  final bool checking;
  final String? checkError;
  final bool mayRequestAlumniReview;
  final VoidCallback onContinue;
  final VoidCallback onAlumniReview;
  final VoidCallback onClose;
  final VoidCallback onLogoTap;

  @override
  Widget build(BuildContext context) => V2SplitAuthShell(
    tone: V2SplitTone.darkTeal,
    activeTrack: V2PublicTrack.participant,
    railBadge: 'PASO 1 DE 4 · REGISTRO PARTICIPANTE',
    railTitle: 'Valida tu vínculo institucional UAM.',
    railDescription:
        'Consultamos el padrón institucional con tu CIF antes de crear tus credenciales o verificar tu correo.',
    steps: _participantFlowSteps(1),
    railNote:
        'Tus datos se verifican en servidores UAM antes de confirmar tu cuenta.',
    eyebrow: 'AUTENTICACIÓN / PASO 1 DE 4',
    title: 'Ingresa tu CIF',
    subtitle: 'Comencemos tu camino profesional con tu código institucional de 8 dígitos.',
    onLogoTap: onLogoTap,
    compactActionLabel: 'Cerrar',
    onCompactActionTap: onClose,
    banner: checkError == null
        ? null
        : V2InlineBanner(kind: V2BannerKind.error, message: checkError!),
    body: Form(
      key: formKey,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          AppFormField(
            label: 'CIF Institucional (8 dígitos)',
            hint: 'Ej. 22010234',
            help: 'Código numérico asignado por la Universidad Americana.',
            controller: cifController,
            validator: validator,
            enabled: !checking,
            keyboardType: TextInputType.number,
            textInputAction: TextInputAction.done,
            onSubmitted: (_) => checking ? null : onContinue(),
          ),
          const SizedBox(height: 22),
          AppActionButton(
            label: checking ? 'Verificando padrón…' : 'Continuar',
            loading: checking,
            icon: Icons.arrow_forward_rounded,
            onPressed: checking ? null : onContinue,
          ),
          if (mayRequestAlumniReview) ...[
            const SizedBox(height: 12),
            AppActionButton(
              label: 'Continuar como egresado en revisión',
              secondary: true,
              icon: Icons.fact_check_outlined,
              onPressed: checking ? null : onAlumniReview,
            ),
          ],
          const SizedBox(height: 14),
          Align(
            alignment: Alignment.centerLeft,
            child: TextButton.icon(
              onPressed: checking ? null : onClose,
              icon: const Icon(Icons.arrow_back_rounded, size: 18),
              label: const Text('Volver'),
            ),
          ),
        ],
      ),
    ),
  );
}

/// Vista Web V2 para credenciales de participante (`AUTH-04` `/register-auth`).
class V2StudentRegisterAuthView extends StatelessWidget {
  const V2StudentRegisterAuthView({
    super.key,
    required this.formKey,
    required this.isAlumni,
    required this.emailController,
    required this.passwordController,
    required this.isEmailValid,
    required this.obscurePassword,
    required this.emailValidator,
    required this.passwordValidator,
    required this.onEmailChanged,
    required this.onToggleObscure,
    required this.consentField,
    this.personalFields,
    required this.inlineError,
    required this.onContinue,
    required this.onClose,
    required this.onLogoTap,
  });

  final GlobalKey<FormState> formKey;
  final bool isAlumni;
  final TextEditingController emailController;
  final TextEditingController passwordController;
  final bool isEmailValid;
  final bool obscurePassword;
  final String? Function(String?) emailValidator;
  final String? Function(String?) passwordValidator;
  final ValueChanged<String> onEmailChanged;
  final VoidCallback onToggleObscure;
  final Widget consentField;
  final Widget? personalFields;
  final String? inlineError;
  final VoidCallback onContinue;
  final VoidCallback onClose;
  final VoidCallback onLogoTap;

  @override
  Widget build(BuildContext context) {
    const hint = 'nombre@uamv.edu.ni';
    const emailHelp = invalidInstitutionalEmailMessage;

    return V2SplitAuthShell(
      tone: V2SplitTone.darkTeal,
      activeTrack: V2PublicTrack.participant,
      railBadge: 'PASO 2 DE 4 · CREDENCIALES',
      railTitle: 'Define tu acceso con seguridad.',
      railDescription:
          'Al continuar enviaremos un código de seis dígitos a tu correo para confirmar tu identidad.',
      steps: _participantFlowSteps(2),
      railNote:
          'Debes revisar y aceptar la versión vigente del aviso de privacidad antes de crear tu cuenta.',
      eyebrow: 'AUTENTICACIÓN / PASO 2 DE 4',
      title: isEmailValid
          ? 'Define tu contraseña aquí'
          : 'Agrega tu correo institucional',
      subtitle:
          'Crea credenciales seguras para proteger tu perfil académico y postulaciones.',
      onLogoTap: onLogoTap,
      compactActionLabel: 'Atrás',
      onCompactActionTap: onClose,
      banner: inlineError == null
          ? null
          : V2InlineBanner(kind: V2BannerKind.warning, message: inlineError!),
      body: Form(
        key: formKey,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            AppFormField(
              label: 'Correo institucional',
              hint: hint,
              help: emailHelp,
              controller: emailController,
              validator: emailValidator,
              keyboardType: TextInputType.emailAddress,
              autofillHints: const [AutofillHints.email],
              textInputAction: TextInputAction.next,
              onChanged: onEmailChanged,
            ),
            const SizedBox(height: 16),
            AppFormField(
              label: 'Contraseña',
              hint: 'Ingresa tu contraseña',
              help: 'Mínimo 8 caracteres, incluyendo mayúscula, minúscula, número y símbolo.',
              controller: passwordController,
              validator: passwordValidator,
              obscureText: obscurePassword,
              autofillHints: const [AutofillHints.newPassword],
              textInputAction: TextInputAction.done,
              onSubmitted: (_) => onContinue(),
              suffixIcon: IconButton(
                onPressed: onToggleObscure,
                tooltip: obscurePassword
                    ? 'Mostrar contraseña'
                    : 'Ocultar contraseña',
                icon: Icon(
                  obscurePassword
                      ? Icons.visibility_outlined
                      : Icons.visibility_off_outlined,
                ),
              ),
            ),
            const SizedBox(height: 12),
            Material(
              color: AppAdaptiveTokens.v2Canvas,
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(12),
                side: const BorderSide(color: AppAdaptiveTokens.v2Line),
              ),
              clipBehavior: Clip.antiAlias,
              child: Padding(
                padding: const EdgeInsets.all(14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Aviso de privacidad del piloto',
                      style: AppTextStyles.poppins(
                        size: 13.5,
                        weight: FontWeight.w600,
                        color: AppAdaptiveTokens.v2HeadingInk,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      'Usaremos tus datos académicos, contacto y CV para gestionar oportunidades y postulaciones del piloto. Las empresas verán el CV de las postulaciones que envíes; coordinación revisará la elegibilidad y las solicitudes de egresados. El historial conservará las versiones y documentos enviados para dar trazabilidad. La ayuda para postular se activa de forma voluntaria y usa reglas locales.',
                      style: AppTextStyles.poppins(
                        size: 12.5,
                        color: AppAdaptiveTokens.v2SecondaryText,
                        height: 1.45,
                      ),
                    ),
                    const SizedBox(height: 8),
                    consentField,
                  ],
                ),
              ),
            ),
            if (personalFields != null) ...[
              const SizedBox(height: 16),
              personalFields!,
            ],
            const SizedBox(height: 22),
            AppActionButton(
              label: 'Continuar',
              icon: Icons.arrow_forward_rounded,
              onPressed: onContinue,
            ),
            const SizedBox(height: 12),
            Align(
              alignment: Alignment.centerLeft,
              child: TextButton.icon(
                onPressed: onClose,
                icon: const Icon(Icons.arrow_back_rounded, size: 18),
                label: const Text('Volver al paso CIF'),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Vista Web V2 para estado de registro en curso o error (`AUTH-05` `/register-result`).
class V2StudentRegisterResultView extends StatelessWidget {
  const V2StudentRegisterResultView({
    super.key,
    required this.submitting,
    required this.error,
    required this.onRetry,
    required this.onBackToAuth,
    required this.onGoLogin,
    required this.onLogoTap,
  });

  final bool submitting;
  final String? error;
  final VoidCallback onRetry;
  final VoidCallback onBackToAuth;
  final VoidCallback onGoLogin;
  final VoidCallback onLogoTap;

  @override
  Widget build(BuildContext context) => V2SplitAuthShell(
    tone: V2SplitTone.darkTeal,
    activeTrack: V2PublicTrack.participant,
    railBadge: 'PASO 2 DE 4 · SOLICITUD',
    railTitle: submitting
        ? 'Registrando tus datos iniciales…'
        : 'Necesitamos revisar el envío.',
    railDescription:
        'A continuación enviaremos el código de verificación a tu bandeja de correo.',
    steps: _participantFlowSteps(2),
    eyebrow: 'VERIFICACIÓN DE CUENTA',
    title: submitting ? 'Creando tu registro' : 'No se pudo completar el registro',
    subtitle: submitting
        ? 'Estamos preparando tu verificación de correo electrónico en UAM Connect.'
        : 'Revisa los datos ingresados o intenta enviar la solicitud nuevamente.',
    useAutofillGroup: false,
    onLogoTap: onLogoTap,
    banner: error == null
        ? null
        : V2InlineBanner(kind: V2BannerKind.error, message: error!),
    body: submitting
        ? Padding(
            padding: const EdgeInsets.symmetric(vertical: 28),
            child: Column(
              children: [
                const SizedBox(
                  width: 40,
                  height: 40,
                  child: CircularProgressIndicator(
                    strokeWidth: 3,
                    color: AppAdaptiveTokens.v2Brand,
                  ),
                ),
                const SizedBox(height: 16),
                Text(
                  'Enviando código de verificación al correo registrado…',
                  textAlign: TextAlign.center,
                  style: AppTextStyles.poppins(
                    size: 14,
                    color: AppAdaptiveTokens.v2SecondaryText,
                  ),
                ),
              ],
            ),
          )
        : Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              AppActionButton(
                label: 'Reintentar',
                icon: Icons.refresh_rounded,
                onPressed: onRetry,
              ),
              const SizedBox(height: 12),
              AppActionButton(
                label: 'Corregir datos',
                secondary: true,
                onPressed: onBackToAuth,
              ),
              const SizedBox(height: 12),
              Center(
                child: TextButton(
                  onPressed: onGoLogin,
                  child: const Text('Volver a iniciar sesión'),
                ),
              ),
            ],
          ),
  );
}

/// Vista Web V2 de verificación de correo (`AUTH-05` `/register-email-verification`).
class V2StudentEmailVerificationView extends StatelessWidget {
  const V2StudentEmailVerificationView({
    super.key,
    required this.reviewRegistration,
    required this.confirmed,
    required this.canApply,
    required this.pendingReviewToken,
    required this.busy,
    required this.cooldown,
    required this.message,
    required this.messageIsError,
    required this.codeInput,
    required this.onConfirm,
    required this.onResend,
    required this.onGoLogin,
    required this.onLogoTap,
  });

  final bool reviewRegistration;
  final bool confirmed;
  final bool canApply;
  final String? pendingReviewToken;
  final bool busy;
  final int cooldown;
  final String? message;
  final bool messageIsError;
  final Widget codeInput;
  final VoidCallback onConfirm;
  final VoidCallback onResend;
  final VoidCallback onGoLogin;
  final VoidCallback onLogoTap;

  @override
  Widget build(BuildContext context) {
    final description = confirmed && pendingReviewToken == null
        ? (canApply
              ? 'Tu correo ya está verificado. Puedes iniciar sesión y continuar con tu cuenta.'
              : 'Tu correo ya está verificado. Tu cuenta sigue pendiente de revisión de coordinación. Podrás postular cuando se apruebe.')
        : pendingReviewToken != null
        ? 'Ya verificamos tu correo. Recupera tus datos para continuar con la revisión de tu registro.'
        : 'Ingresa el código de seis dígitos que enviamos a tu correo.';

    return V2SplitAuthShell(
      tone: V2SplitTone.darkTeal,
      activeTrack: V2PublicTrack.participant,
      railBadge: 'PASO 3 DE 4 · VERIFICACIÓN',
      railTitle: 'Confirma tu correo institucional.',
      railDescription:
          'Este paso valida que tengas acceso al correo registrado antes de confirmar tus datos personales.',
      steps: _participantFlowSteps(3),
      railNote: 'Revisa también tu carpeta de correo no deseado si tarda en llegar.',
      eyebrow: 'VERIFICACIÓN DE CORREO',
      title: confirmed ? 'Correo confirmado' : 'Verifica tu correo',
      subtitle: description,
      useAutofillGroup: false,
      onLogoTap: onLogoTap,
      compactActionLabel: 'Salir',
      onCompactActionTap: busy ? null : onGoLogin,
      banner: message == null
          ? null
          : V2InlineBanner(
              kind: messageIsError ? V2BannerKind.error : V2BannerKind.info,
              message: message!,
            ),
      body: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (!confirmed) ...[
            Text(
              'Código de verificación',
              style: AppTextStyles.poppins(
                size: 13.5,
                weight: FontWeight.w600,
                color: AppAdaptiveTokens.v2HeadingInk,
              ),
            ),
            const SizedBox(height: 10),
            codeInput,
            const SizedBox(height: 12),
            Text(
              'Revisa también la carpeta de spam.',
              style: AppTextStyles.poppins(
                size: 12.5,
                color: AppAdaptiveTokens.v2Muted,
              ),
            ),
            const SizedBox(height: 22),
          ],
          if (!confirmed || pendingReviewToken != null) ...[
            AppActionButton(
              label: busy
                  ? (pendingReviewToken != null
                        ? 'Cargando tus datos…'
                        : 'Verificando…')
                  : pendingReviewToken != null
                  ? 'Reintentar carga de datos'
                  : 'Confirmar correo',
              loading: busy,
              onPressed: busy ? null : onConfirm,
            ),
            if (pendingReviewToken == null) ...[
              const SizedBox(height: 12),
              AppActionButton(
                label: cooldown > 0
                    ? 'Reenviar código en $cooldown s'
                    : 'Reenviar código',
                secondary: true,
                onPressed: busy || cooldown > 0 ? null : onResend,
              ),
            ],
          ] else
            AppActionButton(
              label: 'Ir a iniciar sesión',
              icon: Icons.login_rounded,
              onPressed: onGoLogin,
            ),
          const SizedBox(height: 12),
          Center(
            child: TextButton(
              onPressed: busy ? null : onGoLogin,
              child: const Text('Volver a iniciar sesión'),
            ),
          ),
        ],
      ),
    );
  }
}

/// Vista Web V2 para nombres del participante (`AUTH-04` `/register-name`).
class V2StudentRegisterNameView extends StatelessWidget {
  const V2StudentRegisterNameView({
    super.key,
    required this.formKey,
    required this.firstNameController,
    required this.lastNameController,
    required this.validator,
    required this.onContinue,
    required this.onClose,
    required this.onLogoTap,
  });

  final GlobalKey<FormState> formKey;
  final TextEditingController firstNameController;
  final TextEditingController lastNameController;
  final String? Function(String?, String) validator;
  final VoidCallback onContinue;
  final VoidCallback onClose;
  final VoidCallback onLogoTap;

  @override
  Widget build(BuildContext context) => V2SplitAuthShell(
    tone: V2SplitTone.darkTeal,
    activeTrack: V2PublicTrack.participant,
    railBadge: 'PASO 4 DE 4 · TU PERFIL',
    railTitle: 'Confirma tus nombres.',
    railDescription:
        'Asegúrate de que tus nombres y apellidos coincidan con tus registros académicos UAM.',
    steps: _participantFlowSteps(4),
    eyebrow: 'AUTENTICACIÓN / PASO 4 DE 4',
    title: 'Revisa tu Nombre',
    subtitle: 'Confirma tus nombres. Después revisarás tu información académica.',
    onLogoTap: onLogoTap,
    compactActionLabel: 'Cancelar',
    onCompactActionTap: onClose,
    body: Form(
      key: formKey,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          AppFormField(
            label: 'Nombre',
            hint: 'Ej. Juan Antonio',
            controller: firstNameController,
            validator: (value) => validator(value, 'Nombre'),
            keyboardType: TextInputType.name,
            autofillHints: const [AutofillHints.givenName],
            textInputAction: TextInputAction.next,
          ),
          const SizedBox(height: 16),
          AppFormField(
            label: 'Apellido',
            hint: 'Ej. Pérez López',
            controller: lastNameController,
            validator: (value) => validator(value, 'Apellido'),
            keyboardType: TextInputType.name,
            autofillHints: const [AutofillHints.familyName],
            textInputAction: TextInputAction.done,
            onSubmitted: (_) => onContinue(),
          ),
          const SizedBox(height: 24),
          AppActionButton(
            label: 'Continuar',
            icon: Icons.arrow_forward_rounded,
            onPressed: onContinue,
          ),
          const SizedBox(height: 12),
          Align(
            alignment: Alignment.centerLeft,
            child: TextButton.icon(
              onPressed: onClose,
              icon: const Icon(Icons.arrow_back_rounded, size: 18),
              label: const Text('Volver'),
            ),
          ),
        ],
      ),
    ),
  );
}

/// Vista Web V2 para revisión académica final (`AUTH-04` `/register-info`).
class V2StudentRegisterInfoView extends StatelessWidget {
  const V2StudentRegisterInfoView({
    super.key,
    required this.selectedRole,
    required this.selectedMajor,
    required this.selectedYear,
    required this.selectedGender,
    required this.genderOptions,
    required this.majorError,
    required this.yearError,
    required this.saving,
    required this.inlineError,
    required this.onPickMajor,
    required this.onYearChanged,
    required this.onGenderChanged,
    required this.onFinish,
    required this.onBack,
    required this.onLogoTap,
  });

  final String selectedRole;
  final String? selectedMajor;
  final int? selectedYear;
  final String? selectedGender;
  final List<String> genderOptions;
  final bool majorError;
  final bool yearError;
  final bool saving;
  final String? inlineError;
  final VoidCallback onPickMajor;
  final ValueChanged<int?> onYearChanged;
  final ValueChanged<String> onGenderChanged;
  final VoidCallback onFinish;
  final VoidCallback onBack;
  final VoidCallback onLogoTap;

  @override
  Widget build(BuildContext context) {
    final years = [for (var y = 2035; y >= 1990; y--) y];
    final genderChoices = <String>[
      ...genderOptions,
      if (selectedGender != null && !genderOptions.contains(selectedGender))
        selectedGender!,
    ];

    return V2SplitAuthShell(
      tone: V2SplitTone.darkTeal,
      activeTrack: V2PublicTrack.participant,
      railBadge: 'PASO 4 DE 4 · PERFIL ACADÉMICO',
      railTitle: 'Últimos detalles de tu perfil.',
      railDescription:
          'Confirma tu carrera universitaria y completa el registro institucional.',
      steps: _participantFlowSteps(4),
      eyebrow: 'AUTENTICACIÓN / CONFIRMACIÓN FINAL',
      title: 'Revisa tu Información',
      subtitle: 'Revisa tus datos académicos para completar tu registro.',
      useAutofillGroup: false,
      onLogoTap: onLogoTap,
      compactActionLabel: 'Salir',
      onCompactActionTap: onBack,
      banner: inlineError == null
          ? null
          : V2InlineBanner(kind: V2BannerKind.error, message: inlineError!),
      body: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          InputDecorator(
            decoration: const InputDecoration(
              labelText: 'Condición académica',
            ),
            child: Text(
              selectedRole == 'ALUMNI' ? 'Egresado' : 'Estudiante',
              style: AppTextStyles.poppins(
                size: 15,
                weight: FontWeight.w500,
                color: AppAdaptiveTokens.v2HeadingInk,
              ),
            ),
          ),
          const SizedBox(height: 16),
          Text(
            'Carrera',
            style: AppTextStyles.poppins(
              size: 13.5,
              weight: FontWeight.w600,
              color: AppAdaptiveTokens.v2HeadingInk,
            ),
          ),
          const SizedBox(height: 6),
          InkWell(
            onTap: saving ? null : onPickMajor,
            borderRadius: BorderRadius.circular(12),
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(
                  color: majorError
                      ? const Color(0xFFB42318)
                      : AppAdaptiveTokens.v2Line,
                ),
              ),
              child: Row(
                children: [
                  Expanded(
                    child: Text(
                      selectedMajor?.isNotEmpty == true
                          ? selectedMajor!
                          : 'Selecciona tu carrera',
                      style: AppTextStyles.poppins(
                        size: 14.5,
                        color: selectedMajor?.isNotEmpty == true
                            ? AppAdaptiveTokens.v2HeadingInk
                            : AppAdaptiveTokens.v2Muted,
                      ),
                    ),
                  ),
                  const Icon(
                    Icons.keyboard_arrow_down_rounded,
                    color: AppAdaptiveTokens.v2Muted,
                  ),
                ],
              ),
            ),
          ),
          if (majorError) ...[
            const SizedBox(height: 6),
            Text(
              'El campo de carrera está vacío. Por favor, elige tu carrera.',
              style: AppTextStyles.poppins(
                size: 12,
                color: const Color(0xFFB42318),
              ),
            ),
          ],
          const SizedBox(height: 16),
          DropdownButtonFormField<int?>(
            initialValue: years.contains(selectedYear) ? selectedYear : null,
            decoration: const InputDecoration(
              labelText: 'Año de Graduación (Opcional)',
              helperText: 'Si eres estudiante, indica el año previsto.',
            ),
            items: [
              const DropdownMenuItem<int?>(
                value: null,
                child: Text('Sin definir'),
              ),
              for (final year in years)
                DropdownMenuItem<int?>(value: year, child: Text('$year')),
            ],
            onChanged: saving ? null : onYearChanged,
          ),
          if (yearError) ...[
            const SizedBox(height: 6),
            Text(
              'El campo está vacío. Por favor, elige tu año.',
              style: AppTextStyles.poppins(
                size: 12,
                color: const Color(0xFFB42318),
              ),
            ),
          ],
          const SizedBox(height: 18),
          Text(
            'Sexo (Opcional)',
            style: AppTextStyles.poppins(
              size: 13.5,
              weight: FontWeight.w600,
              color: AppAdaptiveTokens.v2HeadingInk,
            ),
          ),
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final option in genderChoices)
                ChoiceChip(
                  label: Text(option),
                  selected: selectedGender == option,
                  onSelected: saving ? null : (_) => onGenderChanged(option),
                ),
            ],
          ),
          const SizedBox(height: 24),
          AppActionButton(
            label: saving ? 'Guardando…' : 'Finalizar registro',
            loading: saving,
            icon: Icons.check_rounded,
            onPressed: saving ? null : onFinish,
          ),
        ],
      ),
    );
  }
}

/// Vista Web V2 de confirmación final de cuenta (`AUTH-05` `/registration-complete`).
class V2RegistrationCompleteView extends StatelessWidget {
  const V2RegistrationCompleteView({
    super.key,
    required this.pendingApproval,
    required this.onLogin,
    required this.onLogoTap,
  });

  final bool pendingApproval;
  final VoidCallback onLogin;
  final VoidCallback onLogoTap;

  @override
  Widget build(BuildContext context) => V2SplitAuthShell(
    tone: V2SplitTone.darkTeal,
    activeTrack: V2PublicTrack.participant,
    railBadge: 'REGISTRO COMPLETADO',
    railTitle: 'Todo listo para tu ingreso.',
    railDescription: pendingApproval
        ? 'Tu solicitud de egresado queda sujeta a validación de coordinación antes de activar postulaciones.'
        : 'Ya puedes acceder con tu correo institucional o CIF y tu contraseña.',
    steps: _participantFlowSteps(5),
    eyebrow: 'AUTENTICACIÓN / CONFIRMACIÓN',
    title: 'Cuenta creada',
    subtitle: pendingApproval
        ? 'Tu registro está completo. La aprobación de tu cuenta de egresado está pendiente.'
        : 'Tus datos fueron confirmados. Ya puedes iniciar sesión.',
    useAutofillGroup: false,
    onLogoTap: onLogoTap,
    banner: V2InlineBanner(
      kind: pendingApproval ? V2BannerKind.warning : V2BannerKind.success,
      message: pendingApproval
          ? 'Te notificaremos cuando tu validación como egresado sea aprobada.'
          : 'Tu perfil inicial ya fue confirmado correctamente.',
    ),
    body: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Container(
          padding: const EdgeInsets.all(20),
          decoration: BoxDecoration(
            color: AppAdaptiveTokens.v2Tint,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: const Color(0xFFCDE9EC)),
          ),
          child: Row(
            children: [
              const V2JaguarMark(size: 56),
              const SizedBox(width: 16),
              Expanded(
                child: Text(
                  'Bienvenido a la Bolsa de Trabajo UAM Connect.',
                  style: AppTextStyles.poppins(
                    size: 14.5,
                    weight: FontWeight.w600,
                    color: AppAdaptiveTokens.v2HeadingInk,
                  ),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 24),
        AppActionButton(
          label: 'Iniciar sesión',
          icon: Icons.login_rounded,
          onPressed: onLogin,
        ),
      ],
    ),
  );
}

/// Vista Web V2 para recuperación de sesión y reinicio seguro (`AUTH-06`).
class V2AuthRecoveryCardView extends StatelessWidget {
  const V2AuthRecoveryCardView({
    super.key,
    required this.icon,
    required this.eyebrow,
    required this.title,
    required this.subtitle,
    required this.primaryLabel,
    required this.onPrimary,
    this.primaryBusy = false,
    this.secondaryLabel,
    this.onSecondary,
    this.bannerMessage,
    this.bannerKind = V2BannerKind.info,
    this.onLogoTap,
  });

  final IconData icon;
  final String eyebrow;
  final String title;
  final String subtitle;
  final String primaryLabel;
  final VoidCallback? onPrimary;
  final bool primaryBusy;
  final String? secondaryLabel;
  final VoidCallback? onSecondary;
  final String? bannerMessage;
  final V2BannerKind bannerKind;
  final VoidCallback? onLogoTap;

  @override
  Widget build(BuildContext context) => V2SecurityCardLayout(
    icon: icon,
    eyebrow: eyebrow,
    title: title,
    subtitle: subtitle,
    onLogoTap: onLogoTap,
    banner: bannerMessage == null
        ? null
        : V2InlineBanner(kind: bannerKind, message: bannerMessage!),
    body: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        AppActionButton(
          label: primaryLabel,
          loading: primaryBusy,
          onPressed: primaryBusy ? null : onPrimary,
        ),
        if (secondaryLabel != null && onSecondary != null) ...[
          const SizedBox(height: 12),
          AppActionButton(
            label: secondaryLabel!,
            secondary: true,
            onPressed: primaryBusy ? null : onSecondary,
          ),
        ],
      ],
    ),
  );
}
