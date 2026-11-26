import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../../../core/theme/app_adaptive_tokens.dart';
import '../../../../core/theme/app_text_styles.dart';
import '../../../../core/widgets/app_adaptive_controls.dart';
import '../../../../core/widgets/department_location_field.dart';
import '../../domain/registration_validation.dart';
import 'privacy_notice_link.dart';
import 'v2_auth_shells.dart';

List<V2AuthStepItem> _companyRegistrationSteps(int activeStep) => [
  V2AuthStepItem(
    title: 'Términos del piloto',
    detail: 'Condiciones de uso y confidencialidad',
    status: activeStep > 1 ? V2StepStatus.done : V2StepStatus.active,
  ),
  V2AuthStepItem(
    title: 'Datos de la empresa',
    detail: 'Razón social, NIF, sector y descripción',
    status: activeStep > 2
        ? V2StepStatus.done
        : activeStep == 2
        ? V2StepStatus.active
        : V2StepStatus.upcoming,
  ),
  V2AuthStepItem(
    title: 'Contacto y revisión',
    detail: 'Responsable, ubicación y confirmación',
    status: activeStep > 3
        ? V2StepStatus.done
        : activeStep == 3
        ? V2StepStatus.active
        : V2StepStatus.upcoming,
  ),
];

/// Vista Web V2 de términos y condiciones para empresas (`AUTH-08`).
class V2CompanyTermsView extends StatelessWidget {
  const V2CompanyTermsView({
    super.key,
    required this.terms,
    required this.onAccept,
    required this.onBack,
    required this.onLogoTap,
  });

  final List<String> terms;
  final VoidCallback onAccept;
  final VoidCallback onBack;
  final VoidCallback onLogoTap;

  @override
  Widget build(BuildContext context) => V2SplitAuthShell(
    tone: V2SplitTone.mintTint,
    activeTrack: V2PublicTrack.company,
    isCompanyBrand: true,
    railBadge: 'PASO 1 DE 3 · ACUERDO INICIAL',
    railTitle: 'Registro de empresas colaboradoras.',
    railDescription:
        'Completa la solicitud en línea. Coordinación UAM revisará la información antes de activar las credenciales corporativas.',
    steps: _companyRegistrationSteps(1),
    eyebrow: 'ACCESO PARA EMPRESAS / TÉRMINOS',
    title: 'Términos y Condiciones',
    subtitle: 'Al registrarse, la empresa acepta:',
    useAutofillGroup: false,
    onLogoTap: onLogoTap,
    compactActionLabel: 'Volver',
    onCompactActionTap: onBack,
    body: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (var i = 0; i < terms.length; i++)
          Padding(
            padding: const EdgeInsets.only(bottom: 14),
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
              decoration: BoxDecoration(
                color: AppAdaptiveTokens.v2Canvas,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: AppAdaptiveTokens.v2Line),
              ),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    '${i + 1}.',
                    style: AppTextStyles.poppins(
                      size: 14,
                      weight: FontWeight.w700,
                      color: AppAdaptiveTokens.v2ActionContrast,
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Text(
                      terms[i],
                      style: AppTextStyles.poppins(
                        size: 13.5,
                        color: AppAdaptiveTokens.v2Ink,
                        height: 1.55,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        const SizedBox(height: 6),
        V2InlineBanner(
          kind: V2BannerKind.info,
          message:
              "Al pulsar 'Aceptar y Continuar', confirmas haber leído, entendido y aceptado estos términos.",
        ),
        const SizedBox(height: 20),
        AppActionButton(
          label: 'Aceptar y Continuar',
          icon: Icons.arrow_forward_rounded,
          onPressed: onAccept,
        ),
        const SizedBox(height: 10),
        AppActionButton(
          label: 'Volver al acceso empresarial',
          secondary: true,
          icon: Icons.arrow_back_rounded,
          onPressed: onBack,
        ),
      ],
    ),
  );
}

/// Vista Web V2 del paso 1 de registro empresarial (`AUTH-09`).
class V2CompanyRegisterStep1View extends StatelessWidget {
  const V2CompanyRegisterStep1View({
    super.key,
    required this.formKey,
    required this.companyNameController,
    required this.nifController,
    required this.descriptionController,
    required this.sectors,
    this.sectorsReady = true,
    this.sectorFeedback = const SizedBox.shrink(),
    required this.selectedSector,
    required this.onSectorChanged,
    required this.onContinue,
    required this.onBack,
    required this.onLogoTap,
  });

