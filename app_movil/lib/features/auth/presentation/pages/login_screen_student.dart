import '../widgets/auth_entrance.dart';
import '../widgets/auth_workspace.dart';
import '../widgets/web_login_form.dart';
import 'dart:async';
import 'dart:ui';

import 'package:bolsa_trabajo_uam/core/config/api_config.dart';
import 'package:bolsa_trabajo_uam/core/navigation_back.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/core/widgets/dev_connection_sheet.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_profile_model.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_preferences_provider.dart';
import 'package:bolsa_trabajo_uam/features/auth/data/registration_service.dart';
import 'package:bolsa_trabajo_uam/features/auth/data/participant_login.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/providers/student_registration_provider.dart';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart' show kDebugMode, kIsWeb;
import '../../../../core/web_route_policy.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:go_router/go_router.dart';
import 'package:google_fonts/google_fonts.dart';

class LoginScreenStudent extends ConsumerStatefulWidget {
  const LoginScreenStudent({super.key});

  @override
  ConsumerState<LoginScreenStudent> createState() => _LoginScreenStudentState();
}

class _LoginScreenStudentState extends ConsumerState<LoginScreenStudent> {
  static const _cifLoginEnabled = bool.fromEnvironment('PARTICIPANT_CIF_LOGIN');
  final TextEditingController _usernameController = TextEditingController();
  final TextEditingController _passwordController = TextEditingController();
  final PageController _pageController = PageController();
  final FocusNode _identifierFocus = FocusNode();

  final List<String> _carouselImages = [
    'assets/carrousel/carrousellogin1.png',
    'assets/carrousel/carrousellogin2.png',
    'assets/carrousel/carrousellogin3.png',
  ];

  bool _obscurePassword = true;
  bool _useCif = _cifLoginEnabled;
  bool _isSubmitting = false;
  String? _webError;
  int _currentCarouselPage = 0;
  Timer? _carouselTimer;

  @override
  void initState() {
    super.initState();
    _startCarouselAutoScroll();
  }

