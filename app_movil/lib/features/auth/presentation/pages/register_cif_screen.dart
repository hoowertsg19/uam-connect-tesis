import '../widgets/registration_progress.dart';
import '../widgets/v2_student_auth_views.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:go_router/go_router.dart';
import 'package:google_fonts/google_fonts.dart';

import 'package:bolsa_trabajo_uam/core/theme.dart';
import 'package:bolsa_trabajo_uam/features/auth/data/registration_service.dart';
import 'package:bolsa_trabajo_uam/features/auth/domain/registration_validation.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/providers/student_registration_provider.dart';

/// Registro — primer paso: consulta del CIF
class RegisterCifScreen extends ConsumerStatefulWidget {
  const RegisterCifScreen({super.key});

  @override
  ConsumerState<RegisterCifScreen> createState() => _RegisterCifScreenState();
}

class _RegisterCifScreenState extends ConsumerState<RegisterCifScreen> {
  final _formKey = GlobalKey<FormState>();
  final _cifController = TextEditingController();

  bool _checking = false;
  String? _checkError;
  bool _mayRequestAlumniReview = false;

  @override
  void initState() {
    super.initState();
    _cifController.text = ref.read(studentRegistrationProvider).cif;
  }

  @override
  void dispose() {
    _cifController.dispose();
    super.dispose();
  }

  Future<void> _onContinuePressed() async {
    if (_checking || !_formKey.currentState!.validate()) return;
    setState(() {
      _checking = true;
      _checkError = null;
      _mayRequestAlumniReview = false;
    });
    try {
      final check = await ref
          .read(registrationServiceProvider)
          .checkCif(_cifController.text);
      if (!mounted) return;
      if (!check.eligible) {
        setState(() {
          _mayRequestAlumniReview = check.mayRequestAlumniReview;
          _checkError = check.mayRequestAlumniReview
              ? 'No encontramos tu CIF en el padrón. Si eres egresado, puedes solicitar revisión individual de coordinación.'
              : 'Este CIF no está habilitado en el padrón institucional. Contacta a coordinación.';
        });
        return;
      }
      if (check.academicStatus != 'STUDENT' &&
          check.academicStatus != 'ALUMNI') {
        throw Exception('No se pudo confirmar tu condición académica.');
      }
      _continueWithRole(check.academicStatus!);
    } catch (error) {
      if (mounted) {
        setState(
          () => _checkError = error.toString().replaceFirst('Exception: ', ''),
        );
      }
    } finally {
      if (mounted) setState(() => _checking = false);
    }
  }

  void _continueWithRole(String role) {
    ref
        .read(studentRegistrationProvider.notifier)
        .updateInstitutionalCheck(cif: _cifController.text.trim(), role: role);
    context.push(
      ref.read(studentRegistrationProvider).reviewToken.isEmpty
          ? '/register-auth'
          : '/register-name',
    );
  }

