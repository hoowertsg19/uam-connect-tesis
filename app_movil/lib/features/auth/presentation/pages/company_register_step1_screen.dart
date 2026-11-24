import '../../domain/registration_validation.dart';
import '../widgets/registration_progress.dart';
import '../widgets/v2_company_auth_views.dart';
import 'package:bolsa_trabajo_uam/core/navigation_back.dart';
import 'package:bolsa_trabajo_uam/core/widgets/company_sector_catalog.dart';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:go_router/go_router.dart';
import 'package:google_fonts/google_fonts.dart';

import 'package:bolsa_trabajo_uam/features/auth/presentation/providers/company_registration_provider.dart';

class CompanyRegisterStep1Screen extends ConsumerStatefulWidget {
  const CompanyRegisterStep1Screen({super.key});

  @override
  ConsumerState<CompanyRegisterStep1Screen> createState() =>
      _CompanyRegisterStep1ScreenState();
}

class _CompanyRegisterStep1ScreenState
    extends ConsumerState<CompanyRegisterStep1Screen> {
  final GlobalKey<FormState> _formKey = GlobalKey<FormState>();
  final TextEditingController _companyNameController = TextEditingController();
  final TextEditingController _nifController = TextEditingController();
  final TextEditingController _descriptionController = TextEditingController();

  String? _selectedSector;

  @override
  void initState() {
    super.initState();
    final CompanyRegistrationState current = ref.read(
      companyRegistrationProvider,
    );
    _companyNameController.text = current.companyName;
    _nifController.text = current.nif;
    _descriptionController.text = current.description;
    _selectedSector = current.sector.isEmpty ? null : current.sector;
  }

  @override
  void dispose() {
    _companyNameController.dispose();
    _nifController.dispose();
    _descriptionController.dispose();
    super.dispose();
  }

  Future<void> _openSectorSheet(
    FormFieldState<String> fieldState,
    List<String> sectors,
  ) async {
    final String? selected = await showModalBottomSheet<String>(
      context: context,
      backgroundColor: Colors.white,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(22.r)),
      ),
      builder: (context) {
        return SafeArea(
          child: Padding(
            padding: EdgeInsets.fromLTRB(20.w, 12.h, 20.w, 16.h),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Container(
                  width: 42.w,
                  height: 4.h,
                  decoration: BoxDecoration(
                    color: const Color(0xFFE3E8EB),
                    borderRadius: BorderRadius.circular(50.r),
                  ),
                ),
                SizedBox(height: 14.h),
                Text(
                  'Selecciona un sector',
                  style: GoogleFonts.poppins(
                    fontSize: 16.sp,
                    fontWeight: FontWeight.w600,
                    color: const Color(0xFF1A3237),
                  ),
                ),
                SizedBox(height: 8.h),
                Flexible(
                  child: ListView.separated(
                    shrinkWrap: true,
                    itemCount: sectors.length,
                    separatorBuilder: (context, index) =>
                        Divider(height: 1.h, color: const Color(0xFFF0F3F5)),
                    itemBuilder: (context, index) {
                      final String sector = sectors[index];
                      return ListTile(
                        contentPadding: EdgeInsets.symmetric(horizontal: 4.w),
                        title: Text(
                          sector,
                          style: GoogleFonts.poppins(
                            fontSize: 14.sp,
                            fontWeight: FontWeight.w500,
                            color: const Color(0xFF253B40),
                          ),
                        ),
                        onTap: () => Navigator.of(context).pop(sector),
                      );
                    },
                  ),
                ),
              ],
            ),
          ),
        );
      },
    );

    if (!mounted || !fieldState.mounted || selected == null) {
      return;
    }

    setState(() {
      _selectedSector = selected;
    });
    fieldState.didChange(selected);
  }

  void _onContinue() {
    final bool isValid = _formKey.currentState?.validate() ?? false;
    if (!isValid || !ref.read(companySectorsProvider).hasValue) {
      return;
    }

    ref
        .read(companyRegistrationProvider.notifier)
        .updateStep1(
          companyName: _companyNameController.text.trim(),
          nif: normalizeNicaraguaNif(_nifController.text),
          sector: _selectedSector?.trim() ?? '',
          description: _descriptionController.text.trim(),
        );

    context.push('/company-register-step2');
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

  @override
  Widget build(BuildContext context) {
    final catalog = ref.watch(companySectorsProvider);
    final sectors = companySectorOptions(catalog, current: _selectedSector);
    final feedback = CompanySectorCatalogFeedback(
      catalog: catalog,
      onRetry: () => ref.invalidate(companySectorsProvider),
    );
    if (kIsWeb) {
      return V2CompanyRegisterStep1View(
        formKey: _formKey,
        companyNameController: _companyNameController,
        nifController: _nifController,
        descriptionController: _descriptionController,
        sectors: sectors,
        sectorsReady: catalog.hasValue,
        sectorFeedback: feedback,
        selectedSector: _selectedSector,
        onSectorChanged: (value) {
          setState(() => _selectedSector = value);
        },
        onContinue: _onContinue,
        onBack: () => context.popOrGo('/company-terms'),
        onLogoTap: () => context.go('/welcome'),
      );
    }

    return Scaffold(
      backgroundColor: Colors.white,
      body: SafeArea(
        child: Padding(
          padding: EdgeInsets.fromLTRB(24.w, 12.h, 24.w, 18.h),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Image.asset(
                    'assets/logos/logo_secundario.png',
                    height: 42.h,
                    fit: BoxFit.contain,
                  ),
                  const Spacer(),
                  Material(
                    color: Colors.transparent,
                    child: InkWell(
                      onTap: () => context.popOrGo('/company-terms'),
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
                'Perfil de la Empresa',
                style: GoogleFonts.poppins(
                  fontSize: 24.sp,
                  fontWeight: FontWeight.w600,
                  color: const Color(0xFF0099A8),
                ),
              ),
              SizedBox(height: 20.h),
              Expanded(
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
                              const RegistrationProgress(
                                step: 1,
                                stages: ['Empresa', 'Contacto'],
                                description:
                                    'Completa los datos de la empresa. Después te pediremos un contacto.',
                              ),
                              _FieldLabel(text: 'Nombre de la Empresa (*)'),
                              SizedBox(height: 8.h),
                              TextFormField(
                                controller: _companyNameController,
                                textInputAction: TextInputAction.next,
                                style: GoogleFonts.poppins(
                                  fontSize: 14.sp,
                                  fontWeight: FontWeight.w500,
                                  color: const Color(0xFF223238),
                                ),
                                decoration: _fieldDecoration(
                                  hintText: 'Ingresa el nombre de la empresa',
                                ),
                                validator: (value) {
                                  if (value == null || value.trim().isEmpty) {
                                    return 'El nombre de la empresa es obligatorio.';
                                  }
                                  return null;
                                },
                              ),
                              SizedBox(height: 16.h),
                              _FieldLabel(text: 'NIF (*)'),
                              SizedBox(height: 8.h),
                              TextFormField(
                                controller: _nifController,
                                keyboardType: TextInputType.text,
                                textInputAction: TextInputAction.next,
                                style: GoogleFonts.poppins(
                                  fontSize: 14.sp,
                                  fontWeight: FontWeight.w500,
                                  color: const Color(0xFF223238),
                                ),
                                decoration: _fieldDecoration(
                                  hintText: 'Ej: J0310000004340',
                                ),
                                validator: validateNicaraguaNif,
                              ),
                              SizedBox(height: 16.h),
                              _FieldLabel(text: 'Sector (*)'),
                              SizedBox(height: 8.h),
                              FormField<String>(
                                initialValue: _selectedSector,
                                validator: (value) {
                                  if (value == null || value.trim().isEmpty) {
                                    return 'Selecciona un sector.';
                                  }
                                  return null;
                                },
                                builder: (fieldState) {
                                  final bool hasError = fieldState.hasError;
                                  return Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      InkWell(
                                        borderRadius: BorderRadius.circular(
                                          12.r,
                                        ),
                                        splashFactory: NoSplash.splashFactory,
                                        onTap: catalog.hasValue
                                            ? () => _openSectorSheet(
                                                fieldState,
                                                sectors,
                                              )
                                            : null,
                                        child: Container(
                                          width: double.infinity,
                                          padding: EdgeInsets.symmetric(
                                            horizontal: 14.w,
                                            vertical: 14.h,
                                          ),
                                          decoration: BoxDecoration(
                                            color: Colors.white,
                                            borderRadius: BorderRadius.circular(
                                              12.r,
                                            ),
                                            border: Border.all(
                                              color: hasError
                                                  ? const Color(0xFFFF3B30)
                                                  : const Color(0xFFD9E2E8),
                                              width: hasError ? 1.2.w : 1.w,
                                            ),
                                          ),
                                          child: Row(
                                            children: [
                                              Expanded(
                                                child: Text(
                                                  _selectedSector ??
                                                      'Selecciona un sector',
                                                  style: GoogleFonts.poppins(
                                                    fontSize: 14.sp,
                                                    fontWeight: FontWeight.w500,
                                                    color:
                                                        _selectedSector == null
                                                        ? const Color(
                                                            0xFFA4A4A4,
                                                          )
                                                        : const Color(
                                                            0xFF223238,
                                                          ),
                                                  ),
                                                ),
                                              ),
                                              Icon(
                                                Icons
                                                    .keyboard_arrow_down_rounded,
                                                size: 22.sp,
                                                color: const Color(0xFF8B98A0),
                                              ),
                                            ],
                                          ),
                                        ),
                                      ),
                                      if (hasError)
                                        Padding(
                                          padding: EdgeInsets.only(
                                            left: 4.w,
                                            top: 6.h,
                                          ),
                                          child: Text(
                                            fieldState.errorText ?? '',
                                            style: GoogleFonts.poppins(
                                              fontSize: 11.sp,
                                              fontWeight: FontWeight.w500,
                                              color: const Color(0xFFFF3B30),
                                            ),
                                          ),
                                        ),
                                    ],
                                  );
                                },
                              ),
                              SizedBox(height: 16.h),
                              feedback,
                              _FieldLabel(text: 'Descripción (Opcional)'),
                              SizedBox(height: 8.h),
                              TextFormField(
                                controller: _descriptionController,
                                maxLines: 4,
                                textInputAction: TextInputAction.newline,
                                style: GoogleFonts.poppins(
                                  fontSize: 14.sp,
                                  fontWeight: FontWeight.w500,
                                  color: const Color(0xFF223238),
                                ),
                                decoration: _fieldDecoration(
                                  hintText:
                                      'Breve descripción de la empresa o enlace a su sitio web...',
                                ),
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
                          onPressed: _onContinue,
                          style: ElevatedButton.styleFrom(
                            backgroundColor: const Color(0xFF0099A8),
                            foregroundColor: Colors.white,
                            elevation: 0,
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(12.r),
                            ),
                          ),
                          child: Text(
                            'Continuar',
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
            ],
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
