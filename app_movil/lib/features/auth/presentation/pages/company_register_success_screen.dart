import 'package:bolsa_trabajo_uam/core/navigation_back.dart';
import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:go_router/go_router.dart';
import 'package:google_fonts/google_fonts.dart';

import 'package:bolsa_trabajo_uam/core/config/api_config.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/providers/company_registration_provider.dart';
import '../widgets/v2_company_auth_views.dart';

class CompanyRegisterSuccessScreen extends ConsumerStatefulWidget {
  const CompanyRegisterSuccessScreen({super.key});

  @override
  ConsumerState<CompanyRegisterSuccessScreen> createState() =>
      _CompanyRegisterSuccessScreenState();
}

class _CompanyRegisterSuccessScreenState
    extends ConsumerState<CompanyRegisterSuccessScreen> {
  late final CompanyRegistrationState _registrationData;

  bool isLoading = true;
  bool isSuccess = false;
  bool isError = false;

  @override
  void initState() {
    super.initState();
    _registrationData = ref.read(companyRegistrationProvider);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _submitData();
    });
  }

  Future<void> _submitData() async {
    if (mounted) {
      setState(() {
        isLoading = true;
        isSuccess = false;
        isError = false;
      });
    }

    final dio = ApiConfig.createDio(
      BaseOptions(
        baseUrl: ApiConfig.baseUrl,
        connectTimeout: const Duration(seconds: 10),
        receiveTimeout: const Duration(seconds: 10),
      ),
    );

    final payload = {
      'companyName': _registrationData.companyName,
      'email': _registrationData.corporateEmail,
      'nif': _registrationData.nif,
      'sector': _registrationData.sector,
      'phone': _registrationData.contactPhone,
      'recruiterAcademicLevel': _registrationData.recruiterAcademicLevel,
      'recruiterJobTitle': _registrationData.recruiterJobTitle,
      'corporatePhone': _registrationData.corporatePhone,
      'phoneExtension': _registrationData.phoneExtension.isEmpty
          ? null
          : _registrationData.phoneExtension,
      'location': _registrationData.location,
      'officeAddress': _registrationData.officeAddress,
      'description': _registrationData.description,
      'contactName': _registrationData.contactName,
      'consentAccepted': _registrationData.consentAccepted,
      'consentVersion': _registrationData.consentVersion,
    };

    try {
      final response = await dio.post('auth/register/company', data: payload);

      if (!mounted) return;

      if (response.statusCode == 200 || response.statusCode == 201) {
        setState(() {
          isLoading = false;
          isSuccess = true;
          isError = false;
        });
      } else {
        setState(() {
          isLoading = false;
          isSuccess = false;
          isError = true;
        });
      }
    } on DioException catch (e) {
      final bool isConnectionFailure =
          e.type == DioExceptionType.connectionError ||
          e.type == DioExceptionType.connectionTimeout ||
          e.type == DioExceptionType.receiveTimeout ||
          e.type == DioExceptionType.sendTimeout;

      debugPrint(
        'Company registration request failed. type=${e.type}, status=${e.response?.statusCode}',
      );

      if (!mounted) return;

      setState(() {
        isLoading = false;
        isSuccess = false;
        isError = true;
      });

      if (isConnectionFailure) {
        return;
      }
    } catch (_) {
      if (!mounted) return;

      setState(() {
        isLoading = false;
        isSuccess = false;
        isError = true;
      });
    } finally {
      dio.close(force: true);
    }
  }

  Widget _buildCloseButton(BuildContext context) {
    return Align(
      alignment: Alignment.topRight,
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          onTap: () => context.popOrGo('/company-welcome'),
          borderRadius: BorderRadius.circular(50.r),
          child: Container(
            width: 38.w,
            height: 38.w,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              border: Border.all(color: const Color(0xFFD9E2E8), width: 1.w),
            ),
            child: Icon(
              Icons.close_rounded,
              size: 20.sp,
              color: const Color(0xFF667A80),
            ),
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    if (kIsWeb) {
      return V2CompanyRegisterResultView(
        isLoading: isLoading,
        isSuccess: isSuccess,
        isError: isError,
        onGoHome: () => context.go('/role-selection'),
        onRetry: _submitData,
        onClose: () => context.popOrGo('/company-welcome'),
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
                _buildCloseButton(context),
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
                            'Enviando solicitud de empresa...',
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
        ? 'Solicitud recibida'
        : 'No se pudo enviar';
    final String helperText = hasSucceeded
        ? 'Coordinación revisará tu solicitud. Te informaremos por correo cuando puedas acceder con tu cuenta de empresa.'
        : 'Ocurrió un error al enviar la solicitud.\nVerifica tu conexión e inténtalo de nuevo.';
    final String footerText = hasSucceeded
        ? 'Por favor, revisar el correo electrónico para cualquier actualización.'
        : '';
    final String buttonText = hasSucceeded
        ? 'Volver a inicio'
        : 'Intentar de nuevo';

    return Scaffold(
      backgroundColor: Colors.white,
      body: SafeArea(
        child: CustomScrollView(
          physics: const BouncingScrollPhysics(),
          slivers: [
            SliverFillRemaining(
              hasScrollBody: false,
              child: Padding(
                padding: EdgeInsets.fromLTRB(24.w, 20.h, 24.w, 24.h),
                child: Column(
                  children: [
                    _buildCloseButton(context),
                    const Spacer(),
                    (hasSucceeded
                            ? Image.asset(
                                'assets/logos/logo_33_aniversario.png',
                                width: 170.w,
                                fit: BoxFit.contain,
                                errorBuilder: (context, error, stackTrace) =>
                                    Container(
                                      width: 86.w,
                                      height: 86.w,
                                      decoration: const BoxDecoration(
                                        color: Color(0xFFE6F5F6),
                                        shape: BoxShape.circle,
                                      ),
                                      child: Icon(
                                        Icons.check_rounded,
                                        size: 48.sp,
                                        color: Color(0xFF0099A8),
                                      ),
                                    ),
                              )
                            : Container(
                                width: 86.w,
                                height: 86.w,
                                decoration: const BoxDecoration(
                                  color: Color(0xFFFFEBEA),
                                  shape: BoxShape.circle,
                                ),
                                child: Icon(
                                  Icons.close_rounded,
                                  size: 48.sp,
                                  color: Color(0xFFFF3B30),
                                ),
                              ))
                        .animate()
                        .scale(
                          begin: const Offset(0.9, 0.9),
                          end: const Offset(1, 1),
                          duration: 450.ms,
                          curve: Curves.easeOutCubic,
                        )
                        .fadeIn(duration: 350.ms, curve: Curves.easeOut),
                    SizedBox(height: 20.h),
                    Text(
                      titleText,
                      textAlign: TextAlign.center,
                      style: GoogleFonts.poppins(
                        fontSize: 24.sp,
                        fontWeight: FontWeight.w700,
                        color: titleColor,
                      ),
                    ),
                    SizedBox(height: 8.h),
                    Text(
                      helperText,
                      textAlign: TextAlign.center,
                      style: GoogleFonts.poppins(
                        fontSize: 14.sp,
                        fontWeight: FontWeight.w400,
                        color: const Color(0xFF6F8389),
                        height: 1.5,
                      ),
                    ),
                    const Spacer(),
                    if (hasSucceeded)
                      Padding(
                        padding: EdgeInsets.only(bottom: 16.h),
                        child: Text(
                          footerText,
                          textAlign: TextAlign.center,
                          style: GoogleFonts.poppins(
                            fontSize: 12.sp,
                            fontWeight: FontWeight.w500,
                            color: Colors.black87,
                            height: 1.4,
                          ),
                        ),
                      ),
                    SizedBox(
                      width: double.infinity,
                      height: 52.h,
                      child: ElevatedButton(
                        onPressed: () {
                          if (hasSucceeded) {
                            context.go('/role-selection');
                          } else {
                            _submitData();
                          }
                        },
                        style: ElevatedButton.styleFrom(
                          backgroundColor: const Color(0xFF0099A8),
                          foregroundColor: Colors.white,
                          elevation: 0,
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(12.r),
                          ),
                        ),
                        child: Text(
                          buttonText,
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
    );
  }
}
