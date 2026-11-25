import '../widgets/auth_entrance.dart';
import '../widgets/auth_workspace.dart';
import '../widgets/web_login_form.dart';
import 'dart:async';
import 'dart:ui';

import 'package:bolsa_trabajo_uam/core/config/api_config.dart';
import 'package:bolsa_trabajo_uam/core/navigation_back.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/core/widgets/dev_connection_sheet.dart';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart' show kDebugMode, kIsWeb;
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:go_router/go_router.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:bolsa_trabajo_uam/core/theme.dart';

class CompanyLoginScreen extends ConsumerStatefulWidget {
  const CompanyLoginScreen({super.key});

  @override
  ConsumerState<CompanyLoginScreen> createState() => _CompanyLoginScreenState();
}

class _CompanyLoginScreenState extends ConsumerState<CompanyLoginScreen> {
  final TextEditingController _usernameController = TextEditingController();
  final TextEditingController _passwordController = TextEditingController();
  final PageController _pageController = PageController();

  final List<String> _carouselImages = <String>[
    'assets/carrousel/carrousellogin1.png',
    'assets/carrousel/carrousellogin2.png',
    'assets/carrousel/carrousellogin3.png',
  ];

  bool _obscurePassword = true;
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
    _usernameController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  void _startCarouselAutoScroll() {
    if (kIsWeb) return;
    _carouselTimer = Timer.periodic(const Duration(seconds: 4), (_) {
      if (!mounted || !_pageController.hasClients) {
        return;
      }

      final int nextPage = (_currentCarouselPage + 1) % _carouselImages.length;
      _pageController.animateToPage(
        nextPage,
        duration: const Duration(milliseconds: 550),
        curve: Curves.easeInOut,
      );
    });
  }

  String _extractErrorMessage(dynamic responseData) {
    if (responseData is Map<String, dynamic>) {
      final dynamic message = responseData['message'];
      if (message is String && message.trim().isNotEmpty) {
        return message;
      }
    }
    return 'No se pudo iniciar sesion. Intentalo nuevamente.';
  }

  String _networkErrorMessage(DioException error) {
    switch (error.type) {
      case DioExceptionType.connectionTimeout:
      case DioExceptionType.receiveTimeout:
      case DioExceptionType.sendTimeout:
      case DioExceptionType.connectionError:
        return kIsWeb
            ? 'No se pudo conectar al servidor. Verifica tu conexión e inténtalo de nuevo.'
            : 'No se pudo conectar al backend. Verifica la IP del servidor y la red del telefono.';
      case DioExceptionType.transformTimeout:
        return 'La respuesta tardó demasiado en procesarse. Inténtalo nuevamente.';
      case DioExceptionType.badCertificate:
        return 'La conexion al backend no es segura o el certificado no es valido.';
      case DioExceptionType.cancel:
        return 'La solicitud fue cancelada.';
      case DioExceptionType.badResponse:
      case DioExceptionType.unknown:
        return _extractErrorMessage(error.response?.data);
    }
  }

