import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:bolsa_trabajo_uam/core/theme.dart';
import '../theme/app_adaptive_tokens.dart';

class AppMetricCard extends StatelessWidget {
  final String title;
  final String value;
  final IconData icon;
  final VoidCallback? onTap;
  final bool adaptive;

  const AppMetricCard({
    super.key,
    required this.title,
    required this.value,
    required this.icon,
    this.onTap,
    this.adaptive = false,
  });

  @override
  Widget build(BuildContext context) {
    final radius = adaptive
        ? BorderRadius.circular(AppAdaptiveTokens.panelRadius)
        : AppDecorations.lg;
    final iconSize = adaptive ? 20.0 : 20.sp;
    return Container(
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: radius,
        border: adaptive ? Border.all(color: AppColors.border) : null,
        boxShadow: adaptive ? null : AppDecorations.cardShadow,
      ),
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          borderRadius: radius,
          onTap: onTap,
          focusColor: adaptive ? AppAdaptiveTokens.pressedSurface : null,
          child: Padding(
            padding: EdgeInsets.all(adaptive ? 16 : 16.r),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Container(
                      padding: EdgeInsets.all(adaptive ? 8 : 8.r),
                      decoration: BoxDecoration(
                        color: AppColors.primarySurface,
                        borderRadius: adaptive
                            ? BorderRadius.circular(8)
                            : AppDecorations.sm,
                      ),
                      child: Icon(
                        icon,
                        color: adaptive
                            ? AppColors.primaryDark
                            : AppColors.primary,
                        size: iconSize,
                      ),
                    ),
                    if (onTap != null)
                      Icon(
                        Icons.chevron_right_rounded,
                        color: AppColors.textDisabled,
                        size: iconSize,
                      ),
                  ],
                ),
                SizedBox(height: adaptive ? 12 : 12.h),
                Text(
                  value,
                  style: adaptive
                      ? AppTextStyles.poppins(
                          size: 28,
                          weight: FontWeight.w700,
                          color: AppColors.primaryDark,
                        )
                      : AppTextStyles.heading1.copyWith(height: 1.0),
                ),
                SizedBox(height: adaptive ? 4 : 4.h),
                Text(
                  title,
                  style: adaptive
                      ? Theme.of(context).textTheme.bodySmall
                      : AppTextStyles.caption,
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