  final GlobalKey<FormState> formKey;
  final TextEditingController companyNameController;
  final TextEditingController nifController;
  final TextEditingController descriptionController;
  final List<String> sectors;
  final bool sectorsReady;
  final Widget sectorFeedback;
  final String? selectedSector;
  final ValueChanged<String?> onSectorChanged;
  final VoidCallback onContinue;
  final VoidCallback onBack;
  final VoidCallback onLogoTap;

  @override
  Widget build(BuildContext context) {
    return V2SplitAuthShell(
      tone: V2SplitTone.mintTint,
      activeTrack: V2PublicTrack.company,
      isCompanyBrand: true,
      railBadge: 'PASO 2 DE 3 · IDENTIDAD CORPORATIVA',
      railTitle: 'Perfil de la Empresa',
      railDescription:
          'Completa los datos de la empresa. Después te pediremos un contacto.',
      steps: _companyRegistrationSteps(2),
      eyebrow: 'REGISTRO EMPRESARIAL / PASO 1 DE 2',
      title: 'Perfil de la Empresa',
      subtitle: 'Completa los datos legales y de actividad de tu organización.',
      onLogoTap: onLogoTap,
      compactActionLabel: 'Atrás',
      onCompactActionTap: onBack,
      body: Form(
        key: formKey,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            AppFormField(
              label: 'Nombre de la Empresa (*)',
              hint: 'Ingresa el nombre de la empresa',
              controller: companyNameController,
              textInputAction: TextInputAction.next,
              autofillHints: const [AutofillHints.organizationName],
              validator: (value) {
                if (value == null || value.trim().isEmpty) {
                  return 'El nombre de la empresa es obligatorio.';
                }
                return null;
              },
            ),
            const SizedBox(height: 16),
            AppFormField(
              label: 'NIF (*)',
              hint: 'Ej: J0310000004340',
              help:
                  'RUC/NIF de Nicaragua (14 caracteres): J + 13 dígitos o cédula.',
              controller: nifController,
              textInputAction: TextInputAction.next,
              validator: validateNicaraguaNif,
            ),
            const SizedBox(height: 16),
            DropdownButtonFormField<String>(
              isExpanded: true,
              initialValue: sectors.contains(selectedSector)
                  ? selectedSector
                  : null,
              decoration: const InputDecoration(
                labelText: 'Sector (*)',
                hintText: 'Selecciona un sector',
              ),
              items: [
                for (final sector in sectors)
                  DropdownMenuItem<String>(value: sector, child: Text(sector)),
              ],
              validator: (value) {
                if (value == null || value.trim().isEmpty) {
                  return 'Selecciona un sector.';
                }
                return null;
              },
              onChanged: sectorsReady ? onSectorChanged : null,
            ),
            sectorFeedback,
            const SizedBox(height: 16),
            Text(
              'Descripción (Opcional)',
              style: Theme.of(context).textTheme.labelLarge?.copyWith(
                color: AppAdaptiveTokens.v2Ink,
                fontWeight: FontWeight.w600,
              ),
            ),
            const SizedBox(height: 8),
            TextFormField(
              controller: descriptionController,
              maxLines: 4,
              textInputAction: TextInputAction.newline,
              style: AppTextStyles.poppins(
                size: 14,
                color: AppAdaptiveTokens.v2Ink,
              ),
              decoration: const InputDecoration(
                hintText:
                    'Breve descripción de la empresa o enlace a su sitio web...',
              ),
            ),
            const SizedBox(height: 24),
            AppActionButton(
              label: 'Continuar',
              icon: Icons.arrow_forward_rounded,
              onPressed: onContinue,
            ),
            const SizedBox(height: 10),
            AppActionButton(
              label: 'Atrás',
              secondary: true,
              icon: Icons.arrow_back_rounded,
              onPressed: onBack,
            ),
          ],
        ),
      ),
    );
  }
}

/// Vista Web V2 del paso 2 de registro empresarial (`AUTH-09`).
class V2CompanyRegisterStep2View extends StatelessWidget {
  const V2CompanyRegisterStep2View({
    super.key,
    required this.formKey,
    required this.contactNameController,
    required this.corporateEmailController,
    required this.phoneController,
    required this.locationController,
    required this.officeAddressController,
    this.academicLevelField = const SizedBox.shrink(),
    this.recruiterTitleField = const SizedBox.shrink(),
    this.corporatePhoneFields = const SizedBox.shrink(),
    required this.countryPrefixes,
    required this.selectedDialCode,
    required this.inlineError,
    required this.onDialCodeChanged,
    required this.onLocationSelected,
    required this.onConsentChanged,
    required this.onSubmit,
    required this.onBack,
    required this.onLogoTap,
  });

