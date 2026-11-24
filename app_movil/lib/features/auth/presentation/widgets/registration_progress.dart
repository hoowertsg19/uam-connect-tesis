import 'package:flutter/material.dart';
import 'package:bolsa_trabajo_uam/core/theme.dart';

/// El progreso describe etapas del trámite, incluida la verificación de correo.
class RegistrationProgress extends StatelessWidget {
  const RegistrationProgress({
    super.key,
    required this.step,
    required this.stages,
    required this.description,
  });
  final int step;
  final List<String> stages;
  final String description;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 20),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'Paso $step de ${stages.length} · ${stages[step - 1]}',
          style: AppTextStyles.body.copyWith(
            color: AppColors.primary,
            fontWeight: FontWeight.w600,
          ),
        ),
        const SizedBox(height: 10),
        Semantics(
          label: 'Paso $step de ${stages.length}',
          child: Row(
            children: [
              for (var i = 0; i < stages.length; i++)
                Expanded(
                  child: Container(
                    margin: EdgeInsets.only(
                      right: i == stages.length - 1 ? 0 : 6,
                    ),
                    height: 3,
                    decoration: BoxDecoration(
                      color: i < step
                          ? AppColors.primary
                          : const Color(0xFFDCEAEC),
                      borderRadius: BorderRadius.circular(3),
                    ),
                  ),
                ),
            ],
          ),
        ),
        const SizedBox(height: 10),
        Text(description, style: AppTextStyles.body.copyWith(fontSize: 13)),
      ],
    ),
  );
}
