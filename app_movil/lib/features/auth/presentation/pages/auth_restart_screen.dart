import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/layout/adaptive_content.dart';
import '../../../../core/theme/app_adaptive_tokens.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/widgets/app_adaptive_controls.dart';
import '../widgets/auth_workspace.dart';
import '../widgets/v2_student_auth_views.dart';

/// Un refresh solo conserva el identificador público del paso.
class AuthRestartScreen extends StatelessWidget {
  const AuthRestartScreen({super.key, required this.step});

  final String step;

  @override
  Widget build(BuildContext context) {
    final (label, destination) = switch (step) {
      'registro' => ('Volver al registro', '/register-cif'),
      'empresa' => ('Volver a la solicitud', '/company-register-step1'),
      'recuperacion' => ('Solicitar otro código', '/company-forgot-password'),
      'seguridad' => ('Volver a verificar', '/company-security-verify'),
      'activacion' => ('Volver al acceso de empresas', '/company-login'),
      _ => ('Volver al acceso', '/login'),
    };
    if (kIsWeb) {
      return V2AuthRecoveryCardView(
        icon: Icons.lock_clock_outlined,
        eyebrow: 'SESIÓN Y NAVEGACIÓN SEGURA',
        title: 'Retoma el proceso',
        subtitle:
            'El paso temporal ya no está disponible. Por seguridad, vuelve a la pantalla anterior y completa la verificación de nuevo.',
        primaryLabel: label,
        onPrimary: () => context.go(destination),
        secondaryLabel: 'Elegir otro tipo de acceso',
        onSecondary: () => context.go('/role-selection'),
        onLogoTap: () => context.go('/welcome'),
      );
    }
    return AuthWorkspace(
      track: AuthTrack.recovery,
      child: Scaffold(
        backgroundColor: AppColors.surface,
        body: SafeArea(
          child: SingleChildScrollView(
            padding: const EdgeInsets.symmetric(
              vertical: AppAdaptiveTokens.section,
            ),
            child: AdaptiveContent(
              maxWidth: AppAdaptiveTokens.fields,
              child: Builder(
                builder: (context) => Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    const Align(
                      alignment: AlignmentDirectional.centerStart,
                      child: Icon(
                        Icons.lock_clock_outlined,
                        color: AppColors.primary,
                        size: 36,
                      ),
                    ),
                    const SizedBox(height: AppAdaptiveTokens.xl),
                    Semantics(
                      header: true,
                      child: Text(
                        'Retoma el proceso',
                        style: Theme.of(context).textTheme.displaySmall,
                      ),
                    ),
                    const SizedBox(height: AppAdaptiveTokens.md),
                    const Text(
                      'El paso temporal ya no está disponible. Por seguridad, vuelve a la pantalla anterior y completa la verificación de nuevo.',
                    ),
                    const SizedBox(height: AppAdaptiveTokens.xxl),
                    AppActionButton(
                      label: label,
                      onPressed: () => context.go(destination),
                    ),
                    const SizedBox(height: AppAdaptiveTokens.md),
                    AppActionButton(
                      label: 'Elegir otro tipo de acceso',
                      secondary: true,
                      onPressed: () => context.go('/role-selection'),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
