import '../widgets/registration_progress.dart';
import '../widgets/v2_student_auth_views.dart';
import 'package:bolsa_trabajo_uam/core/navigation_back.dart';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';
import 'package:dio/dio.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/widgets/privacy_notice_link.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:go_router/go_router.dart';
import 'package:google_fonts/google_fonts.dart';

import 'package:bolsa_trabajo_uam/core/theme.dart';
import 'package:bolsa_trabajo_uam/features/auth/domain/registration_validation.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/providers/student_registration_provider.dart';
import '../../../student/data/personal_profile.dart';
import '../../../student/presentation/widgets/personal_disclosure_input.dart';
import '../../data/registration_service.dart';

/// Registro — correo institucional y contraseña después de consultar el CIF
/// Progressive unlock based on valid institutional `@uamv.edu.ni` email syntax.
class RegisterAuthScreen extends ConsumerStatefulWidget {
  const RegisterAuthScreen({super.key});

  @override
  ConsumerState<RegisterAuthScreen> createState() => _RegisterAuthScreenState();
}

class _RegisterAuthScreenState extends ConsumerState<RegisterAuthScreen> {
  final _formKey = GlobalKey<FormState>();
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();

  bool _consentAccepted = false;
  String _consentVersion = '';
  bool _isEmailValid = false;
  bool _obscureText = true;
  String? _webConsentError;
  final _personalRequest = CancelToken();
  late final Future<Map<String, String?>?> _personalOptions;
  final _personal = <String, Map<String, String>>{};
  String _emailScope = '';
  int _personalEpoch = 0;

  String? _validateEmail(String? value) => validateRegistrationEmail(value);

  String? _validatePassword(String? value) {
    if (value == null ||
        value.length < 8 ||
        !RegExp(r'[A-Z]').hasMatch(value) ||
        !RegExp(r'[0-9]').hasMatch(value) ||
        !RegExp(r'[^A-Za-z0-9\s]').hasMatch(value)) {
      return 'La contraseña es demasiado corta.\nPor favor, ingresa al menos 8 caracteres.';
    }
    return null;
  }

  @override
  void initState() {
    super.initState();
    final data = ref.read(studentRegistrationProvider);
    _emailController.text = data.email;
    _isEmailValid = isValidInstitutionalRegistrationEmail(data.email);
    _emailScope = normalizeRegistrationEmail(data.email);
    _personalOptions = ref
        .read(registrationServiceProvider)
        .personalInformationOptions(_personalRequest);
  }

