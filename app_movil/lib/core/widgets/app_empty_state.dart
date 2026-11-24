import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:bolsa_trabajo_uam/core/theme.dart';
import '../theme/app_adaptive_tokens.dart';
import 'app_adaptive_controls.dart';

class AppEmptyState extends StatelessWidget {
  final IconData icon;
  final String title;
  final String subtitle;
  final String? ctaLabel;
  final VoidCallback? onCta;
  final String? imageAsset;
  final bool adaptive;
  final FocusNode? actionFocusNode;
  final bool actionAutofocus;

  const AppEmptyState({
    super.key,
    required this.icon,
    required this.title,
    required this.subtitle,
    this.ctaLabel,
    this.onCta,
    this.imageAsset,
    this.adaptive = false,
    this.actionFocusNode,
    this.actionAutofocus = false,
  });

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: adaptive
          ? const EdgeInsets.all(AppAdaptiveTokens.lg)
          : EdgeInsets.symmetric(horizontal: 24.w, vertical: 32.h),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          if (imageAsset != null)
            ClipOval(
              child: Image.asset(
                imageAsset!,
                width: 220,
                height: 220,
                fit: BoxFit.cover,
                semanticLabel: 'Jaguar UAM con lupa: sin notificaciones',
              ),
            )
          else
            Container(
              padding: EdgeInsets.all(adaptive ? 12 : 24.r),
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: AppColors.primaryLight.withValues(alpha: 0.3),
              ),
              child: Icon(
                icon,
                size: adaptive ? 28 : 64.sp,
                color: adaptive ? AppColors.primaryDark : AppColors.primary,
              ),
            ),
          SizedBox(height: adaptive ? 12 : 24.h),
          Text(
            title,
            textAlign: TextAlign.center,
            style: adaptive
                ? Theme.of(context).textTheme.titleLarge
                : AppTextStyles.heading2,
          ),
          SizedBox(height: adaptive ? 8 : 12.h),
          Text(
            subtitle,
            textAlign: TextAlign.center,
            style: adaptive
                ? Theme.of(context).textTheme.bodyMedium?.copyWith(
                    color: AppAdaptiveTokens.mutedText,
                  )
                : AppTextStyles.body.copyWith(color: AppColors.textSecondary),
          ),
          if (ctaLabel != null && onCta != null) ...[
            SizedBox(height: adaptive ? 16 : 32.h),
            if (adaptive)
              AppActionButton(
                label: ctaLabel!,
                onPressed: onCta,
                secondary: true,
                focusNode: actionFocusNode,
                synchronizeFocus: actionFocusNode != null,
                autofocus: actionAutofocus,
              )
            else
              SizedBox(
                width: double.infinity,
                height: 50.h,
                child: ElevatedButton(
                  onPressed: onCta,
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppColors.primary,
                    foregroundColor: Colors.white,
                    shape: RoundedRectangleBorder(
                      borderRadius: AppDecorations.pill,
                    ),
                    elevation: 0,
                  ),
                  child: Text(
                    ctaLabel!,
                    style: AppTextStyles.title.copyWith(color: Colors.white),
                  ),
                ),
              ),
          ],
        ],
      ),
    );
  }
}
