import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:bolsa_trabajo_uam/core/theme.dart';
import '../theme/app_adaptive_tokens.dart';

class AppStatusBadge extends StatelessWidget {
  final String status;
  final bool adaptive;

  const AppStatusBadge({
    super.key,
    required this.status,
    this.adaptive = false,
  });

  @override
  Widget build(BuildContext context) {
    Color bgColor;
    Color textColor;
    String label;

    switch (status.toUpperCase()) {
      case 'ACTIVE':
        bgColor = AppColors.successSoft;
        textColor = adaptive
            ? AppAdaptiveTokens.successText
            : AppColors.success;
        label = 'ACTIVA';
        break;
      case 'PENDING':
        bgColor = AppColors.warningSoft;
        textColor = adaptive
            ? AppAdaptiveTokens.warningText
            : AppColors.warning;
        label = 'PENDIENTE';
        break;
      case 'CLOSED':
        bgColor = AppColors.textDisabled.withValues(alpha: 0.2);
        textColor = adaptive
            ? AppAdaptiveTokens.mutedText
            : AppColors.textSecondary;
        label = 'CERRADA';
        break;
      case 'REJECTED':
        bgColor = AppColors.errorSoft;
        textColor = adaptive ? AppAdaptiveTokens.errorText : AppColors.error;
        label = 'RECHAZADA';
        break;
      case 'DRAFT':
      default:
        bgColor = AppColors.infoSoft;
        textColor = adaptive ? AppAdaptiveTokens.infoText : AppColors.info;
        label = 'BORRADOR';
        break;
    }

    return Container(
      padding: adaptive
          ? const EdgeInsets.symmetric(horizontal: 12, vertical: 4)
          : EdgeInsets.symmetric(horizontal: 10.w, vertical: 4.h),
      decoration: BoxDecoration(
        color: bgColor,
        borderRadius: adaptive
            ? BorderRadius.circular(99)
            : AppDecorations.pill,
      ),
      child: Text(
        label,
        style:
            (adaptive
                    ? Theme.of(context).textTheme.labelMedium!
                    : AppTextStyles.label)
                .copyWith(color: textColor, letterSpacing: 0.5),
      ),
    );
  }
}