  void _showLoginError(
    String message, {
    Color color = const Color(0xFF8A1F1F),
  }) {
    if (kIsWeb) {
      setState(() => _webError = message);
      return;
    }
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          message,
          style: GoogleFonts.poppins(
            fontSize: 13.sp,
            fontWeight: FontWeight.w500,
          ),
        ),
        backgroundColor: color,
      ),
    );
  }

  Future<void> _login() async {
    if (_isSubmitting) return;
    final String email = _usernameController.text.trim();
    final String password = _passwordController.text.trim();

    if (email.isEmpty || password.isEmpty) {
      _showLoginError(
        'Ingresa tu correo y contrasena para continuar.',
        color: const Color(0xFF0B5C63),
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
        data: <String, String>{'email': email, 'password': password},
      );

      if (!mounted) {
        return;
      }

      final dynamic body = response.data;
      if (body is! Map<String, dynamic>) {
        throw const FormatException('Respuesta inesperada del servidor.');
      }

      final dynamic data = body['data'];
      final Map<String, dynamic> dataMap = data is Map<String, dynamic>
          ? data
          : <String, dynamic>{};

      final dynamic user = dataMap['user'];
      final Map<String, dynamic> userMap = user is Map<String, dynamic>
          ? user
          : <String, dynamic>{};

      final String role = (userMap['role'] ?? '').toString();
      if (role != 'COMPANY') {
        _showLoginError('Esta cuenta no corresponde al portal de empresas.');
        return;
      }

      final String token = (dataMap['token'] ?? '').toString();
      final bool mustChangePassword = dataMap['mustChangePassword'] == true;

      if (mustChangePassword) {
        context.go(
          '/company-force-password',
          extra: <String, dynamic>{'token': token},
        );
        return;
      }

      // Segunda sesión en adelante → dashboard directo (sin onboarding)
      await ref
          .read(sessionProvider.notifier)
          .setToken(token, refreshToken: dataMap['refreshToken'] as String?);
      if (!mounted) return;
      if (!kIsWeb) context.go('/company-dashboard');
    } on DioException catch (e) {
      if (!mounted) {
        return;
      }

      _showLoginError(_networkErrorMessage(e));
    } catch (_) {
      if (!mounted) {
        return;
      }

      _showLoginError('No se pudo iniciar sesión. Inténtalo nuevamente.');
    } finally {
      dio.close(force: true);
      if (mounted) {
        setState(() {
          _isSubmitting = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    if (kIsWeb) {
      return WebLoginForm(
        track: AuthTrack.company,
        email: _usernameController,
        password: _passwordController,
        busy: _isSubmitting,
        error: _webError,
        onSubmit: _login,
        onBack: () => context.popOrGo('/company-welcome'),
        onRecovery: () => context.push('/company-forgot-password'),
        onRegister: () => context.push('/company-terms'),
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
          Align(
            alignment: Alignment.topCenter,
            child: Image.asset(
              'assets/jaguarcinbusiness.png',
              width: 1.sw,
              height: 0.45.sh,
              fit: BoxFit.cover,
            ),
          ),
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
                      colors: <Color>[
                        Colors.white.withValues(alpha: 0.80),
                        Colors.white.withValues(alpha: 0.90),
                      ],
                    ),
                  ),
                  child: SafeArea(
                    top: false,
                    child: LayoutBuilder(
                      builder: (BuildContext context, BoxConstraints constraints) {
                        final double titleBottomGap =
                            (constraints.maxHeight * 0.038)
                                .clamp(14.h, 24.h)
                                .toDouble();

                        return Stack(
                          children: <Widget>[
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
                                        Center(
                                          child: Container(
                                            padding: EdgeInsets.symmetric(
                                              horizontal: 12.w,
                                              vertical: 6.h,
                                            ),
                                            decoration: BoxDecoration(
                                              color: AppColors.primaryLight
                                                  .withValues(alpha: 0.3),
                                              borderRadius: AppDecorations.pill,
                                            ),
                                            child: Row(
                                              mainAxisSize: MainAxisSize.min,
                                              children: [
                                                Icon(
                                                  Icons.business_center_rounded,
                                                  size: 14.sp,
                                                  color: AppColors.primary,
                                                ),
                                                SizedBox(width: 6.w),
                                                Text(
                                                  'PORTAL EMPRESAS',
                                                  style: AppTextStyles.label
                                                      .copyWith(
                                                        color:
                                                            AppColors.primary,
                                                      ),
                                                ),
                                              ],
                                            ),
                                          ),
                                        ),
                                        SizedBox(height: 12.h),
                                        Center(
                                          child: ShaderMask(
                                            blendMode: BlendMode.srcIn,
                                            shaderCallback: (bounds) =>
                                                AppDecorations.primaryGradient
                                                    .createShader(
                                                      Rect.fromLTWH(
                                                        0,
                                                        0,
                                                        bounds.width,
                                                        bounds.height,
                                                      ),
                                                    ),
                                            child: Text(
                                              'Inicia sesión',
                                              style: AppTextStyles.heading1
                                                  .copyWith(
                                                    fontSize: 36.sp,
                                                    shadows: <Shadow>[
                                                      Shadow(
                                                        offset: Offset(0, 4.h),
                                                        blurRadius: 8.r,
                                                        color: Colors.black
                                                            .withValues(
                                                              alpha: 0.25,
                                                            ),
                                                      ),
                                                    ],
                                                  ),
                                            ),
                                          ),
                                        ),
                                        SizedBox(height: titleBottomGap),
                                        Text(
                                          'Correo electrónico',
                                          style: GoogleFonts.poppins(
                                            fontSize: 14.sp,
                                            fontWeight: FontWeight.w500,
                                            color: const Color(0xFF0099A8),
                                          ),
                                        ),
                                        SizedBox(height: 8.h),
                                        _GlassInput(
                                          controller: _usernameController,
                                          hintText: 'correo@empresa.com',
                                          obscureText: false,
                                          prefixIcon:
                                              Icons.person_outline_rounded,
                                        ),
                                        SizedBox(height: 14.h),
                                        Text(
                                          'Contrasena',
                                          style: GoogleFonts.poppins(
                                            fontSize: 14.sp,
                                            fontWeight: FontWeight.w500,
                                            color: const Color(0xFF0099A8),
                                          ),
                                        ),
                                        SizedBox(height: 8.h),
                                        _GlassInput(
                                          controller: _passwordController,
                                          hintText: '********',
                                          obscureText: _obscurePassword,
                                          prefixIcon: Icons.key_outlined,
                                          suffixIcon: IconButton(
                                            tooltip: _obscurePassword
                                                ? 'Mostrar contraseña'
                                                : 'Ocultar contraseña',
                                            onPressed: () {
                                              setState(() {
                                                _obscurePassword =
                                                    !_obscurePassword;
                                              });
                                            },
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
                                        Center(
                                          child: TextButton(
                                            onPressed: () => context.push(
                                              '/company-forgot-password',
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
                                                : () => context.push(
                                                    '/company-terms',
                                                  ),
                                            child: const Text(
                                              'Solicitar acceso para mi empresa',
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
                                        Align(
                                          alignment: Alignment.bottomCenter,
                                          child: Column(
                                            mainAxisSize: MainAxisSize.min,
                                            children: [
                                              SizedBox(
                                                height: 120.h,
                                                child: PageView.builder(
                                                  controller: _pageController,
                                                  itemCount:
                                                      _carouselImages.length,
                                                  onPageChanged: (int index) {
                                                    setState(() {
                                                      _currentCarouselPage =
                                                          index;
                                                    });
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
                                              SizedBox(height: 12.h),
                                              Row(
                                                mainAxisAlignment:
                                                    MainAxisAlignment.center,
                                                children: List.generate(
                                                  _carouselImages.length,
                                                  (index) {
                                                    return AnimatedContainer(
                                                      duration: const Duration(
                                                        milliseconds: 300,
                                                      ),
                                                      margin:
                                                          EdgeInsets.symmetric(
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
                                                            ? AppColors.primary
                                                            : AppColors
                                                                  .primaryLight
                                                                  .withValues(
                                                                    alpha: 0.5,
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

class _GlassGlow extends StatelessWidget {
  const _GlassGlow({required this.size, required this.color});

  final double size;
  final Color color;

  @override
  Widget build(BuildContext context) {
    SystemChrome.setSystemUIOverlayStyle(SystemUiOverlayStyle.dark);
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
  });

  final TextEditingController controller;
  final String hintText;
  final bool obscureText;
  final IconData prefixIcon;
  final Widget? suffixIcon;

  @override
  Widget build(BuildContext context) {
    SystemChrome.setSystemUIOverlayStyle(SystemUiOverlayStyle.dark);
    return TextField(
      controller: controller,
      obscureText: obscureText,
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
            color: const Color(0xFF0099A8).withValues(alpha: 0.35),
            width: 1.w,
          ),
        ),
      ),
    );
  }
}