  @override
  Widget build(BuildContext context) {
    if (kIsWeb) {
      return V2StudentRegisterCifView(
        formKey: _formKey,
        cifController: _cifController,
        validator: validateRegistrationCif,
        checking: _checking,
        checkError: _checkError,
        mayRequestAlumniReview: _mayRequestAlumniReview,
        onContinue: _onContinuePressed,
        onAlumniReview: () => _continueWithRole('ALUMNI'),
        onClose: () {
          if (context.canPop()) {
            context.pop();
          } else {
            context.go('/login');
          }
        },
        onLogoTap: () => context.go('/welcome'),
      );
    }

    // Standard OutlineInputBorder for unselected & valid fields
    final standardBorderBorder = OutlineInputBorder(
      borderRadius: BorderRadius.circular(12.r),
      borderSide: BorderSide(color: Colors.grey.shade300),
    );

    // Focused border for valid fields
    final focusedBorder = OutlineInputBorder(
      borderRadius: BorderRadius.circular(12.r),
      borderSide: const BorderSide(color: AppTheme.primaryColor, width: 2),
    );

    // Error border configuration corresponding to strict UI demands
    final errorBorder = OutlineInputBorder(
      borderRadius: BorderRadius.circular(12.r),
      borderSide: const BorderSide(color: Color(0xFFFF3B30), width: 1.5),
    );
    final focusedErrorBorder = OutlineInputBorder(
      borderRadius: BorderRadius.circular(12.r),
      borderSide: const BorderSide(color: Color(0xFFFF3B30), width: 2),
    );

    final errorStyle = GoogleFonts.poppins(
      color: const Color(0xFFFF3B30),
      fontSize: 12.sp,
      fontWeight: FontWeight.w500,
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

                // ── Top Header (Logo & Close Button) ──
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Transform.translate(
                      offset: Offset(-6.w, 0),
                      child: Image.asset(
                        'assets/logos/logo_secundario.png', // Fallback to secundario pending horizontal asset validation
                        height: 26.h,
                        fit: BoxFit.contain,
                        errorBuilder: (context, error, stackTrace) => SizedBox(
                          height: 120.h,
                          child: const Icon(Icons.school_outlined),
                        ),
                      ),
                    ),
                    Material(
                      color: Colors.transparent,
                      child: InkWell(
                        onTap: () {
                          if (context.canPop()) {
                            context.pop();
                          } else {
                            context.go('/login');
                          }
                        },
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

                SizedBox(height: 40.h),

                // ── Screen Title ──
                const RegistrationProgress(
                  step: 1,
                  stages: [
                    'Identificación',
                    'Cuenta',
                    'Verificación',
                    'Tu perfil',
                  ],
                  description:
                      'Usa el CIF que aparece en tu carné o registro académico UAM.',
                ),
                Text(
                  'Ingresa tu CIF',
                  style: GoogleFonts.poppins(
                    fontSize: 24.sp,
                    fontWeight: FontWeight.w600,
                    color: AppTheme.primaryColor,
                  ),
                ),

                SizedBox(height: 32.h),

                // ── Registration Form ──
                Form(
                  key: _formKey,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      // --- CIF Field ---
                      Text(
                        'CIF',
                        style: GoogleFonts.poppins(
                          fontSize: 14.sp,
                          fontWeight: FontWeight.w500,
                          color: Colors.black87,
                        ),
                      ),
                      SizedBox(height: 8.h),
                      TextFormField(
                        enabled: !_checking,
                        controller: _cifController,
                        keyboardType: TextInputType.number,
                        maxLength: 8, // Length restriction
                        // Limit input specifically to numbers
                        inputFormatters: [
                          FilteringTextInputFormatter.digitsOnly,
                        ],
                        style: GoogleFonts.poppins(fontSize: 15.sp),
                        decoration: InputDecoration(
                          counterText:
                              '', // Remove character counter string entirely
                          hintText: 'Ej. 21012247',
                          hintStyle: GoogleFonts.poppins(
                            color: Colors.grey.shade400,
                            fontSize: 14.sp,
                          ),
                          contentPadding: EdgeInsets.symmetric(
                            horizontal: 16.w,
                            vertical: 16.h,
                          ),
                          border: standardBorderBorder,
                          enabledBorder: standardBorderBorder,
                          focusedBorder: focusedBorder,
                          errorBorder: errorBorder,
                          focusedErrorBorder: focusedErrorBorder,
                          errorStyle: errorStyle,
                          errorMaxLines:
                              4, // Increased to guarantee multiline visibility
                        ),
                        validator: validateRegistrationCif,
                      ),
                    ],
                  ),
                ),

                // En vez de pegarlo al fondo con Spacer(), usamos un SizedBox fijo
                // para "subir" el botón y que quede más cerca de los inputs.
                SizedBox(height: 40.h),

                if (_checkError != null)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 16),
                    child: Text(
                      _checkError!,
                      style: const TextStyle(color: Colors.red),
                    ),
                  ),
                if (_mayRequestAlumniReview)
                  TextButton(
                    onPressed: _checking
                        ? null
                        : () => _continueWithRole('ALUMNI'),
                    child: const Text('Soy egresado: solicitar revisión'),
                  ),
                // ── Continue Button ──
                SizedBox(
                  width: double.infinity,
                  height: 52.h,
                  child: ElevatedButton(
                    onPressed: _checking ? null : _onContinuePressed,
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppTheme.primaryColor,
                      foregroundColor: Colors.white,
                      elevation: 0,
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(12.r),
                      ),
                    ),
                    child: Text(
                      _checking ? 'Consultando padrón...' : 'Continuar',
                      style: GoogleFonts.poppins(
                        fontSize: 16.sp,
                        fontWeight: FontWeight.bold,
                        color: Colors.white,
                      ),
                    ),
                  ),
                ),
                SizedBox(height: 24.h), // Bottom padding safeguard
              ],
            ),
          ),
        ),
      ),
    );
  }
}
