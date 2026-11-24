import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:google_fonts/google_fonts.dart';
import 'app_colors.dart';

class AppTextStyles {
  static TextStyle poppins({
    double? size,
    FontWeight weight = FontWeight.w400,
    Color color = AppColors.textPrimary,
    double height = 1.4,
    double? letterSpacing,
  }) => GoogleFonts.poppins(
    fontSize: size,
    fontWeight: weight,
    color: color,
    height: height,
    letterSpacing: letterSpacing,
  );

  static TextStyle get pageTitle => poppins(
    size: 32,
    weight: FontWeight.w700,
    color: AppColors.primary,
    height: 1.1,
  );
  static TextStyle get heading1 => pageTitle;
  static TextStyle get heading2 => poppins(
    size: 24.sp,
    weight: FontWeight.w700,
    color: AppColors.primary,
    height: 1.15,
  );
  static TextStyle get title => poppins(size: 16.sp, weight: FontWeight.w600);
  static TextStyle get body => poppins(size: 14.sp);
  static TextStyle get caption =>
      poppins(size: 11.sp, color: AppColors.textSecondary);
  static TextStyle get label =>
      poppins(size: 10.sp, weight: FontWeight.w700, letterSpacing: 0.5);
}