  @override
  void dispose() {
    _carouselTimer?.cancel();
    _pageController.dispose();
    _identifierFocus.dispose();
    _usernameController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  void _startCarouselAutoScroll() {
    if (kIsWeb) return;
    _carouselTimer = Timer.periodic(const Duration(seconds: 4), (_) {
      if (!mounted ||
          !_pageController.hasClients ||
          MediaQuery.disableAnimationsOf(context)) {
        return;
      }
      final nextPage = (_currentCarouselPage + 1) % _carouselImages.length;
      _pageController.animateToPage(
        nextPage,
        duration: const Duration(milliseconds: 550),
        curve: Curves.easeInOut,
      );
    });
  }

  /// Extrae el mensaje legible desde el cuerpo de respuesta del backend
  String _extractErrorMessage(dynamic responseData) {
    if (responseData is Map<String, dynamic>) {
      final dynamic message = responseData['message'];
      if (message is String && message.trim().isNotEmpty) return message;
    }
    return 'No se pudo iniciar sesión. Inténtalo nuevamente.';
  }

  /// Traduce errores de red de Dio a mensajes para el usuario
  String _networkErrorMessage(DioException error) {
    switch (error.type) {
      case DioExceptionType.connectionTimeout:
      case DioExceptionType.receiveTimeout:
      case DioExceptionType.sendTimeout:
      case DioExceptionType.connectionError:
        return 'No se pudo conectar al servidor. Verifica tu conexión de red.';
      case DioExceptionType.transformTimeout:
        return 'La respuesta tardó demasiado en procesarse. Inténtalo nuevamente.';
      case DioExceptionType.badCertificate:
        return 'La conexión al servidor no es segura.';
      case DioExceptionType.cancel:
        return 'La solicitud fue cancelada.';
      case DioExceptionType.badResponse:
      case DioExceptionType.unknown:
        return _extractErrorMessage(error.response?.data);
    }
  }

  void _showSnack(String msg, {bool isError = false}) {
    if (!mounted) return;
    if (kIsWeb) {
      setState(() => _webError = msg);
      return;
    }
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          msg,
          style: GoogleFonts.poppins(
            fontSize: 13.sp,
            fontWeight: FontWeight.w500,
          ),
        ),
        backgroundColor: isError
            ? const Color(0xFF8A1F1F)
            : const Color(0xFF0B5C63),
      ),
    );
  }

  void _switchIdentifier() {
    if (_isSubmitting) return;
    _usernameController.clear();
    setState(() {
      _useCif = !_useCif;
      _webError = null;
    });
    if (!kIsWeb) _identifierFocus.requestFocus();
  }

  Future<void> _login() async {
    if (_isSubmitting) return;
    final String identifier = _usernameController.text.trim();
    final String password = _passwordController.text;

    final cifError = _useCif ? participantCifError(identifier) : null;
    if (cifError != null) {
      _showSnack(cifError, isError: true);
      if (!kIsWeb) _identifierFocus.requestFocus();
      return;
    }
    if (identifier.isEmpty || password.isEmpty) {
      _showSnack(
        _useCif
            ? 'Ingresa tu contraseña.'
            : 'Ingresa tu correo y contraseña para continuar.',
        isError: true,
      );
      return;
    }

    setState(() {
      _isSubmitting = true;
      _webError = null;
    });

    final Dio dio = ApiConfig.createDio(
      BaseOptions(
        baseUrl: ApiConfig.baseUrl,
        connectTimeout: const Duration(seconds: 12),
        receiveTimeout: const Duration(seconds: 12),
      ),
    );

    try {
      final Response<dynamic> response = await dio.post(
        'auth/login',
        data: participantLoginPayload(
          identifier: identifier,
          password: password,
          useCif: _useCif,
        ),
      );

      if (!mounted) return;

      final dynamic body = response.data;
      if (body is! Map<String, dynamic>) {
        throw const FormatException('Respuesta inesperada del servidor.');
      }

      final Map<String, dynamic> dataMap = body['data'] is Map<String, dynamic>
          ? body['data'] as Map<String, dynamic>
          : <String, dynamic>{};

      final Map<String, dynamic> userMap =
          dataMap['user'] is Map<String, dynamic>
          ? dataMap['user'] as Map<String, dynamic>
          : <String, dynamic>{};

      // Verificar que la cuenta sea de estudiante o alumni
      final String role = (userMap['role'] ?? '').toString();
      if (role != 'STUDENT' && role != 'ALUMNI') {
        _showSnack(
          'Esta cuenta no corresponde al portal de estudiantes.',
          isError: true,
        );
        return;
      }

      final String token = (dataMap['token'] ?? '').toString();

      if (token.isEmpty) {
        _showSnack('Error al obtener el token de sesión.', isError: true);
        return;
      }

      if (dataMap['requiresEmailVerification'] == true ||
          userMap['emailVerified'] == false) {
        final requestId = dataMap['verificationRequestId'];
        if (requestId is! String || requestId.isEmpty) {
          _showSnack(
            'Debes confirmar tu correo antes de continuar. Contacta a soporte si no recibiste el código.',
            isError: true,
          );
          return;
        }
        if (!mounted) return;
        context.go('/register-email-verification', extra: requestId);
        return;
      }

      if (dataMap['requiresRegistrationReview'] == true) {
        final resume = await dio.post(
          'auth/registration-review/resume',
          options: Options(headers: {'Authorization': 'Bearer $token'}),
        );
        if (!mounted) return;
        final envelope = resume.data;
        final reviewData = envelope is Map ? envelope['data'] : null;
        final reviewToken = reviewData is Map
            ? reviewData['reviewToken']
            : null;
        if (envelope is! Map ||
            envelope['success'] != true ||
            reviewToken is! String ||
            reviewToken.isEmpty) {
          throw const FormatException('No se pudo reanudar la revisión.');
        }
        final review = await ref
            .read(registrationServiceProvider)
            .verifiedProfile(reviewToken);
        if (!mounted) return;
        final cif = review['cif'];
        if (cif is! String || cif.isEmpty || review['role'] != role) {
          throw const FormatException(
            'La revisión no corresponde a esta cuenta.',
          );
        }
        final registration = ref.read(studentRegistrationProvider.notifier);
        registration.updateInstitutionalCheck(cif: cif, role: role);
        registration.applyVerifiedProfile(reviewToken, review);
        context.go('/register-name');
        return;
      }

      StudentProfileData? profile;
      try {
        final profileResponse = await dio.get(
          'profile/student',
          options: Options(headers: {'Authorization': 'Bearer $token'}),
        );
        if (!mounted) return;
        final body = profileResponse.data;
        if (body is Map<String, dynamic> &&
            body['data'] is Map<String, dynamic>) {
          profile = StudentProfileData.fromJson(
            body['data'] as Map<String, dynamic>,
          );
          ref
              .read(studentPreferencesProvider.notifier)
              .syncFromProfile(profile);
        }
      } catch (_) {
        profile = null;
      }

      if (!mounted) return;
      if (kIsWeb && profile?.hasSkills != true) {
        ref
            .read(webReturnTargetProvider)
            .remember(Uri(path: '/student-skills'));
      }
      await ref
          .read(sessionProvider.notifier)
          .setToken(token, refreshToken: dataMap['refreshToken'] as String?);
      if (!mounted) return;
      if (kIsWeb) return;
      context.go(
        profile?.hasSkills == true ? '/student-dashboard' : '/student-skills',
      );
    } on DioException catch (e) {
      if (!mounted) return;
      _showSnack(_networkErrorMessage(e), isError: true);
    } catch (_) {
      if (!mounted) return;
      _showSnack('Error inesperado. Inténtalo nuevamente.', isError: true);
    } finally {
      dio.close(force: true);
      if (mounted) setState(() => _isSubmitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (kIsWeb) {
      return WebLoginForm(
        track: AuthTrack.participant,
        email: _usernameController,
        useCif: _useCif,
        onSwitchIdentifier: _cifLoginEnabled ? _switchIdentifier : null,
        password: _passwordController,
        busy: _isSubmitting,
        error: _webError,
        onSubmit: _login,
        onBack: () => context.popOrGo('/student-welcome'),
        onRecovery: () => context.push(
          '/company-forgot-password',
          extra: const {'participant': true},
        ),
        onRegister: () {
          ref.read(studentRegistrationProvider.notifier).clearSecrets();
          context.push('/register-cif');
        },
      );
    }
    SystemChrome.setSystemUIOverlayStyle(SystemUiOverlayStyle.dark);
    final keyboard = MediaQuery.viewInsetsOf(context).bottom;
    final panelTop = keyboard > 0
        ? ((MediaQuery.sizeOf(context).height - keyboard) * .12).clamp(
            24.0,
            80.0,
          )
        : .34.sh;
    return Scaffold(
      resizeToAvoidBottomInset: false,
      body: Stack(
        children: <Widget>[
          // Imagen de fondo superior
          Align(
            alignment: Alignment.topCenter,
            child: Image.asset(
              'assets/jaguarcinlogin.png',
              width: 1.sw,
              height: 0.45.sh,
              fit: BoxFit.cover,
            ),
          ),
          // Panel glassmorphism inferior
          Positioned.fill(
            top: panelTop,
            bottom: keyboard,
            child: AuthPanelClip(
              borderRadius: BorderRadius.vertical(top: Radius.circular(50.r)),
              child: BackdropFilter(
                filter: ImageFilter.blur(sigmaX: 20, sigmaY: 20),
                child: Container(
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.vertical(
                      top: Radius.circular(50.r),
                    ),
                    border: Border.all(
                      color: Colors.white.withValues(alpha: 0.35),
                      width: 1.w,
                    ),
                    gradient: LinearGradient(
                      begin: Alignment.topCenter,
                      end: Alignment.bottomCenter,
                      stops: const <double>[0.0, 0.58, 1.0],
                      colors: <Color>[
                        const Color(0xFFBFE7EB).withValues(alpha: 0.65),
                        Colors.white.withValues(alpha: 0.88),
                        const Color(0xFFBFE7EB).withValues(alpha: 0.52),
                      ],
                    ),
                  ),
                  child: SafeArea(
                    top: false,
                    child: LayoutBuilder(
                      builder: (BuildContext context, BoxConstraints constraints) {
                        return Stack(
                          children: <Widget>[
                            // Glows decorativos
                            Positioned(
                              top: -180.h,
                              left: -120.w,
                              child: _GlassGlow(
                                size: 350.r,
                                color: const Color(
                                  0xFF0099A8,
                                ).withValues(alpha: 0.24),
                              ),
                            ),
                            Positioned(
                              bottom: -190.h,
                              right: -120.w,
                              child: _GlassGlow(
                                size: 380.r,
                                color: const Color(
                                  0xFF0099A8,
                                ).withValues(alpha: 0.22),
                              ),
                            ),
                            // Contenido principal scrollable
                            SingleChildScrollView(
                              padding: EdgeInsets.zero,
                              child: ConstrainedBox(
                                constraints: BoxConstraints(
                                  minHeight: constraints.maxHeight,
                                ),
                                child: IntrinsicHeight(
                                  child: Padding(
                                    padding: EdgeInsets.fromLTRB(
                                      24.w,
                                      16.h,
                                      24.w,
                                      22.h,
                                    ),
                                    child: AuthEntranceColumn(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: <Widget>[
                                        SizedBox(height: 4.h),
                                        // Badge "PORTAL ESTUDIANTES"
                                        Center(
                                          child: Container(
                                            padding: EdgeInsets.symmetric(
                                              horizontal: 12.w,
                                              vertical: 6.h,
                                            ),
                                            decoration: BoxDecoration(
                                              color: const Color(
                                                0xFF0099A8,
                                              ).withValues(alpha: 0.1),
                                              borderRadius:
                                                  BorderRadius.circular(999.r),
                                            ),
                                            child: Row(
                                              mainAxisSize: MainAxisSize.min,
                                              children: <Widget>[
                                                Icon(
                                                  Icons.school_rounded,
                                                  size: 14.sp,
                                                  color: const Color(
                                                    0xFF0099A8,
                                                  ),
                                                ),
                                                SizedBox(width: 6.w),
                                                Text(
                                                  'PARTICIPANTES UAM',
                                                  style: GoogleFonts.poppins(
                                                    fontSize: 10.sp,
                                                    fontWeight: FontWeight.w700,
                                                    color: const Color(
                                                      0xFF0099A8,
                                                    ),
                                                    letterSpacing: 0.5,
                                                  ),
                                                ),
                                              ],
                                            ),
                                          ),
                                        ),
                                        SizedBox(height: 12.h),
                                        // Título
                                        Center(
                                          child: ShaderMask(
                                            blendMode: BlendMode.srcIn,
                                            shaderCallback: (bounds) =>
                                                const LinearGradient(
                                                  begin: Alignment.topLeft,
                                                  end: Alignment.bottomRight,
                                                  colors: <Color>[
                                                    Color(0xFF0099A8),
                                                    Color(0xFF007A87),
                                                  ],
                                                ).createShader(
                                                  Rect.fromLTWH(
                                                    0,
                                                    0,
                                                    bounds.width,
                                                    bounds.height,
                                                  ),
                                                ),
                                            child: Text(
                                              'Inicia sesión',
                                              style: GoogleFonts.poppins(
                                                fontSize: 34.sp,
                                                fontWeight: FontWeight.w700,
                                                height: 1.1,
                                              ),
                                            ),
                                          ),
                                        ),
                                        SizedBox(height: 20.h),
                                        Text(
                                          _useCif
                                              ? 'CIF'
                                              : 'Correo institucional',
                                          style: GoogleFonts.poppins(
                                            fontSize: 14.sp,
                                            fontWeight: FontWeight.w500,
                                            color: const Color(0xFF0099A8),
                                          ),
                                        ),
                                        SizedBox(height: 8.h),
                                        _GlassInput(
                                          controller: _usernameController,
                                          focusNode: _identifierFocus,
                                          hintText: _useCif
                                              ? 'Tu CIF de ocho dígitos'
                                              : 'nombre@uamv.edu.ni',
                                          obscureText: false,
                                          prefixIcon: _useCif
                                              ? Icons.badge_outlined
                                              : Icons.email_outlined,
                                          keyboardType: _useCif
                                              ? TextInputType.number
                                              : TextInputType.emailAddress,
                                        ),
                                        if (_cifLoginEnabled)
                                          Align(
                                            alignment: AlignmentDirectional
                                                .centerStart,
                                            child: TextButton(
                                              onPressed: _isSubmitting
                                                  ? null
                                                  : _switchIdentifier,
                                              child: Text(
                                                _useCif
                                                    ? 'Usar correo electrónico'
                                                    : 'Usar CIF',
                                              ),
                                            ),
                                          ),
                                        SizedBox(height: 14.h),
                                        // Label contraseña
                                        Text(
                                          'Contraseña',
                                          style: GoogleFonts.poppins(
                                            fontSize: 14.sp,
                                            fontWeight: FontWeight.w500,
                                            color: const Color(0xFF0099A8),
                                          ),
                                        ),
                                        SizedBox(height: 8.h),
                                        _GlassInput(
                                          controller: _passwordController,
                                          hintText: '••••••••',
                                          obscureText: _obscurePassword,
                                          prefixIcon:
                                              Icons.lock_outline_rounded,
                                          suffixIcon: IconButton(
                                            tooltip: _obscurePassword
                                                ? 'Mostrar contraseña'
                                                : 'Ocultar contraseña',
                                            onPressed: () => setState(
                                              () => _obscurePassword =
                                                  !_obscurePassword,
                                            ),
                                            icon: Icon(
                                              _obscurePassword
                                                  ? Icons
                                                        .visibility_off_outlined
                                                  : Icons.visibility_outlined,
                                              color: const Color(0xFFA4A4A4),
                                              size: 20.sp,
                                            ),
                                          ),
                                        ),
                                        SizedBox(height: 8.h),
                                        // Olvidé contraseña
                                        Center(
                                          child: TextButton(
                                            onPressed: () => context.push(
                                              '/company-forgot-password',
                                              extra: const {
                                                'participant': true,
                                              },
                                            ),
                                            child: Text(
                                              '¿Olvidaste tu contraseña?',
                                              style: GoogleFonts.poppins(
                                                fontSize: 13.5.sp,
                                                fontWeight: FontWeight.w500,
                                                color: const Color(0xFF0099A8),
                                              ),
                                            ),
                                          ),
                                        ),
                                        SizedBox(height: 8.h),
                                        // Botón iniciar sesión
                                        SizedBox(
                                          width: double.infinity,
                                          height: 50.h,
                                          child: DecoratedBox(
                                            decoration: BoxDecoration(
                                              borderRadius:
                                                  BorderRadius.circular(15.r),
                                              gradient: const LinearGradient(
                                                begin: Alignment.centerLeft,
                                                end: Alignment.centerRight,
                                                colors: <Color>[
                                                  Color(0xFF0099A8),
                                                  Color(0xFF50AEA9),
                                                ],
                                              ),
                                            ),
                                            child: ElevatedButton(
                                              onPressed: _isSubmitting
                                                  ? null
                                                  : _login,
                                              style: ElevatedButton.styleFrom(
                                                backgroundColor:
                                                    Colors.transparent,
                                                shadowColor: Colors.transparent,
                                                shape: RoundedRectangleBorder(
                                                  borderRadius:
                                                      BorderRadius.circular(
                                                        15.r,
                                                      ),
                                                ),
                                              ),
                                              child: _isSubmitting
                                                  ? SizedBox(
                                                      width: 20.r,
                                                      height: 20.r,
                                                      child:
                                                          CircularProgressIndicator(
                                                            strokeWidth: 2.w,
                                                            color: Colors.white,
                                                          ),
                                                    )
                                                  : Text(
                                                      'Iniciar sesión',
                                                      style:
                                                          GoogleFonts.poppins(
                                                            color: Colors.white,
                                                            fontSize: 18.sp,
                                                            fontWeight:
                                                                FontWeight.w600,
                                                          ),
                                                    ),
                                            ),
                                          ),
                                        ),
                                        Center(
                                          child: TextButton(
                                            onPressed: _isSubmitting
                                                ? null
                                                : () {
                                                    ref
                                                        .read(
                                                          studentRegistrationProvider
                                                              .notifier,
                                                        )
                                                        .clearSecrets();
                                                    context.push(
                                                      '/register-cif',
                                                    );
                                                  },
                                            child: const Text(
                                              'Crear cuenta de participante',
                                              textAlign: TextAlign.center,
                                            ),
                                          ),
                                        ),
                                        if (kDebugMode) ...[
                                          SizedBox(height: 6.h),
                                          const Center(
                                            child: DevConnectionTriggerChip(),
                                          ),
                                        ],
                                        SizedBox(height: 20.h),
                                        const Spacer(),
                                        // Carousel inferior
                                        SizedBox(
                                          height: 110.h,
                                          child: PageView.builder(
                                            controller: _pageController,
                                            itemCount: _carouselImages.length,
                                            onPageChanged: (int index) {
                                              setState(
                                                () => _currentCarouselPage =
                                                    index,
                                              );
                                            },
                                            itemBuilder:
                                                (
                                                  BuildContext context,
                                                  int index,
                                                ) {
                                                  return Padding(
                                                    padding:
                                                        EdgeInsets.symmetric(
                                                          horizontal: 4.w,
                                                        ),
                                                    child: ClipRRect(
                                                      borderRadius:
                                                          BorderRadius.circular(
                                                            14.r,
                                                          ),
                                                      child: Image.asset(
                                                        _carouselImages[index],
                                                        fit: BoxFit.cover,
                                                      ),
                                                    ),
                                                  );
                                                },
                                          ),
                                        ),
                                        SizedBox(height: 10.h),
                                        // Indicadores del carousel
                                        Row(
                                          mainAxisAlignment:
                                              MainAxisAlignment.center,
                                          children: List<Widget>.generate(
                                            _carouselImages.length,
                                            (index) {
                                              return AnimatedContainer(
                                                duration: const Duration(
                                                  milliseconds: 300,
                                                ),
                                                margin: EdgeInsets.symmetric(
                                                  horizontal: 4.w,
                                                ),
                                                height: 6.h,
                                                width:
                                                    _currentCarouselPage ==
                                                        index
                                                    ? 24.w
                                                    : 6.w,
                                                decoration: BoxDecoration(
                                                  color:
                                                      _currentCarouselPage ==
                                                          index
                                                      ? const Color(0xFF0099A8)
                                                      : const Color(
                                                          0xFF0099A8,
                                                        ).withValues(
                                                          alpha: 0.3,
                                                        ),
                                                  borderRadius:
                                                      BorderRadius.circular(
                                                        3.r,
                                                      ),
                                                ),
                                              );
                                            },
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                ),
                              ),
                            ),
                          ],
                        );
                      },
                    ),
                  ),
                ),
              ),
            ),
          ),
          // Botón de regreso
          SafeArea(
            child: Padding(
              padding: EdgeInsets.only(left: 12.w, top: 8.h),
              child: Align(
                alignment: Alignment.topLeft,
                child: Material(
                  color: Colors.transparent,
                  child: InkWell(
                    onTap: () {
                      final router = GoRouter.of(context);
                      if (router.canPop()) {
                        router.pop();
                        return;
                      }
                      context.go('/role-selection');
                    },
                    borderRadius: BorderRadius.circular(30.r),
                    child: Container(
                      width: 38.w,
                      height: 38.w,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        color: Colors.white.withValues(alpha: 0.35),
                        border: Border.all(
                          color: Colors.white.withValues(alpha: 0.75),
                          width: 1.w,
                        ),
                      ),
                      child: Icon(
                        Icons.arrow_back_ios_new_rounded,
                        size: 17.sp,
                        color: Colors.black87,
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

// ─── Widgets auxiliares ───────────────────────────────────────────────────────

class _GlassGlow extends StatelessWidget {
  const _GlassGlow({required this.size, required this.color});
  final double size;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return IgnorePointer(
      child: Container(
        width: size,
        height: size,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          gradient: RadialGradient(
            colors: <Color>[color, color.withValues(alpha: 0)],
          ),
        ),
      ),
    );
  }
}

class _GlassInput extends StatelessWidget {
  const _GlassInput({
    required this.controller,
    required this.hintText,
    required this.obscureText,
    required this.prefixIcon,
    this.suffixIcon,
    this.keyboardType,
    this.focusNode,
  });

  final TextEditingController controller;
  final String hintText;
  final bool obscureText;
  final IconData prefixIcon;
  final Widget? suffixIcon;
  final TextInputType? keyboardType;
  final FocusNode? focusNode;

  @override
  Widget build(BuildContext context) {
    return TextField(
      controller: controller,
      focusNode: focusNode,
      obscureText: obscureText,
      keyboardType: keyboardType,
      style: GoogleFonts.poppins(
        fontSize: 14.sp,
        fontWeight: FontWeight.w500,
        color: const Color(0xFF333333),
      ),
      decoration: InputDecoration(
        hintText: hintText,
        hintStyle: GoogleFonts.poppins(
          fontSize: 14.sp,
          fontWeight: FontWeight.w500,
          color: const Color(0xFFA4A4A4),
        ),
        filled: true,
        fillColor: Colors.white.withValues(alpha: 0.5),
        contentPadding: EdgeInsets.symmetric(horizontal: 14.w, vertical: 16.h),
        prefixIcon: Icon(
          prefixIcon,
          color: const Color(0xFFA4A4A4),
          size: 20.sp,
        ),
        suffixIcon: suffixIcon,
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(8.r),
          borderSide: BorderSide(
            color: Colors.white.withValues(alpha: 0.16),
            width: 1.w,
          ),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(8.r),
          borderSide: BorderSide(
            color: Colors.white.withValues(alpha: 0.16),
            width: 1.w,
          ),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(8.r),
          borderSide: BorderSide(
            color: const Color(0xFF0099A8).withValues(alpha: 0.5),
            width: 1.5.w,
          ),
        ),
      ),
    );
  }
}
