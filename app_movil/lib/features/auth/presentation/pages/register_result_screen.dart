import 'package:bolsa_trabajo_uam/core/navigation_back.dart';
import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:go_router/go_router.dart';
import 'package:google_fonts/google_fonts.dart';

import '../../data/registration_service.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/providers/student_registration_provider.dart';
import '../widgets/v2_student_auth_views.dart';

class RegisterResultScreen extends ConsumerStatefulWidget {
  const RegisterResultScreen({super.key});

  @override
  ConsumerState<RegisterResultScreen> createState() =>
      _RegisterResultScreenState();
}

class _RegisterResultScreenState extends ConsumerState<RegisterResultScreen> {
  late final StudentRegistrationState _registrationData;
  Map<String, Map<String, String>>? _personalDraft;
  CancelToken? _submission;

  bool isLoading = true;
  bool isSuccess = false;
  bool isError = false;
  String _errorMessage = 'No fue posible completar el registro.';
  final String _successMessage = 'Confirma tu correo para continuar.';

  @override
  void initState() {
    super.initState();
    _registrationData = ref.read(studentRegistrationProvider);
    _personalDraft = ref
        .read(studentRegistrationProvider.notifier)
        .takePersonalDraft();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _submitData();
    });
  }

  Future<void> _submitData() async {
    if (!mounted ||
        !identical(ref.read(studentRegistrationProvider), _registrationData)) {
      return;
    }
    _submission?.cancel();
    final attempt = _submission = CancelToken();
    if (mounted) {
      setState(() {
        isLoading = true;
        isSuccess = false;
        isError = false;
      });
    }

    try {
      final result = await ref
          .read(registrationServiceProvider)
          .registerStudent({
            ..._registrationData.toRegistrationPayload(),
            if (_personalDraft != null) 'personalInformation': _personalDraft,
          }, cancelToken: attempt);
      if (!mounted ||
          attempt.isCancelled ||
          !identical(
            ref.read(studentRegistrationProvider),
            _registrationData,
          )) {
        return;
      }
      _personalDraft = null;
      if (result.personalDeferred) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'Parte de tus datos opcionales quedó pendiente. Puedes completarlos desde Mi perfil → Información personal.',
            ),
          ),
        );
      }
      ref.read(studentRegistrationProvider.notifier).markAwaitingVerification();
      context.go(
        '/register-email-verification',
        extra: {'requestId': result.requestId, 'reviewRegistration': true},
      );
    } catch (error) {
      if (!mounted ||
          attempt.isCancelled ||
          !identical(
            ref.read(studentRegistrationProvider),
            _registrationData,
          )) {
        return;
      }
      setState(() {
        _errorMessage = error.toString().replaceFirst('Exception: ', '');
        isLoading = false;
        isSuccess = false;
        isError = true;
      });
    }
  }

  @override
  void dispose() {
    _submission?.cancel();
    _personalDraft = null;
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    ref.listen(
      studentRegistrationProvider.select(
        (data) => (data.cif, data.role, data.email),
      ),
      (_, _) {
        _submission?.cancel();
        _personalDraft = null;
      },
    );
    if (kIsWeb) {
      return V2StudentRegisterResultView(
        submitting: isLoading,
        error: isError ? _errorMessage : null,
        onRetry: _submitData,
        onBackToAuth: () => context.popOrGo('/register-auth'),
        onGoLogin: () => context.go('/login'),
        onLogoTap: () => context.go('/welcome'),
      );
    }

    if (isLoading) {
      return Scaffold(
        backgroundColor: Colors.white,
        body: SafeArea(
          child: Padding(
            padding: EdgeInsets.fromLTRB(24.w, 20.h, 24.w, 24.h),
            child: Column(
              children: [
                Align(
                  alignment: Alignment.topRight,
                  child: Material(
                    color: Colors.transparent,
                    child: InkWell(
                      onTap: () => context.popOrGo('/register-auth'),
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
                ),
                Expanded(
                  child: Center(
                    child: Padding(
                      padding: EdgeInsets.symmetric(horizontal: 32.w),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          SizedBox(
                            width: 40.w,
                            height: 40.w,
                            child: const CircularProgressIndicator(
                              color: Color(0xFF0099A8),
                              strokeWidth: 3,
                            ),
                          ),
                          SizedBox(height: 20.h),
                          Text(
                            'Creando tu cuenta...',
                            textAlign: TextAlign.center,
                            style: GoogleFonts.poppins(
                              fontSize: 16.sp,
                              fontWeight: FontWeight.w500,
                              color: Colors.black87,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      );
    }

    final bool hasSucceeded = isSuccess && !isError;
    final Color titleColor = hasSucceeded
        ? const Color(0xFF0099A8)
        : const Color(0xFFFF3B30);
    final String titleText = hasSucceeded
        ? 'Cuenta creada'
        : 'Revisa tu registro';
    final String helperText = hasSucceeded ? _successMessage : _errorMessage;
    final String buttonText = hasSucceeded ? 'Continuar' : 'Intentar de nuevo';

    return Scaffold(
      backgroundColor: Colors.white,
      body: SafeArea(
        child: CustomScrollView(
          physics: const BouncingScrollPhysics(),
          slivers: [
            SliverFillRemaining(
              hasScrollBody: false,
              child: Padding(
                padding: EdgeInsets.fromLTRB(24.w, 20.h, 24.w, 32.h),
                child: Column(
                  children: [
                    Align(
                      alignment: Alignment.topRight,
                      child: Material(
                        color: Colors.transparent,
                        child: InkWell(
                          onTap: () => context.popOrGo('/register-auth'),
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
                    ),
                    SizedBox(height: 18.h),
                    Text(
                      titleText,
                      textAlign: TextAlign.center,
                      style: GoogleFonts.poppins(
                        fontSize: 32.sp,
                        fontWeight: FontWeight.bold,
                        color: titleColor,
                        height: 1.15,
                      ),
                    ),
                    const Spacer(),
                    Image.asset(
                          'assets/logos/logo_33_aniversario.png',
                          height: 0.3.sh,
                          fit: BoxFit.contain,
                        )
                        .animate()
                        .scale(
                          begin: const Offset(0.88, 0.88),
                          end: const Offset(1, 1),
                          duration: 650.ms,
                          curve: Curves.easeOutCubic,
                        )
                        .fadeIn(duration: 500.ms, curve: Curves.easeOut),
                    const Spacer(),
                    Text(
                      helperText,
                      textAlign: TextAlign.center,
                      style: GoogleFonts.poppins(
                        fontSize: 12.sp,
                        fontWeight: FontWeight.w500,
                        color: Colors.black87,
                      ),
                    ),
                    SizedBox(height: 16.h),
                    SizedBox(
                      width: double.infinity,
                      height: 54.h,
                      child: ElevatedButton(
                        onPressed: () {
                          if (hasSucceeded) {
                            context.go('/');
                          } else {
                            _submitData();
                          }
                        },
                        style: ElevatedButton.styleFrom(
                          backgroundColor: const Color(0xFF0099A8),
                          foregroundColor: Colors.white,
                          elevation: 0,
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(14.r),
                          ),
                          padding: EdgeInsets.symmetric(vertical: 14.h),
                        ),
                        child: Text(
                          buttonText,
                          style: GoogleFonts.poppins(
                            fontSize: 16.sp,
                            fontWeight: FontWeight.w600,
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
    );
  }
}