  final GlobalKey<FormState> formKey;
  final TextEditingController contactNameController;
  final TextEditingController corporateEmailController;
  final TextEditingController phoneController;
  final TextEditingController locationController;
  final TextEditingController officeAddressController;
  final Widget academicLevelField;
  final Widget recruiterTitleField;
  final Widget corporatePhoneFields;
  final List<Map<String, String>> countryPrefixes;
  final String selectedDialCode;
  final String? inlineError;
  final ValueChanged<String> onDialCodeChanged;
  final ValueChanged<String> onLocationSelected;
  final void Function(bool accepted, String version) onConsentChanged;
  final VoidCallback onSubmit;
  final VoidCallback onBack;
  final VoidCallback onLogoTap;

  @override
  Widget build(BuildContext context) {
    final emailRegex = RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$');

    return V2SplitAuthShell(
      tone: V2SplitTone.mintTint,
      activeTrack: V2PublicTrack.company,
      isCompanyBrand: true,
      railBadge: 'PASO 3 DE 3 · CONTACTO OFICIAL',
      railTitle: 'Información de Contacto',
      railDescription:
          'Indica quién recibirá la respuesta de coordinación. La solicitud queda sujeta a revisión.',
      steps: _companyRegistrationSteps(3),
      eyebrow: 'REGISTRO EMPRESARIAL / PASO 2 DE 2',
      title: 'Información de Contacto',
      subtitle: '¿Con quién nos comunicaremos para aprobar la cuenta?',
      onLogoTap: onLogoTap,
      compactActionLabel: 'Atrás',
      onCompactActionTap: onBack,
      banner: inlineError == null
          ? null
          : V2InlineBanner(kind: V2BannerKind.warning, message: inlineError!),
      body: Form(
        key: formKey,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              'Información del reclutador',
              style: Theme.of(context).textTheme.titleMedium,
            ),
            const SizedBox(height: 12),
            AppFormField(
              label: 'Nombre del Contacto (*)',
              hint: 'Ingresa el nombre del reclutador',
              controller: contactNameController,
              textInputAction: TextInputAction.next,
              autofillHints: const [AutofillHints.name],
              validator: (value) {
                if (value == null || value.trim().isEmpty) {
                  return 'El nombre del contacto es obligatorio.';
                }
                return null;
              },
            ),
            const SizedBox(height: 16),
            academicLevelField,
            const SizedBox(height: 16),
            recruiterTitleField,
            const SizedBox(height: 16),
            _PhoneContactGroup(
              countryPrefixes: countryPrefixes,
              selectedDialCode: selectedDialCode,
              phoneController: phoneController,
              onDialCodeChanged: onDialCodeChanged,
            ),
            const SizedBox(height: 16),
            Text(
              'Información de la empresa',
              style: Theme.of(context).textTheme.titleMedium,
            ),
            const SizedBox(height: 12),
            AppFormField(
              label: 'Correo Electrónico Corporativo (*)',
              hint: 'correo@empresa.com',
              controller: corporateEmailController,
              keyboardType: TextInputType.emailAddress,
              textInputAction: TextInputAction.next,
              autofillHints: const [AutofillHints.email],
              validator: (value) {
                final text = value?.trim() ?? '';
                if (text.isEmpty) {
                  return 'El correo corporativo es obligatorio.';
                }
                if (!emailRegex.hasMatch(text)) {
                  return 'Ingresa un correo electrónico válido.';
                }
                return null;
              },
            ),
            const SizedBox(height: 16),
            corporatePhoneFields,
            const SizedBox(height: 16),
            _DepartmentInputGroup(
              locationController: locationController,
              onLocationSelected: onLocationSelected,
            ),
            const SizedBox(height: 16),
            AppFormField(
              label: 'Dirección específica de oficinas (*)',
              hint: 'Ej: Km 7 carretera Masaya, Edificio B',
              controller: officeAddressController,
              textInputAction: TextInputAction.done,
              validator: (value) {
                if (value == null || value.trim().isEmpty) {
                  return 'La dirección de oficinas es obligatoria.';
                }
                return null;
              },
            ),
            const SizedBox(height: 20),
            _PilotPrivacySection(onConsentChanged: onConsentChanged),
            const SizedBox(height: 24),
            AppActionButton(
              label: 'Enviar Solicitud de Registro',
              icon: Icons.send_rounded,
              onPressed: onSubmit,
            ),
            const SizedBox(height: 10),
            AppActionButton(
              label: 'Atrás',
              secondary: true,
              icon: Icons.arrow_back_rounded,
              onPressed: onBack,
            ),
          ],
        ),
      ),
    );
  }
}

