import 'package:bolsa_trabajo_uam/core/widgets/company_contact_fields.dart';
import '../widgets/registration_progress.dart';
import '../widgets/v2_company_auth_views.dart';
import 'package:bolsa_trabajo_uam/core/navigation_back.dart';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/widgets/privacy_notice_link.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:bolsa_trabajo_uam/core/widgets/department_location_field.dart';
import 'package:go_router/go_router.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:flutter/services.dart';

import 'package:bolsa_trabajo_uam/features/auth/presentation/providers/company_registration_provider.dart';

class CompanyRegisterStep2Screen extends ConsumerStatefulWidget {
  const CompanyRegisterStep2Screen({super.key});

  @override
  ConsumerState<CompanyRegisterStep2Screen> createState() =>
      _CompanyRegisterStep2ScreenState();
}

class _CompanyRegisterStep2ScreenState
    extends ConsumerState<CompanyRegisterStep2Screen> {
  final GlobalKey<FormState> _formKey = GlobalKey<FormState>();
  final TextEditingController _contactNameController = TextEditingController();
  final TextEditingController _corporateEmailController =
      TextEditingController();
  final TextEditingController _phoneController = TextEditingController();
  final _recruiterTitleController = TextEditingController();
  final _corporatePhoneController = TextEditingController();
  final _phoneExtensionController = TextEditingController();
  String _recruiterAcademicLevel = '';
  final TextEditingController _locationController = TextEditingController();
  final TextEditingController _officeAddressController =
      TextEditingController();

  final RegExp _emailRegex = RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$');

  bool _consentAccepted = false;
  String _consentVersion = '';
  String? _webConsentError;
  String _selectedDialCode = '+505';
  final List<Map<String, String>> _countryPrefixes = [
    {'code': '+505', 'flag': '🇳🇮', 'country': 'Nicaragua'},
    {'code': '+506', 'flag': '🇨🇷', 'country': 'Costa Rica'},
    {'code': '+504', 'flag': '🇭🇳', 'country': 'Honduras'},
    {'code': '+503', 'flag': '🇸🇻', 'country': 'El Salvador'},
    {'code': '+502', 'flag': '🇬🇹', 'country': 'Guatemala'},
    {'code': '+507', 'flag': '🇵🇦', 'country': 'Panamá'},
    {'code': '+501', 'flag': '🇧🇿', 'country': 'Belice'},
  ];

  @override
  void initState() {
    super.initState();
    final CompanyRegistrationState current = ref.read(
      companyRegistrationProvider,
    );

    _contactNameController.text = current.contactName;
    _recruiterAcademicLevel = current.recruiterAcademicLevel;
    _recruiterTitleController.text = current.recruiterJobTitle;
    _corporatePhoneController.text = current.corporatePhone;
    _phoneExtensionController.text = current.phoneExtension;
    _corporateEmailController.text = current.corporateEmail;

    final String currentPhone = current.contactPhone;
    if (currentPhone.isNotEmpty && currentPhone.contains(' ')) {
      final parts = currentPhone.split(' ');
      _selectedDialCode = parts[0];
      _phoneController.text = parts.sublist(1).join(' ');
    } else {
      _phoneController.text = currentPhone;
    }

    _locationController.text = current.location;
    _officeAddressController.text = current.officeAddress;
  }

  @override
  void dispose() {
    _contactNameController.dispose();
    _corporateEmailController.dispose();
    _phoneController.dispose();
    _recruiterTitleController.dispose();
    _corporatePhoneController.dispose();
    _phoneExtensionController.dispose();
    _locationController.dispose();
    _officeAddressController.dispose();
    super.dispose();
  }

  InputDecoration _fieldDecoration({required String hintText}) {
    return InputDecoration(
      hintText: hintText,
      hintStyle: GoogleFonts.poppins(
        fontSize: 14.sp,
        fontWeight: FontWeight.w400,
        color: const Color(0xFFA4A4A4),
      ),
      filled: true,
      fillColor: Colors.white,
      contentPadding: EdgeInsets.symmetric(horizontal: 14.w, vertical: 14.h),
      errorStyle: GoogleFonts.poppins(
        fontSize: 11.sp,
        fontWeight: FontWeight.w500,
        color: const Color(0xFFFF3B30),
      ),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12.r),
        borderSide: BorderSide(color: const Color(0xFFD9E2E8), width: 1.w),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12.r),
        borderSide: BorderSide(color: const Color(0xFFD9E2E8), width: 1.w),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12.r),
        borderSide: BorderSide(color: const Color(0xFF0099A8), width: 1.2.w),
      ),
      errorBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12.r),
        borderSide: BorderSide(color: const Color(0xFFFF3B30), width: 1.1.w),
      ),
      focusedErrorBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12.r),
        borderSide: BorderSide(color: const Color(0xFFFF3B30), width: 1.2.w),
      ),
    );
  }

  void _onSubmit() {
    if (!_consentAccepted) {
      if (kIsWeb) {
        setState(() {
          _webConsentError = 'Lee y acepta el aviso de privacidad del piloto.';
        });
      }
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Lee y acepta el aviso de privacidad del piloto.'),
        ),
      );
      return;
    }
    if (_webConsentError != null) {
      setState(() => _webConsentError = null);
    }
    final bool isValid = _formKey.currentState?.validate() ?? false;
    if (!isValid) {
      return;
    }

    ref
        .read(companyRegistrationProvider.notifier)
        .updateStep2(
          consentAccepted: _consentAccepted,
          consentVersion: _consentVersion,
          contactName: _contactNameController.text.trim(),
          corporateEmail: _corporateEmailController.text.trim(),
          contactPhone: '$_selectedDialCode ${_phoneController.text.trim()}',
          recruiterAcademicLevel: _recruiterAcademicLevel,
          recruiterJobTitle: normalizeRecruiterJobTitle(
            _recruiterTitleController.text,
          ),
          corporatePhone: _corporatePhoneController.text.trim(),
          phoneExtension: _phoneExtensionController.text.trim(),
          location: _locationController.text.trim(),
          officeAddress: _officeAddressController.text.trim(),
        );

    context.push('/company-register-success');
  }

  @override
  Widget build(BuildContext context) {
    final recruiterTitleField = RecruiterJobTitleField(
      controller: _recruiterTitleController,
      requiredForRegistration: true,
    );
    final academicLevelField = RecruiterAcademicLevelField(
      value: _recruiterAcademicLevel,
      onChanged: (level) =>
          setState(() => _recruiterAcademicLevel = level ?? ''),
      requiredForRegistration: true,
    );
    final corporatePhoneFields = CompanyCorporatePhoneFields(
      phone: _corporatePhoneController,
      extension: _phoneExtensionController,
      requiredForRegistration: true,
    );
    if (kIsWeb) {
      return V2CompanyRegisterStep2View(
        formKey: _formKey,
        contactNameController: _contactNameController,
        corporateEmailController: _corporateEmailController,
        phoneController: _phoneController,
        academicLevelField: academicLevelField,
        recruiterTitleField: recruiterTitleField,
        corporatePhoneFields: corporatePhoneFields,
        locationController: _locationController,
        officeAddressController: _officeAddressController,
        countryPrefixes: _countryPrefixes,
        selectedDialCode: _selectedDialCode,
        inlineError: _webConsentError,
        onDialCodeChanged: (value) {
          setState(() => _selectedDialCode = value);
        },
        onLocationSelected: (suggestion) {
          _locationController.text = suggestion;
        },
        onConsentChanged: (accepted, version) {
          setState(() {
            _consentAccepted = accepted;
            _consentVersion = version;
            if (accepted) _webConsentError = null;
          });
        },
        onSubmit: _onSubmit,
        onBack: () => context.popOrGo('/company-register-step1'),
        onLogoTap: () => context.go('/welcome'),
      );
    }

    return Scaffold(
      backgroundColor: Colors.white,
      body: SafeArea(
        child: Padding(
          padding: EdgeInsets.fromLTRB(24.w, 12.h, 24.w, 18.h),
          child: Form(
            key: _formKey,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: SingleChildScrollView(
                    physics: const BouncingScrollPhysics(),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Image.asset(
                              'assets/logos/logo_for_business.png',
                              width: 160.w,
                              height: 42.h,
                              fit: BoxFit.contain,
                              errorBuilder: (context, error, stackTrace) {
                                return Image.asset(
                                  'assets/logos/logo_secundario.png',
                                  width: 160.w,
                                  height: 42.h,
                                  fit: BoxFit.contain,
                                );
                              },
                            ),
                            const Spacer(),
                            Material(
                              color: Colors.transparent,
                              child: InkWell(
                                onTap: () =>
                                    context.popOrGo('/company-register-step1'),
                                borderRadius: BorderRadius.circular(50.r),
                                child: Container(
                                  width: 38.w,
                                  height: 38.w,
                                  decoration: BoxDecoration(
                                    shape: BoxShape.circle,
                                    border: Border.all(
                                      color: const Color(0xFFD9E2E8),
                                      width: 1.w,
                                    ),
                                  ),
                                  child: Icon(
                                    Icons.arrow_back_rounded,
                                    size: 20.sp,
                                    color: const Color(0xFF667A80),
                                  ),
                                ),
                              ),
                            ),
                          ],
                        ),
                        SizedBox(height: 24.h),
                        Text(
                          'Datos de Contacto',
                          style: GoogleFonts.poppins(
                            fontSize: 24.sp,
                            fontWeight: FontWeight.w600,
                            color: const Color(0xFF0099A8),
                          ),
                        ),
                        SizedBox(height: 6.h),
                        Text(
                          '¿Con quién nos comunicaremos para aprobar la cuenta?',
                          style: GoogleFonts.poppins(
                            fontSize: 13.sp,
                            fontWeight: FontWeight.w400,
                            color: const Color(0xFF85949A),
                          ),
                        ),
                        SizedBox(height: 20.h),
                        const RegistrationProgress(
                          step: 2,
                          stages: ['Empresa', 'Contacto'],
                          description:
                              'Indica quién recibirá la respuesta de coordinación. La solicitud queda sujeta a revisión.',
                        ),
                        const _FieldLabel(text: 'Información del reclutador'),
                        SizedBox(height: 12.h),
                        _FieldLabel(text: 'Nombre del Contacto (*)'),
                        SizedBox(height: 8.h),
                        TextFormField(
                          controller: _contactNameController,
                          textInputAction: TextInputAction.next,
                          style: GoogleFonts.poppins(
                            fontSize: 14.sp,
                            fontWeight: FontWeight.w500,
                            color: const Color(0xFF223238),
                          ),
                          decoration: _fieldDecoration(
                            hintText: 'Ingresa el nombre del reclutador',
                          ),
                          validator: (value) {
                            if (value == null || value.trim().isEmpty) {
                              return 'El nombre del contacto es obligatorio.';
                            }
                            return null;
                          },
                        ),
                        SizedBox(height: 16.h),
                        academicLevelField,
                        SizedBox(height: 16.h),
                        recruiterTitleField,
                        SizedBox(height: 16.h),
                        _FieldLabel(
                          text: 'Teléfono personal del reclutador (*)',
                        ),
                        SizedBox(height: 8.h),
                        Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Expanded(
                              flex: 4,
                              child: DropdownButtonFormField<String>(
                                initialValue: _selectedDialCode,
                                icon: Icon(
                                  Icons.keyboard_arrow_down_rounded,
                                  color: const Color(0xFF8B98A0),
                                  size: 20.sp,
                                ),
                                dropdownColor: Colors.white,
                                isExpanded: true,
                                decoration: _fieldDecoration(hintText: '')
                                    .copyWith(
                                      contentPadding: EdgeInsets.symmetric(
                                        horizontal: 12.w,
                                        vertical: 14.h,
                                      ),
                                    ),
                                items: _countryPrefixes.map((country) {
                                  return DropdownMenuItem<String>(
                                    value: country['code'],
                                    child: Text(
                                      '${country['flag']} ${country['code']}',
                                      style: GoogleFonts.poppins(
                                        fontSize: 13.sp,
                                        fontWeight: FontWeight.w500,
                                        color: const Color(0xFF223238),
                                      ),
                                    ),
                                  );
                                }).toList(),
                                onChanged: (value) {
                                  if (value != null) {
                                    setState(() {
                                      _selectedDialCode = value;
                                    });
                                  }
                                },
                              ),
                            ),
                            SizedBox(width: 8.w),
                            Expanded(
                              flex: 6,
                              child: Semantics(
                                label: 'Teléfono personal del reclutador',
                                child: TextFormField(
                                  controller: _phoneController,
                                  keyboardType: TextInputType.phone,
                                  textInputAction: TextInputAction.next,
                                  maxLength: 8,
                                  inputFormatters: [
                                    FilteringTextInputFormatter.digitsOnly,
                                  ],
                                  style: GoogleFonts.poppins(
                                    fontSize: 14.sp,
                                    fontWeight: FontWeight.w500,
                                    color: const Color(0xFF223238),
                                  ),
                                  decoration: _fieldDecoration(
                                    hintText: '88888888',
                                  ).copyWith(counterText: ''),
                                  validator: (value) {
                                    if (value == null || value.trim().isEmpty) {
                                      return 'El teléfono es obligatorio.';
                                    }
                                    if (value.trim().length != 8) {
                                      return 'Debe tener exactamente 8 dígitos.';
                                    }
                                    return null;
                                  },
                                ),
                              ),
                            ),
                          ],
                        ),
                        SizedBox(height: 16.h),
                        const _FieldLabel(text: 'Información de la empresa'),
                        SizedBox(height: 12.h),
                        _FieldLabel(text: 'Correo corporativo (*)'),
                        SizedBox(height: 8.h),
                        TextFormField(
                          controller: _corporateEmailController,
                          keyboardType: TextInputType.emailAddress,
                          decoration: _fieldDecoration(
                            hintText: 'correo@empresa.com',
                          ),
                          validator: (value) =>
                              _emailRegex.hasMatch(value?.trim() ?? '')
                              ? null
                              : 'Ingresa un correo corporativo válido.',
                        ),
                        SizedBox(height: 16.h),
                        corporatePhoneFields,
                        SizedBox(height: 16.h),
                        _FieldLabel(text: 'Ubicación (Departamento) (*)'),
                        SizedBox(height: 8.h),
                        DepartmentLocationField(
                          singleFocusSemantics: kIsWeb,
                          controller: _locationController,
                          builder: (context, controller, focusNode) {
                            return TextFormField(
                              controller: controller,
                              focusNode: focusNode,
                              textInputAction: TextInputAction.next,
                              style: GoogleFonts.poppins(
                                fontSize: 14.sp,
                                fontWeight: FontWeight.w500,
                                color: const Color(0xFF223238),
                              ),
                              decoration: _fieldDecoration(
                                hintText: 'Ej: Managua, Nicaragua',
                              ),
                              validator: (value) {
                                if (value == null || value.trim().isEmpty) {
                                  return 'La ubicación (departamento) es obligatoria.';
                                }
                                return null;
                              },
                            );
                          },
                          itemBuilder: (context, suggestion) {
                            return ListTile(
                              dense: true,
                              leading: Icon(
                                Icons.location_on,
                                color: const Color(0xFF0099A8),
                                size: 16.sp,
                              ),
                              title: Text(
                                suggestion,
                                style: GoogleFonts.poppins(
                                  fontSize: 13.sp,
                                  fontWeight: FontWeight.w500,
                                  color: const Color(0xFF223238),
                                ),
                              ),
                            );
                          },
                          onSelected: (suggestion) {
                            _locationController.text = suggestion;
                            FocusScope.of(context).unfocus();
                          },
                          hideOnEmpty: true,
                        ),
                        SizedBox(height: 16.h),
                        _FieldLabel(
                          text: 'Dirección específica de oficinas (*)',
                        ),
                        SizedBox(height: 8.h),
                        TextFormField(
                          controller: _officeAddressController,
                          maxLines: 2,
                          textInputAction: TextInputAction.done,
                          style: GoogleFonts.poppins(
                            fontSize: 14.sp,
                            fontWeight: FontWeight.w500,
                            color: const Color(0xFF223238),
                          ),
                          decoration: _fieldDecoration(
                            hintText: 'Ej: Km 7 carretera Masaya, Edificio B',
                          ),
                          validator: (value) {
                            if (value == null || value.trim().isEmpty) {
                              return 'La dirección de oficinas es obligatoria.';
                            }
                            return null;
                          },
                        ),
                        const SizedBox(height: 24),
                        const Text(
                          'Privacidad del piloto',
                          style: TextStyle(fontWeight: FontWeight.w600),
                        ),
                        const SizedBox(height: 8),
                        const Text(
                          'Los datos de la empresa y su contacto se usarán para gestionar la cuenta, sus oportunidades y postulaciones durante el piloto. Coordinación revisará el registro. La empresa debe tratar de forma confidencial los datos de candidatos y acceder únicamente a las postulaciones de sus vacantes. Los cambios se conservarán en el historial para dar trazabilidad.',
                        ),
                        PrivacyConsentField(
                          onChanged: (accepted, version) => setState(() {
                            _consentAccepted = accepted;
                            _consentVersion = version;
                          }),
                        ),
                      ],
                    ),
                  ),
                ),
                SizedBox(height: 16.h),
                SizedBox(
                  width: double.infinity,
                  height: 52.h,
                  child: ElevatedButton(
                    onPressed: _onSubmit,
                    style: ElevatedButton.styleFrom(
                      backgroundColor: const Color(0xFF0099A8),
                      foregroundColor: Colors.white,
                      elevation: 0,
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(12.r),
                      ),
                    ),
                    child: Text(
                      'Enviar Solicitud de Registro',
                      style: GoogleFonts.poppins(
                        fontSize: 16.sp,
                        fontWeight: FontWeight.w700,
                        color: Colors.white,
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

class _FieldLabel extends StatelessWidget {
  const _FieldLabel({required this.text});

  final String text;

  @override
  Widget build(BuildContext context) {
    return Text(
      text,
      style: GoogleFonts.poppins(
        fontSize: 14.sp,
        fontWeight: FontWeight.w600,
        color: const Color(0xFF0099A8),
      ),
    );
  }
}
