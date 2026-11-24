import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:bolsa_trabajo_uam/core/theme.dart';
import 'package:bolsa_trabajo_uam/core/navigation_back.dart';

import '../widgets/v2_company_auth_views.dart';

class CompanyTermsScreen extends StatelessWidget {
  const CompanyTermsScreen({super.key});
  static const List<String> _terms = [
    'Proporcionar información veraz y actualizada al solicitar acceso al piloto.',
    'Usar un correo disponible para recibir comunicaciones sobre la cuenta de empresa.',
    'Usar la plataforma para gestionar oportunidades y procesos de selección.',
    'Tratar de forma confidencial los datos de candidatos y usarlos únicamente para evaluar sus postulaciones.',
    'Mantener las oportunidades actualizadas y comunicar sus condiciones con claridad.',
    'La solicitud queda sujeta a revisión de coordinación. El acceso al piloto no implica aprobación automática de vacantes ni contratación.',
  ];

  @override
  Widget build(BuildContext context) {
    if (kIsWeb) {
      return V2CompanyTermsView(
        terms: _terms,
        onAccept: () => context.push('/company-register-step1'),
        onBack: () => context.popOrGo('/company-login'),
        onLogoTap: () => context.go('/welcome'),
      );
    }

    return Scaffold(
    backgroundColor: Colors.white,
    appBar: AppBar(
      leading: IconButton(
        tooltip: 'Volver',
        icon: const Icon(Icons.arrow_back_rounded),
        onPressed: () => context.popOrGo('/company-login'),
      ),
      title: Text(
        'Acceso para empresas',
        style: AppTextStyles.body.copyWith(fontWeight: FontWeight.w600),
      ),
    ),
    body: SafeArea(
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 600),
          child: Column(
            children: [
              Expanded(
                child: SingleChildScrollView(
                  padding: const EdgeInsets.fromLTRB(24, 12, 24, 24),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Términos y Condiciones',
                        style: AppTextStyles.pageTitle,
                      ),
                      const SizedBox(height: 12),
                      Text(
                        'Al registrarse, la empresa acepta:',
                        style: AppTextStyles.title,
                      ),
                      const SizedBox(height: 24),
                      for (var i = 0; i < _terms.length; i++)
                        Padding(
                          padding: const EdgeInsets.only(bottom: 20),
                          child: Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                '${i + 1}.',
                                style: AppTextStyles.body.copyWith(
                                  color: AppColors.primary,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                              const SizedBox(width: 12),
                              Expanded(
                                child: Text(
                                  _terms[i],
                                  style: AppTextStyles.body.copyWith(
                                    height: 1.6,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                    ],
                  ),
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(24, 12, 24, 16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Text(
                      "Al pulsar 'Aceptar y Continuar', confirmas haber leído, entendido y aceptado estos términos.",
                      style: AppTextStyles.body.copyWith(fontSize: 12),
                    ),
                    const SizedBox(height: 12),
                    FilledButton(
                      style: FilledButton.styleFrom(
                        padding: const EdgeInsets.all(16),
                        minimumSize: const Size(double.infinity, 52),
                        shape: RoundedRectangleBorder(
                          borderRadius: AppDecorations.authButton,
                        ),
                      ),
                      onPressed: () => context.push('/company-register-step1'),
                      child: const Text('Aceptar y Continuar'),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    ),
    );
  }
}