class _PhoneContactGroup extends StatelessWidget {
  const _PhoneContactGroup({
    required this.countryPrefixes,
    required this.selectedDialCode,
    required this.phoneController,
    required this.onDialCodeChanged,
  });

  final List<Map<String, String>> countryPrefixes;
  final String selectedDialCode;
  final TextEditingController phoneController;
  final ValueChanged<String> onDialCodeChanged;

  @override
  Widget build(BuildContext context) {
    final prefixDropdown = DropdownButtonFormField<String>(
      initialValue: countryPrefixes.any((c) => c['code'] == selectedDialCode)
          ? selectedDialCode
          : countryPrefixes.first['code'],
      isExpanded: true,
      decoration: const InputDecoration(labelText: 'Prefijo'),
      items: [
        for (final country in countryPrefixes)
          DropdownMenuItem<String>(
            value: country['code'],
            child: Text('${country['flag']} ${country['code']}'),
          ),
      ],
      onChanged: (value) {
        if (value != null) onDialCodeChanged(value);
      },
    );

    final phoneField = TextFormField(
      controller: phoneController,
      keyboardType: TextInputType.phone,
      textInputAction: TextInputAction.next,
      maxLength: 8,
      autofillHints: const [AutofillHints.telephoneNumber],
      inputFormatters: [FilteringTextInputFormatter.digitsOnly],
      decoration: const InputDecoration(
        labelText: 'Número (8 dígitos)',
        hintText: '88888888',
        counterText: '',
      ),
      validator: (value) {
        if (value == null || value.trim().isEmpty) {
          return 'El teléfono es obligatorio.';
        }
        if (value.trim().length != 8) {
          return 'Debe tener exactamente 8 dígitos.';
        }
        return null;
      },
    );

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          'Teléfono personal del reclutador (*)',
          style: Theme.of(context).textTheme.labelLarge?.copyWith(
            color: AppAdaptiveTokens.v2Ink,
            fontWeight: FontWeight.w600,
          ),
        ),
        const SizedBox(height: 8),
        LayoutBuilder(
          builder: (context, constraints) {
            final stacked =
                constraints.maxWidth < 380 ||
                MediaQuery.textScalerOf(context).scale(16) > 22;
            if (stacked) {
              return Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  prefixDropdown,
                  const SizedBox(height: 10),
                  phoneField,
                ],
              );
            }
            return Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                SizedBox(width: 148, child: prefixDropdown),
                const SizedBox(width: 10),
                Expanded(child: phoneField),
              ],
            );
          },
        ),
      ],
    );
  }
}

class _DepartmentInputGroup extends StatelessWidget {
  const _DepartmentInputGroup({
    required this.locationController,
    required this.onLocationSelected,
  });

  final TextEditingController locationController;
  final ValueChanged<String> onLocationSelected;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      Text(
        'Ubicación (Departamento) (*)',
        style: Theme.of(context).textTheme.labelLarge?.copyWith(
          color: AppAdaptiveTokens.v2Ink,
          fontWeight: FontWeight.w600,
        ),
      ),
      const SizedBox(height: 8),
      DepartmentLocationField(
        singleFocusSemantics: true,
        controller: locationController,
        hideOnEmpty: true,
        builder: (context, controller, focusNode) => TextFormField(
          controller: controller,
          focusNode: focusNode,
          textInputAction: TextInputAction.next,
          decoration: const InputDecoration(hintText: 'Ej: Managua, Nicaragua'),
          validator: (value) {
            if (value == null || value.trim().isEmpty) {
              return 'La ubicación (departamento) es obligatoria.';
            }
            return null;
          },
        ),
        itemBuilder: (context, suggestion) => ListTile(
          dense: true,
          leading: const Icon(
            Icons.location_on_outlined,
            color: AppAdaptiveTokens.v2Brand,
            size: 18,
          ),
          title: Text(
            suggestion,
            style: AppTextStyles.poppins(
              size: 13.5,
              weight: FontWeight.w500,
              color: AppAdaptiveTokens.v2Ink,
            ),
          ),
        ),
        onSelected: (suggestion) {
          onLocationSelected(suggestion);
          FocusScope.of(context).unfocus();
        },
      ),
    ],
  );
}

