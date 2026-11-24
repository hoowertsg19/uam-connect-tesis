import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

import 'package:bolsa_trabajo_uam/core/theme.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/core/utils/participant_photo.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

class StudentProfilePhoto extends ConsumerWidget {
  const StudentProfilePhoto({
    super.key,
    required this.radius,
    this.imageUrl,
    this.initials,
    this.backgroundColor = AppColors.primarySurface,
    this.foregroundColor = AppColors.primaryDark,
    this.fallbackIcon = Icons.person_rounded,
  });

  final double radius;
  final String? imageUrl;
  final String? initials;
  final Color backgroundColor;
  final Color foregroundColor;
  final IconData fallbackIcon;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final image = participantPhoto(imageUrl, ref.watch(sessionProvider).asData?.value);
    final double size = radius * 2;

    return ClipOval(
      child: SizedBox(
        width: size,
        height: size,
        child: image == null
            ? _fallback()
            : Image(
                image: image,
                fit: BoxFit.cover,
                errorBuilder: (_, _, _) => _fallback(),
                loadingBuilder: (context, child, loadingProgress) {
                  if (loadingProgress == null) return child;
                  return _loadingFallback();
                },
              ),
      ),
    );
  }

  Widget _loadingFallback() {
    return Container(
      color: backgroundColor,
      alignment: Alignment.center,
      child: SizedBox(
        width: (radius * 0.44).sp,
        height: (radius * 0.44).sp,
        child: CircularProgressIndicator(
          strokeWidth: 2,
          color: foregroundColor.withValues(alpha: 0.45),
        ),
      ),
    );
  }

  Widget _fallback() {
    final String normalizedInitials = initials?.trim() ?? '';

    return Container(
      color: backgroundColor,
      alignment: Alignment.center,
      child: normalizedInitials.isEmpty
          ? Icon(fallbackIcon, color: foregroundColor, size: (radius * 0.58).sp)
          : Text(
              normalizedInitials,
              maxLines: 1,
              overflow: TextOverflow.clip,
              style: AppTextStyles.poppins(
                size: (radius * 0.43).sp,
                weight: FontWeight.w800,
                color: foregroundColor,
                height: 1,
              ),
            ),
    );
  }
}
