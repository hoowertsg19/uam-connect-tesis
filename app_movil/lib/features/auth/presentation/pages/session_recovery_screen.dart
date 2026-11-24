import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:bolsa_trabajo_uam/core/config/api_config.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/features/auth/data/registration_service.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/providers/student_registration_provider.dart';

import '../widgets/v2_auth_shells.dart';
import '../widgets/v2_student_auth_views.dart';

class SessionRecoveryScreen extends ConsumerStatefulWidget {
  const SessionRecoveryScreen({super.key});
  @override
  ConsumerState<SessionRecoveryScreen> createState() =>
      _SessionRecoveryScreenState();
}

class _SessionRecoveryScreenState extends ConsumerState<SessionRecoveryScreen> {
  bool _busy = false;
  String? _webError;
  Future<bool> _logout() async {
    try {
      await ref.read(sessionProvider.notifier).logout();
      return true;
    } on SessionUnavailable {
      if (!kIsWeb) rethrow;
      // No anunciar éxito del borrado ni dejar una excepción sin manejar.
      return false;
    }
  }

  Future<void> _resume(SessionReviewRequired pending) async {
    if (_busy) return;
    setState(() {
      _busy = true;
      _webError = null;
    });
    final dio = ApiConfig.createDio(
      BaseOptions(
        baseUrl: ApiConfig.baseUrl,
        connectTimeout: const Duration(seconds: 12),
        receiveTimeout: const Duration(seconds: 20),
      ),
    );
    try {
      final response = await dio.post(
        'auth/registration-review/resume',
        options: Options(headers: {'Authorization': 'Bearer ${pending.token}'}),
      );
      final envelope = response.data;
      final data = envelope is Map ? envelope['data'] : null;
      final reviewToken = data is Map ? data['reviewToken'] : null;
      if (envelope is! Map ||
          envelope['success'] != true ||
          reviewToken is! String ||
          reviewToken.isEmpty) {
        throw Exception('No se pudo reanudar la revisión.');
      }
      final profile = await ref
          .read(registrationServiceProvider)
          .verifiedProfile(reviewToken);
      final cif = profile['cif'];
      final role = profile['role'];
      if (cif is! String ||
          cif.isEmpty ||
          (role != 'STUDENT' && role != 'ALUMNI')) {
        throw Exception('No se pudo verificar la información del registro.');
      }
      if (!mounted || ref.read(sessionProvider).error != pending) return;
      final notifier = ref.read(studentRegistrationProvider.notifier);
      notifier.updateInstitutionalCheck(cif: cif, role: role as String);
      notifier.applyVerifiedProfile(reviewToken, profile);
      context.go('/register-name');
    } catch (e) {
      if (mounted) {
        if (kIsWeb) {
          setState(
            () => _webError =
                'No se pudo reanudar la revisión. Inténtalo nuevamente.',
          );
          return;
        }
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'No se pudo reanudar la revisión. Inténtalo nuevamente.',
            ),
          ),
        );
      }
    } finally {
      dio.close(force: true);
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final session = ref.watch(sessionProvider);
    final error = session.error;
    final review = error is SessionReviewRequired;
    final email = error is SessionEmailRequired;
    if (kIsWeb) {
      return V2AuthRecoveryCardView(
        icon: review
            ? Icons.fact_check_outlined
            : email
            ? Icons.mark_email_unread_outlined
            : Icons.wifi_tethering_error_rounded,
        eyebrow: 'RECUPERACIÓN DE SESIÓN',
        title: review
            ? 'Completa tu registro'
            : email
            ? 'Confirma tu correo'
            : 'No se pudo comprobar tu sesión',
        subtitle: review
            ? 'Retoma la revisión de tus datos para continuar.'
            : email
            ? 'Confirma tu correo para continuar.'
            : 'Revisa la conexión y los permisos de almacenamiento del navegador e inténtalo de nuevo.',
        primaryLabel: review
            ? 'Continuar revisión'
            : email
            ? 'Verificar correo'
            : 'Reintentar',
        primaryBusy: session.isLoading || _busy,
        bannerKind: _webError != null ? V2BannerKind.error : V2BannerKind.info,
        bannerMessage: _webError,
        onLogoTap: () => context.go('/welcome'),
        onPrimary: () async {
          if (error is SessionReviewRequired) {
            await _resume(error);
          } else if (error is SessionEmailRequired) {
            if (!await _logout()) return;
            if (!context.mounted) return;
            if (error.requestId != null && error.requestId!.isNotEmpty) {
              context.go(
                '/register-email-verification',
                extra: error.requestId,
              );
            } else {
              context.go('/login');
            }
          } else {
            ref.invalidate(sessionProvider);
          }
        },
        secondaryLabel: 'Cerrar sesión',
        onSecondary: _busy
            ? null
            : () async {
                if (!await _logout()) return;
                if (context.mounted) context.go('/login');
              },
      );
    }
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  review
                      ? 'Completa tu registro'
                      : email
                      ? 'Confirma tu correo'
                      : 'No se pudo comprobar tu sesión',
                  textAlign: TextAlign.center,
                  style: Theme.of(context).textTheme.headlineSmall,
                ),
                const SizedBox(height: 12),
                Text(
                  review
                      ? 'Retoma la revisión de tus datos para continuar.'
                      : email
                      ? 'Confirma tu correo para continuar.'
                      : kIsWeb
                      ? 'Revisa la conexión y los permisos de almacenamiento del navegador e inténtalo de nuevo.'
                      : 'Revisa tu conexión e inténtalo de nuevo. Tu sesión se conserva.',
                  textAlign: TextAlign.center,
                ),
                const SizedBox(height: 20),
                if (session.isLoading || _busy)
                  const CircularProgressIndicator()
                else
                  FilledButton(
                    onPressed: () async {
                      if (error is SessionReviewRequired) {
                        await _resume(error);
                      } else if (error is SessionEmailRequired) {
                        if (!await _logout()) return;
                        if (context.mounted) {
                          if (error.requestId != null &&
                              error.requestId!.isNotEmpty) {
                            context.go(
                              '/register-email-verification',
                              extra: error.requestId,
                            );
                          } else {
                            context.go('/login');
                          }
                        }
                      } else {
                        ref.invalidate(sessionProvider);
                      }
                    },
                    child: Text(
                      review
                          ? 'Continuar revisión'
                          : email
                          ? 'Verificar correo'
                          : 'Reintentar',
                    ),
                  ),
                TextButton(
                  onPressed: _busy
                      ? null
                      : () async {
                          if (!await _logout()) return;
                          if (context.mounted) context.go('/login');
                        },
                  child: const Text('Cerrar sesión'),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
