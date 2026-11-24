import '../widgets/registration_progress.dart';
import '../widgets/v2_student_auth_views.dart';
import 'package:bolsa_trabajo_uam/core/navigation_back.dart';
import 'registration_complete_screen.dart';
import '../../data/registration_service.dart';
import 'package:bolsa_trabajo_uam/core/constants/institutional_careers.dart';
import 'package:flutter/cupertino.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:go_router/go_router.dart';
import 'package:google_fonts/google_fonts.dart';

import 'package:bolsa_trabajo_uam/core/theme.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/providers/student_registration_provider.dart';

/// Registro — revisión de datos académicos después de confirmar correo
/// Fields: Carrera (major), Año de Graduación, Sexo (gender).
class RegisterInfoScreen extends ConsumerStatefulWidget {
  const RegisterInfoScreen({super.key});

  @override
  ConsumerState<RegisterInfoScreen> createState() => _RegisterInfoScreenState();
}

class _RegisterInfoScreenState extends ConsumerState<RegisterInfoScreen> {
  // ── Local state for the three fields ──
  String? _selectedMajor;
  String _selectedRole = 'STUDENT';
  int? _selectedYear;
  String? _selectedGender;

  @override
  void initState() {
    super.initState();
    final data = ref.read(studentRegistrationProvider);
    _selectedRole = data.role;
    _selectedMajor = data.major.isEmpty ? null : data.major;
    _selectedYear = data.graduationYear;
    final gender = data.gender.trim().toLowerCase();
    _selectedGender = gender.isEmpty
        ? null
        : ['f', 'femenino', 'mujer'].contains(gender)
        ? 'Mujer'
        : ['m', 'masculino', 'hombre'].contains(gender)
        ? 'Hombre'
        : data.gender;
  }

  // ── Validation error flags (driven by "Continuar" press) ──
  bool _saving = false;
  bool _majorError = false;
  bool _yearError = false;
  String? _webError;

  // ── Gender options ──
  static const List<String> _genderOptions = [
    'Hombre',
    'Mujer',
    'Prefiero no decirlo',
  ];

  // ── Faculty → Majors data map ──
  static const _facultyMajors = institutionalFacultyMajors;

  // ───────────────────────────────────────────────
  //  ACTIONS
  // ───────────────────────────────────────────────

