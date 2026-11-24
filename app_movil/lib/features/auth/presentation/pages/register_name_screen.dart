import '../widgets/registration_progress.dart';
import '../widgets/v2_student_auth_views.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:go_router/go_router.dart';
import 'package:google_fonts/google_fonts.dart';

import 'package:bolsa_trabajo_uam/core/theme.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/providers/student_registration_provider.dart';

/// Registro — revisión de nombres después de confirmar correo
class RegisterNameScreen extends ConsumerStatefulWidget {
  const RegisterNameScreen({super.key});

  @override
  ConsumerState<RegisterNameScreen> createState() => _RegisterNameScreenState();
}

class _RegisterNameScreenState extends ConsumerState<RegisterNameScreen> {
  final _formKey = GlobalKey<FormState>();
  final _firstNameController = TextEditingController();
  final _lastNameController = TextEditingController();

  // Regex to match only letters, spaces, and common Spanish characters (áéíóúÁÉÍÓÚñÑ)
  final _nameRegex = RegExp(r'^[a-zA-ZáéíóúÁÉÍÓÚñÑ\s]+$');

  String? _validateName(String? value, String label) {
    final lower = label.toLowerCase();
    if (value == null || value.trim().isEmpty) {
      return 'Por favor, escribe tu $lower';
    }
    if (!_nameRegex.hasMatch(value.trim())) {
      return 'Ingresa un $lower válido (letras sin números)';
    }
    return null;
  }

  @override
  void initState() {
    super.initState();
    final data = ref.read(studentRegistrationProvider);
    _firstNameController.text = data.firstName;
    _lastNameController.text = data.lastName;
  }

  @override
  void dispose() {
    _firstNameController.dispose();
    _lastNameController.dispose();
    super.dispose();
  }

  void _onContinuePressed() {
    if (_formKey.currentState!.validate()) {
      // Save data to the provider state tracking the registration flow
      ref
          .read(studentRegistrationProvider.notifier)
          .updateName(
            firstName: _firstNameController.text.trim(),
            lastName: _lastNameController.text.trim(),
          );

      // Navigate to the next step
      // Continuar revisando los datos académicos tras la confirmación de correo.
      context.push('/register-info');
    }
  }

  @override
  Widget build(BuildContext context) {
    if (kIsWeb) {
      return V2StudentRegisterNameView(
        formKey: _formKey,
        firstNameController: _firstNameController,
        lastNameController: _lastNameController,
        validator: _validateName,
        onContinue: _onContinuePressed,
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
      borderSide: const BorderSide(color: Colors.redAccent, width: 1.5),
    );
    final focusedErrorBorder = OutlineInputBorder(
      borderRadius: BorderRadius.circular(12.r),
      borderSide: const BorderSide(color: Colors.redAccent, width: 2),
    );

    final errorStyle = GoogleFonts.poppins(
      color: Colors.redAccent,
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
                  step: 4,
                  stages: [
                    'Identificación',
                    'Cuenta',
                    'Verificación',
                    'Tu perfil',
                  ],
                  description:
                      'Confirma tus nombres. Después revisarás tu información académica.',
                ),
                Text(
                  'Revisa tu Nombre',
                  style: GoogleFonts.poppins(
                    fontSize: 26.sp,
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
                      // --- First Name Field ---
                      Text(
                        'Nombre',
                        style: GoogleFonts.poppins(
                          fontSize: 14.sp,
                          fontWeight: FontWeight.w500,
                          color: Colors.black87,
                        ),
                      ),
                      SizedBox(height: 8.h),
                      TextFormField(
                        controller: _firstNameController,
                        keyboardType: TextInputType.name,
                        textCapitalization: TextCapitalization.words,
                        style: GoogleFonts.poppins(fontSize: 15.sp),
                        decoration: InputDecoration(
                          hintText: 'Ej. Juan Antonio',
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
                        ),
                        validator: (value) {
                          if (value == null || value.trim().isEmpty) {
                            return 'Por favor, escribe tu nombre';
                          }
                          if (!_nameRegex.hasMatch(value.trim())) {
                            return 'Ingresa un nombre válido (letras sin números)';
                          }
                          return null;
                        },
                      ),

                      SizedBox(height: 24.h),

                      // --- Last Name Field ---
                      Text(
                        'Apellido',
                        style: GoogleFonts.poppins(
                          fontSize: 14.sp,
                          fontWeight: FontWeight.w500,
                          color: Colors.black87,
                        ),
                      ),
                      SizedBox(height: 8.h),
                      TextFormField(
                        controller: _lastNameController,
                        keyboardType: TextInputType.name,
                        textCapitalization: TextCapitalization.words,
                        style: GoogleFonts.poppins(fontSize: 15.sp),
                        decoration: InputDecoration(
                          hintText: 'Ej. Pérez García',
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
                        ),
                        validator: (value) {
                          if (value == null || value.trim().isEmpty) {
                            return 'Por favor, escribe tu apellido';
                          }
                          if (!_nameRegex.hasMatch(value.trim())) {
                            return 'Ingresa un apellido válido (letras sin números)';
                          }
                          return null;
                        },
                      ),
                    ],
                  ),
                ),

                // En vez de pegarlo al fondo con Spacer(), usamos un SizedBox fijo
                // para "subir" el botón y que quede más cerca de los inputs.
                SizedBox(height: 40.h),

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
                      'Continuar', // Cambiado a español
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