  @override
  void dispose() {
    _personalRequest.cancel();
    _emailController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  void _onEmailChanged(String value) {
    final isValid = isValidInstitutionalRegistrationEmail(value);
    final nextScope = normalizeRegistrationEmail(value);
    if (isValid != _isEmailValid ||
        (_personal.isNotEmpty && nextScope != _emailScope)) {
      setState(() {
        _isEmailValid = isValid;
        if (nextScope != _emailScope) {
          _personal.clear();
          _personalEpoch++;
        }
      });
    }
    _emailScope = nextScope;
  }

  void _onContinuePressed() {
    if (!_consentAccepted) {
      if (kIsWeb) {
        setState(
          () => _webConsentError =
              'Lee y acepta el aviso de privacidad para crear tu cuenta.',
        );
        return;
      }
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text(
            'Lee y acepta el aviso de privacidad para crear tu cuenta.',
          ),
        ),
      );
      return;
    }
    if (kIsWeb && _webConsentError != null) {
      setState(() => _webConsentError = null);
    }
    if (_formKey.currentState!.validate()) {
      // Save to provider
      ref
          .read(studentRegistrationProvider.notifier)
          .updateAuth(
            email: normalizeRegistrationEmail(_emailController.text),
            password: _passwordController.text,
            consentAccepted: _consentAccepted,
            consentVersion: _consentVersion,
            personalDraft: _personal.isEmpty ? null : Map.of(_personal),
          );

      setState(() {
        _personal.clear();
        _personalEpoch++;
      });
      context.push('/register-result');
    }
  }

  @override
  Widget build(BuildContext context) {
    ref.listen(
      studentRegistrationProvider.select((data) => (data.cif, data.role)),
      (_, _) {
        setState(() {
          _personal.clear();
          _personalEpoch++;
        });
      },
    );
    final personalFields = FutureBuilder<Map<String, String?>?>(
      future: _personalOptions,
      builder: (context, snapshot) {
        final purposes = snapshot.data;
        return Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text(
              'Información personal opcional',
              style: TextStyle(fontWeight: FontWeight.w600),
            ),
            const SizedBox(height: 8),
            if (purposes == null)
              const Text(
                'Puedes completar tus datos opcionales desde Mi perfil → Información personal cuando esté disponible.',
              )
            else ...[
              const Text(
                'Etnicidad y discapacidad quedan reservadas para ti y la administración autorizada.',
              ),
              for (final field in personalDisclosureFields)
                Padding(
                  padding: const EdgeInsets.only(top: 12),
                  child: PersonalDisclosureInput(
                    key: ValueKey((field, _personalEpoch)),
                    field: field,
                    value: _personal[field],
                    purpose: purposes[field],
                    onChanged: (value) => setState(() {
                      if (value == null) {
                        _personal.remove(field);
                      } else {
                        _personal[field] = value;
                      }
                    }),
                  ),
                ),
            ],
          ],
        );
      },
    );
    if (kIsWeb) {
      final isAlumni = ref.read(studentRegistrationProvider).role == 'ALUMNI';
      return V2StudentRegisterAuthView(
        formKey: _formKey,
        isAlumni: isAlumni,
        emailController: _emailController,
        passwordController: _passwordController,
        isEmailValid: _isEmailValid,
        obscurePassword: _obscureText,
        emailValidator: _validateEmail,
        passwordValidator: _validatePassword,
        onEmailChanged: _onEmailChanged,
        onToggleObscure: () => setState(() => _obscureText = !_obscureText),
        consentField: PrivacyConsentField(
          onChanged: (accepted, version) => setState(() {
            _consentAccepted = accepted;
            _consentVersion = version;
            if (accepted) _webConsentError = null;
          }),
        ),
        personalFields: personalFields,
        inlineError: _webConsentError,
        onContinue: _onContinuePressed,
        onClose: () => context.popOrGo('/register-cif'),
        onLogoTap: () => context.go('/welcome'),
      );
    }

    // Shared input styles matching the registration flow
    final standardBorderBorder = OutlineInputBorder(
      borderRadius: BorderRadius.circular(12.r),
      borderSide: BorderSide(color: Colors.grey.shade300),
    );

    final focusedBorder = OutlineInputBorder(
      borderRadius: BorderRadius.circular(12.r),
      borderSide: const BorderSide(color: AppTheme.primaryColor, width: 2),
    );

    final errorBorder = OutlineInputBorder(
      borderRadius: BorderRadius.circular(12.r),
      borderSide: const BorderSide(color: Color(0xFFFF3B30), width: 1.5),
    );

    final focusedErrorBorder = OutlineInputBorder(
      borderRadius: BorderRadius.circular(12.r),
      borderSide: const BorderSide(color: Color(0xFFFF3B30), width: 2),
    );

    return Scaffold(
      backgroundColor: Colors.white,
      body: SafeArea(
        child: SingleChildScrollView(
          physics: const BouncingScrollPhysics(),
          child: Padding(
            padding: EdgeInsets.symmetric(horizontal: 24.w),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                SizedBox(height: 24.h),

                // ── Top Header ──
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Transform.translate(
                      offset: Offset(-6.w, 0),
                      child: Image.asset(
                        'assets/logos/logo_secundario.png',
                        height: 26.h,
                        fit: BoxFit.contain,
                      ),
                    ),
                    Material(
                      color: Colors.transparent,
                      child: InkWell(
                        onTap: () => context.popOrGo('/register-cif'),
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
                            Icons.close_rounded,
                            size: 20.sp,
                            color: const Color(0xFF667A80),
                          ),
                        ),
                      ),
                    ),
                  ],
                ),

                SizedBox(height: 32.h),

                const RegistrationProgress(
                  step: 2,
                  stages: [
                    'Identificación',
                    'Cuenta',
                    'Verificación',
                    'Tu perfil',
                  ],
                  description:
                      'Define tu acceso. Después confirmaremos tu correo con un código.',
                ),
                // ── Dynamic Title ──
                AnimatedSwitcher(
                  duration: const Duration(milliseconds: 300),
                  child: Align(
                    key: ValueKey(_isEmailValid),
                    alignment: Alignment.centerLeft,
                    child: Text(
                      _isEmailValid
                          ? 'Define tu contraseña aquí'
                          : 'Agrega tu correo institucional',
                      style: GoogleFonts.poppins(
                        fontSize: 26.sp,
                        fontWeight: FontWeight.w600,
                        color: AppTheme.primaryColor,
                      ),
                    ),
                  ),
                ),

                SizedBox(height: 32.h),

                // ── Form ──
                Form(
                  key: _formKey,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      // --- Email Field ---
                      Text(
                        'Correo institucional',
                        style: GoogleFonts.poppins(
                          fontSize: 14.sp,
                          fontWeight: FontWeight.w500,
                          color: Colors.black87,
                        ),
                      ),
                      SizedBox(height: 8.h),
                      TextFormField(
                        controller: _emailController,
                        autofillHints: kIsWeb
                            ? const [AutofillHints.email]
                            : null,
                        textInputAction: kIsWeb ? TextInputAction.next : null,
                        keyboardType: TextInputType.emailAddress,
                        onChanged: _onEmailChanged,
                        style: GoogleFonts.poppins(fontSize: 15.sp),
                        decoration: InputDecoration(
                          hintText: 'nombre@uamv.edu.ni',
                          hintStyle: GoogleFonts.poppins(
                            color: Colors.grey.shade400,
                            fontSize: 14.sp,
                          ),
                          helperText: invalidInstitutionalEmailMessage,
                          helperMaxLines: 2,
                          contentPadding: EdgeInsets.symmetric(
                            horizontal: 16.w,
                            vertical: 16.h,
                          ),
                          border: standardBorderBorder,
                          enabledBorder: standardBorderBorder,
                          focusedBorder: focusedBorder,
                          errorBorder: errorBorder,
                          focusedErrorBorder: focusedErrorBorder,
                          errorStyle: GoogleFonts.poppins(
                            color: const Color(0xFFFF3B30),
                            fontSize: 12.sp,
                            height: 1.2,
                          ),
                          errorMaxLines: 5,
                        ),
                        autovalidateMode: AutovalidateMode.onUserInteraction,
                        validator: _validateEmail,
                      ),

                      // --- Password Field (Progressive Reveal) ---
                      if (_isEmailValid) ...[
                        SizedBox(height: 24.h),
                        Text(
                          'Contraseña',
                          style: GoogleFonts.poppins(
                            fontSize: 14.sp,
                            fontWeight: FontWeight.w500,
                            color: Colors.black87,
                          ),
                        ),
                        SizedBox(height: 8.h),
                        TextFormField(
                              controller: _passwordController,
                              autofillHints: kIsWeb
                                  ? const [AutofillHints.newPassword]
                                  : null,
                              textInputAction: kIsWeb
                                  ? TextInputAction.done
                                  : null,
                              obscureText: _obscureText,
                              style: GoogleFonts.poppins(fontSize: 15.sp),
                              decoration: InputDecoration(
                                hintText: '********',
                                hintStyle: GoogleFonts.poppins(
                                  color: Colors.grey.shade400,
                                  fontSize: 14.sp,
                                ),
                                contentPadding: EdgeInsets.symmetric(
                                  horizontal: 16.w,
                                  vertical: 16.h,
                                ),
                                suffixIcon: Padding(
                                  padding: EdgeInsets.only(right: 12.w),
                                  child: Column(
                                    mainAxisAlignment: MainAxisAlignment.center,
                                    children: [
                                      GestureDetector(
                                        onTap: () {
                                          setState(
                                            () => _obscureText = !_obscureText,
                                          );
                                        },
                                        child: Text(
                                          _obscureText ? 'Mostrar' : 'Ocultar',
                                          style: GoogleFonts.poppins(
                                            fontSize: 12.sp,
                                            fontWeight: FontWeight.w600,
                                            color: AppTheme.primaryColor,
                                          ),
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                                border: standardBorderBorder,
                                enabledBorder: standardBorderBorder,
                                focusedBorder: focusedBorder,
                                errorBorder: errorBorder,
                                focusedErrorBorder: focusedErrorBorder,
                                errorStyle: GoogleFonts.poppins(
                                  color: const Color(0xFFFF3B30),
                                  fontSize: 12.sp,
                                ),
                                errorMaxLines: 3,
                              ),
                              validator: (value) {
                                if (value == null ||
                                    value.length < 8 ||
                                    !RegExp(r'[A-Z]').hasMatch(value) ||
                                    !RegExp(r'[0-9]').hasMatch(value) ||
                                    !RegExp(
                                      r'[^A-Za-z0-9\s]',
                                    ).hasMatch(value)) {
                                  return 'La contraseña es demasiado corta.\nPor favor, ingresa al menos 8 caracteres.';
                                }
                                return null;
                              },
                            )
                            .animate()
                            .fadeIn(duration: 400.ms)
                            .slideY(begin: 0.2, end: 0, curve: Curves.easeOut),
                        SizedBox(height: 8.h),
                        // Help text
                        Text(
                          'Mínimo 8 caracteres, mayúscula, número y símbolo.',
                          style: GoogleFonts.poppins(
                            fontSize: 12.sp,
                            color: Colors.grey.shade500,
                          ),
                        ).animate().fadeIn(duration: 600.ms),
                      ],
                    ],
                  ),
                ),

                SizedBox(height: 40.h),

                const Text(
                  'Aviso de privacidad del piloto',
                  style: TextStyle(fontWeight: FontWeight.w600),
                ),
                const SizedBox(height: 8),
                const Text(
                  'Usaremos tus datos académicos, contacto y CV para gestionar oportunidades y postulaciones del piloto. Las empresas verán el CV de las postulaciones que envíes; coordinación revisará la elegibilidad y las solicitudes de egresados. El historial conservará las versiones y documentos enviados para dar trazabilidad. La ayuda para postular se activa de forma voluntaria y usa reglas locales.',
                ),
                PrivacyConsentField(
                  onChanged: (accepted, version) => setState(() {
                    _consentAccepted = accepted;
                    _consentVersion = version;
                  }),
                ),
                const SizedBox(height: 16),
                personalFields,
                const SizedBox(height: 16),
                // ── Continue Button ──
                SizedBox(
                  width: double.infinity,
                  height: 52.h,
                  child: ElevatedButton(
                    onPressed: _onContinuePressed,
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppTheme.primaryColor,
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
                        fontWeight: FontWeight.bold,
                        color: Colors.white,
                      ),
                    ),
                  ),
                ),
                SizedBox(height: 24.h),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