  /// Guarda la revisión del perfil propio; el padrón permanece sin cambios.
  Future<void> _onContinuePressed() async {
    if (_saving) return;
    setState(() {
      _majorError = _selectedMajor == null;
      _yearError = false;
    });

    if (_majorError) return;

    // Persist in provider (graduationYear and gender are optional per RF-01)
    ref
        .read(studentRegistrationProvider.notifier)
        .updateInfo(
          major: _selectedMajor!,
          role: _selectedRole,
          graduationYear: _selectedYear,
          gender: _selectedGender,
        );

    final data = ref.read(studentRegistrationProvider);
    if (data.reviewToken.isEmpty) {
      context.go('/register-cif');
      return;
    }
    setState(() {
      _saving = true;
      _webError = null;
    });
    try {
      final result = await ref
          .read(registrationServiceProvider)
          .completeReview(data.reviewToken, {
            'firstName': data.firstName,
            'lastName': data.lastName,
            'major': data.major,
            'gender': data.gender.isEmpty ? null : data.gender,
            'graduationYear': data.graduationYear,
          });
      if (!mounted) return;
      if (result['completed'] != true) {
        throw Exception('No se pudo confirmar la revisión.');
      }
      final pending =
          data.role == 'ALUMNI' && result['approvalStatus'] == 'PENDING';
      ref.read(studentRegistrationProvider.notifier).clearSecrets();
      if (ref.read(sessionProvider).error is SessionReviewRequired) {
        ref.invalidate(sessionProvider);
      }
      ref
          .read(registrationCompleteProvider.notifier)
          .setResult(pending: pending);
      context.go('/registration-complete');
    } catch (error) {
      if (mounted) {
        final message = error.toString().replaceFirst('Exception: ', '');
        if (kIsWeb) {
          setState(() => _webError = message);
          return;
        }
        final expired = message.toLowerCase().contains('expir');
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(message),
            action: expired
                ? SnackBarAction(
                    label: 'Reanudar',
                    onPressed: () => context.go(
                      ref.read(sessionProvider).error is SessionReviewRequired
                          ? '/session-check'
                          : '/login',
                    ),
                  )
                : null,
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  /// Opens a grouped picker to choose a major (dialog on Web, sheet on mobile).
  void _openMajorPicker() {
    Widget buildFacultyList(BuildContext ctx, ScrollController? controller) =>
        ListView(
          controller: controller,
          padding: EdgeInsets.only(bottom: kIsWeb ? 16 : 24.h),
          children: _facultyMajors.entries.map((entry) {
            return ExpansionTile(
              tilePadding: EdgeInsets.symmetric(
                horizontal: kIsWeb ? 20 : 20.w,
              ),
              childrenPadding: EdgeInsets.zero,
              title: Text(
                entry.key,
                style: GoogleFonts.poppins(
                  fontSize: kIsWeb ? 14 : 14.sp,
                  fontWeight: FontWeight.w600,
                  color: Colors.black87,
                ),
              ),
              iconColor: AppTheme.primaryColor,
              collapsedIconColor: Colors.grey,
              children: entry.value.map((major) {
                final isSelected = _selectedMajor == major;
                return ListTile(
                  contentPadding: EdgeInsets.symmetric(
                    horizontal: kIsWeb ? 32 : 36.w,
                  ),
                  title: Text(
                    major,
                    style: GoogleFonts.poppins(
                      fontSize: kIsWeb ? 14 : 14.sp,
                      fontWeight: isSelected ? FontWeight.w600 : FontWeight.w400,
                      color: isSelected ? AppTheme.primaryColor : Colors.black87,
                    ),
                  ),
                  trailing: isSelected
                      ? Icon(
                          Icons.check_circle,
                          color: AppTheme.primaryColor,
                          size: kIsWeb ? 20 : 20.sp,
                        )
                      : null,
                  onTap: () {
                    setState(() {
                      _selectedMajor = major;
                      _majorError = false;
                    });
                    Navigator.of(ctx).pop();
                  },
                );
              }).toList(),
            );
          }).toList(),
        );

    if (kIsWeb) {
      showDialog<void>(
        context: context,
        builder: (ctx) => Dialog(
          backgroundColor: Colors.white,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(18),
          ),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 620, maxHeight: 540),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Padding(
                  padding: const EdgeInsets.fromLTRB(20, 16, 12, 12),
                  child: Row(
                    children: [
                      Expanded(
                        child: Text(
                          'Selecciona tu Carrera',
                          style: GoogleFonts.poppins(
                            fontSize: 18,
                            fontWeight: FontWeight.w600,
                            color: AppTheme.primaryColor,
                          ),
                        ),
                      ),
                      IconButton(
                        tooltip: 'Cerrar',
                        onPressed: () => Navigator.of(ctx).pop(),
                        icon: const Icon(Icons.close_rounded),
                      ),
                    ],
                  ),
                ),
                Divider(color: Colors.grey.shade200, height: 1),
                Expanded(child: buildFacultyList(ctx, null)),
              ],
            ),
          ),
        ),
      );
      return;
    }

    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20.r)),
      ),
      builder: (ctx) {
        return DraggableScrollableSheet(
          initialChildSize: 0.65,
          minChildSize: 0.4,
          maxChildSize: 0.85,
          expand: false,
          builder: (_, scrollController) {
            return Column(
              children: [
                Padding(
                  padding: EdgeInsets.only(top: 12.h, bottom: 8.h),
                  child: Container(
                    width: 40.w,
                    height: 4.h,
                    decoration: BoxDecoration(
                      color: Colors.grey.shade300,
                      borderRadius: BorderRadius.circular(2.r),
                    ),
                  ),
                ),
                Padding(
                  padding: EdgeInsets.symmetric(
                    horizontal: 20.w,
                    vertical: 8.h,
                  ),
                  child: Align(
                    alignment: Alignment.centerLeft,
                    child: Text(
                      'Selecciona tu Carrera',
                      style: GoogleFonts.poppins(
                        fontSize: 18.sp,
                        fontWeight: FontWeight.w600,
                        color: AppTheme.primaryColor,
                      ),
                    ),
                  ),
                ),
                Divider(color: Colors.grey.shade200, height: 1),
                Expanded(child: buildFacultyList(ctx, scrollController)),
              ],
            );
          },
        );
      },
    );
  }

  /// Opens a dark-themed CupertinoPicker for the graduation year.
  void _openYearPicker() {
    const int startYear = 1990;
    const int endYear = 2035;
    final int totalYears = endYear - startYear + 1;

    // Default scroll to current selection or current year
    int initialIndex = _selectedYear != null
        ? _selectedYear! - startYear
        : DateTime.now().year - startYear;
    // Clamp to valid range
    if (initialIndex < 0) initialIndex = 0;
    if (initialIndex >= totalYears) initialIndex = totalYears - 1;

    int tempYear = _selectedYear ?? (startYear + initialIndex);

    showModalBottomSheet<void>(
      context: context,
      backgroundColor: Colors.transparent,
      builder: (ctx) {
        return Container(
          height: 320.h,
          decoration: BoxDecoration(
            color: const Color(0xFF1C1C1E),
            borderRadius: BorderRadius.vertical(top: Radius.circular(20.r)),
          ),
          child: Column(
            children: [
              // Top bar with Cancel / Done buttons
              Padding(
                padding: EdgeInsets.symmetric(horizontal: 16.w, vertical: 12.h),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    GestureDetector(
                      onTap: () => Navigator.of(ctx).pop(),
                      child: Text(
                        'Cancelar',
                        style: GoogleFonts.poppins(
                          fontSize: 15.sp,
                          color: Colors.grey,
                        ),
                      ),
                    ),
                    Text(
                      'Año de Graduación',
                      style: GoogleFonts.poppins(
                        fontSize: 16.sp,
                        fontWeight: FontWeight.w600,
                        color: Colors.white,
                      ),
                    ),
                    GestureDetector(
                      onTap: () {
                        setState(() {
                          _selectedYear = tempYear;
                          _yearError = false;
                        });
                        Navigator.of(ctx).pop();
                      },
                      child: Text(
                        'Listo',
                        style: GoogleFonts.poppins(
                          fontSize: 15.sp,
                          fontWeight: FontWeight.w600,
                          color: AppTheme.primaryColor,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              Divider(color: Colors.grey.shade800, height: 1),
              // CupertinoPicker
              Expanded(
                child: CupertinoPicker(
                  scrollController: FixedExtentScrollController(
                    initialItem: initialIndex,
                  ),
                  magnification: 1.15,
                  squeeze: 1.2,
                  useMagnifier: true,
                  itemExtent: 42.h,
                  selectionOverlay: Container(
                    decoration: BoxDecoration(
                      border: Border.symmetric(
                        horizontal: BorderSide(
                          color: Colors.grey.shade700,
                          width: 0.5,
                        ),
                      ),
                    ),
                  ),
                  onSelectedItemChanged: (index) {
                    tempYear = startYear + index;
                  },
                  children: List<Widget>.generate(totalYears, (index) {
                    return Center(
                      child: Text(
                        '${startYear + index}',
                        style: GoogleFonts.poppins(
                          fontSize: 20.sp,
                          color: Colors.white,
                        ),
                      ),
                    );
                  }),
                ),
              ),
            ],
          ),
        );
      },
    );
  }

  // ───────────────────────────────────────────────
  //  BUILD
  // ───────────────────────────────────────────────

  @override
  Widget build(BuildContext context) {
    if (kIsWeb) {
      return V2StudentRegisterInfoView(
        selectedRole: _selectedRole,
        selectedMajor: _selectedMajor,
        selectedYear: _selectedYear,
        selectedGender: _selectedGender,
        genderOptions: _genderOptions,
        majorError: _majorError,
        yearError: _yearError,
        saving: _saving,
        inlineError: _webError,
        onPickMajor: _openMajorPicker,
        onYearChanged: (year) => setState(() {
          _selectedYear = year;
          _yearError = false;
        }),
        onGenderChanged: (gender) => setState(() => _selectedGender = gender),
        onFinish: _onContinuePressed,
        onBack: () => context.popOrGo('/login'),
        onLogoTap: () => context.go('/welcome'),
      );
    }

    return Scaffold(
      backgroundColor: Colors.white,
      body: SafeArea(
        child: Padding(
          padding: EdgeInsets.symmetric(horizontal: 24.w),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              SizedBox(height: 24.h),

              // ── Top Header (Logo & Close Button) — same pattern as CIF screen ──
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
                      onTap: () => context.popOrGo('/login'),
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

              SizedBox(height: 24.h),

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
                    'Revisa tus datos académicos para completar tu registro.',
              ),
              Text(
                'Revisa tu\nInformación',
                style: GoogleFonts.poppins(
                  fontSize: 24.sp,
                  fontWeight: FontWeight.w600,
                  color: AppTheme.primaryColor,
                ),
              ),

              SizedBox(height: 28.h),

              // ── Scrollable form area ──
              Expanded(
                child: SingleChildScrollView(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      DropdownButtonFormField<String>(
                        initialValue: _selectedRole,
                        decoration: InputDecoration(
                          labelText: 'Condición académica',
                          border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(12.r),
                          ),
                        ),
                        items: const [
                          DropdownMenuItem(
                            value: 'STUDENT',
                            child: Text('Estudiante'),
                          ),
                          DropdownMenuItem(
                            value: 'ALUMNI',
                            child: Text('Egresado'),
                          ),
                        ],
                        onChanged: null,
                      ),
                      SizedBox(height: 24.h),

                      // ─── Campo 1: Carrera ───
                      _buildFakeInput(
                        label: 'Carrera',
                        value: _selectedMajor,
                        placeholder: 'Selecciona tu carrera',
                        hasError: _majorError,
                        onTap: _openMajorPicker,
                      ),
                      if (_majorError)
                        Padding(
                          padding: EdgeInsets.only(top: 6.h),
                          child: Text(
                            'El campo de carrera está vacío.\nPor favor, elegir tu carrera.',
                            style: GoogleFonts.poppins(
                              fontSize: 12.sp,
                              fontWeight: FontWeight.w500,
                              color: const Color(0xFFFF3B30),
                            ),
                          ),
                        ),

                      SizedBox(height: 24.h),

                      // ─── Campo 2: Año de Graduación ───
                      _buildFakeInput(
                        label: 'Año de Graduación (Opcional)',
                        value: _selectedYear?.toString(),
                        placeholder: 'YYYY',
                        hasError: _yearError,
                        onTap: _openYearPicker,
                        trailing: Icon(
                          Icons.calendar_today_outlined,
                          size: 20.sp,
                          color: Colors.grey,
                        ),
                      ),
                      if (_yearError)
                        Padding(
                          padding: EdgeInsets.only(top: 6.h),
                          child: Text(
                            'El campo está vacío.\nPor favor, elegir tu año.',
                            style: GoogleFonts.poppins(
                              fontSize: 12.sp,
                              fontWeight: FontWeight.w500,
                              color: const Color(0xFFFF3B30),
                            ),
                          ),
                        ),
                      // Helper text
                      Padding(
                        padding: EdgeInsets.only(top: 6.h),
                        child: Text(
                          'Si eres estudiante, indica el año previsto.',
                          style: GoogleFonts.poppins(
                            fontSize: 12.sp,
                            color: Colors.grey,
                          ),
                        ),
                      ),

                      SizedBox(height: 24.h),

                      // ─── Campo 3: Sexo (Pill Selector) ───
                      Text(
                        'Sexo (Opcional)',
                        style: GoogleFonts.poppins(
                          fontSize: 14.sp,
                          fontWeight: FontWeight.w500,
                          color: Colors.black87,
                        ),
                      ),
                      SizedBox(height: 10.h),
                      Row(
                        children:
                            [
                              ..._genderOptions,
                              if (_selectedGender != null &&
                                  !_genderOptions.contains(_selectedGender))
                                _selectedGender!,
                            ].map((option) {
                              final isSelected = _selectedGender == option;
                              final isLast = option == _genderOptions.last;
                              return Flexible(
                                child: Padding(
                                  padding: EdgeInsets.only(
                                    right: isLast ? 0 : 8.w,
                                  ),
                                  child: GestureDetector(
                                    onTap: () {
                                      setState(() => _selectedGender = option);
                                    },
                                    child: AnimatedContainer(
                                      duration: const Duration(
                                        milliseconds: 200,
                                      ),
                                      curve: Curves.easeInOut,
                                      width: double.infinity,
                                      padding: EdgeInsets.symmetric(
                                        horizontal: 10.w,
                                        vertical: 10.h,
                                      ),
                                      decoration: BoxDecoration(
                                        color: isSelected
                                            ? AppTheme.primaryColor
                                            : Colors.grey.shade100,
                                        borderRadius: BorderRadius.circular(
                                          100.r,
                                        ),
                                      ),
                                      child: Text(
                                        option,
                                        textAlign: TextAlign.center,
                                        style: GoogleFonts.poppins(
                                          fontSize: 12.sp,
                                          fontWeight: FontWeight.w500,
                                          color: isSelected
                                              ? Colors.white
                                              : Colors.black,
                                        ),
                                      ),
                                    ),
                                  ),
                                ),
                              );
                            }).toList(),
                      ),
                    ],
                  ),
                ),
              ),

              // ── Finalizar la revisión ──
              SizedBox(
                width: double.infinity,
                height: 52.h,
                child: ElevatedButton(
                  onPressed: _saving ? null : _onContinuePressed,
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppTheme.primaryColor,
                    foregroundColor: Colors.white,
                    elevation: 0,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(12.r),
                    ),
                  ),
                  child: Text(
                    _saving ? 'Guardando…' : 'Finalizar registro',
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
    );
  }

  // ───────────────────────────────────────────────
  //  REUSABLE: Fake TextFormField widget
  // ───────────────────────────────────────────────

  /// Builds a tappable container that mimics a TextFormField.
  /// Shows [value] if set, otherwise shows [placeholder] in grey.
  Widget _buildFakeInput({
    required String label,
    required String? value,
    required String placeholder,
    required bool hasError,
    required VoidCallback onTap,
    Widget? trailing,
  }) {
    final borderColor = hasError
        ? const Color(0xFFFF3B30)
        : Colors.grey.shade300;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        // Label
        Text(
          label,
          style: GoogleFonts.poppins(
            fontSize: 14.sp,
            fontWeight: FontWeight.w500,
            color: Colors.black87,
          ),
        ),
        SizedBox(height: 8.h),
        // Tappable container
        GestureDetector(
          onTap: onTap,
          child: AnimatedContainer(
            duration: const Duration(milliseconds: 200),
            width: double.infinity,
            padding: EdgeInsets.symmetric(horizontal: 16.w, vertical: 16.h),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(12.r),
              border: Border.all(color: borderColor, width: hasError ? 1.5 : 1),
            ),
            child: Row(
              children: [
                Expanded(
                  child: Text(
                    value ?? placeholder,
                    style: GoogleFonts.poppins(
                      fontSize: 15.sp,
                      color: value != null
                          ? Colors.black87
                          : Colors.grey.shade400,
                    ),
                  ),
                ),
                ?trailing,
              ],
            ),
          ),
        ),
      ],
    );
  }
}