class _PilotPrivacySection extends StatelessWidget {
  const _PilotPrivacySection({required this.onConsentChanged});

  final void Function(bool accepted, String version) onConsentChanged;

  @override
  Widget build(BuildContext context) => Material(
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
            'Privacidad del piloto',
            style: AppTextStyles.poppins(
              size: 13.5,
              weight: FontWeight.w600,
              color: AppAdaptiveTokens.v2HeadingInk,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            'Los datos de la empresa y su contacto se usarán para gestionar la cuenta, sus oportunidades y postulaciones durante el piloto. Coordinación revisará el registro. La empresa debe tratar de forma confidencial los datos de candidatos y acceder únicamente a las postulaciones de sus vacantes. Los cambios se conservarán en el historial para dar trazabilidad.',
            style: AppTextStyles.poppins(
              size: 12.5,
              color: AppAdaptiveTokens.v2SecondaryText,
              height: 1.5,
            ),
          ),
          const SizedBox(height: 6),
          PrivacyConsentField(onChanged: onConsentChanged),
        ],
      ),
    ),
  );
}

/// Vista Web V2 de estado real de envío del registro empresarial (`AUTH-09`).
class V2CompanyRegisterResultView extends StatelessWidget {
  const V2CompanyRegisterResultView({
    super.key,
    required this.isLoading,
    required this.isSuccess,
    required this.isError,
    required this.onGoHome,
    required this.onRetry,
    required this.onClose,
    required this.onLogoTap,
  });

  final bool isLoading;
  final bool isSuccess;
  final bool isError;
  final VoidCallback onGoHome;
  final VoidCallback onRetry;
  final VoidCallback onClose;
  final VoidCallback onLogoTap;

  @override
  Widget build(BuildContext context) {
    final succeeded = !isLoading && isSuccess && !isError;

    return V2SplitAuthShell(
      tone: V2SplitTone.mintTint,
      activeTrack: V2PublicTrack.company,
      isCompanyBrand: true,
      railBadge: 'ENVÍO DE SOLICITUD',
      railTitle: isLoading
          ? 'Procesando solicitud…'
          : succeeded
          ? 'Solicitud enviada.'
          : 'No pudimos completar el envío.',
      railDescription: isLoading
          ? 'Estamos registrando la información corporativa ante coordinación.'
          : 'Sin botones simulados: el estado refleja la respuesta real del servidor.',
      steps: _companyRegistrationSteps(succeeded ? 4 : 3),
      eyebrow: 'REGISTRO EMPRESARIAL / CONFIRMACIÓN',
      title: isLoading
          ? 'Enviando solicitud de empresa...'
          : succeeded
          ? 'Solicitud recibida'
          : 'No se pudo enviar',
      subtitle: isLoading
          ? 'Espera un momento mientras enviamos los datos de tu empresa.'
          : succeeded
          ? 'Coordinación revisará tu solicitud. Te informaremos por correo cuando puedas acceder con tu cuenta de empresa.'
          : 'Ocurrió un error al enviar la solicitud. Verifica tu conexión e inténtalo de nuevo.',
      useAutofillGroup: false,
      onLogoTap: onLogoTap,
      compactActionLabel: 'Cerrar',
      onCompactActionTap: onClose,
      body: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (isLoading)
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 28),
              child: Center(
                child: CircularProgressIndicator(
                  color: AppAdaptiveTokens.v2Brand,
                ),
              ),
            )
          else if (succeeded) ...[
            const V2InlineBanner(
              kind: V2BannerKind.success,
              title: 'Por favor, revisa tu correo electrónico',
              message:
                  'Por favor, revisar el correo electrónico para cualquier actualización sobre la aprobación de la cuenta.',
            ),
            const SizedBox(height: 24),
            AppActionButton(
              label: 'Volver a inicio',
              icon: Icons.home_outlined,
              onPressed: onGoHome,
            ),
          ] else ...[
            const V2InlineBanner(
              kind: V2BannerKind.error,
              message:
                  'No pudimos confirmar el registro empresarial en este momento.',
            ),
            const SizedBox(height: 24),
            AppActionButton(
              label: 'Intentar de nuevo',
              icon: Icons.refresh_rounded,
              onPressed: onRetry,
            ),
            const SizedBox(height: 10),
            AppActionButton(
              label: 'Volver',
              secondary: true,
              icon: Icons.arrow_back_rounded,
              onPressed: onClose,
            ),
          ],
        ],
      ),
    );
  }
}
