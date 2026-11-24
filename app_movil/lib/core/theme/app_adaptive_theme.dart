import 'package:flutter/material.dart';

import '../layout/app_breakpoints.dart';
import 'app_adaptive_tokens.dart';
import 'app_colors.dart';
import 'app_text_styles.dart';

/// Variante optativa para composiciones nuevas. Sus tamaños son lógicos.
abstract final class AppAdaptiveTheme {
  static ThemeData data(AppWidth width, {bool reducedMotion = false}) {
    final roomy = width.index >= AppWidth.expanded.index;
    final scheme = ColorScheme.fromSeed(seedColor: AppColors.primary).copyWith(
      primary: AppColors.primaryDark,
      onPrimary: Colors.white,
      primaryContainer: AppColors.primarySurface,
      onPrimaryContainer: AppAdaptiveTokens.focus,
      surface: AppColors.surface,
      onSurface: AppAdaptiveTokens.v2Ink,
      onSurfaceVariant: AppAdaptiveTokens.mutedText,
      outline: AppAdaptiveTokens.fieldBorder,
      outlineVariant: AppAdaptiveTokens.v2SidebarBorder,
      error: AppAdaptiveTokens.errorText,
    );
    final body = AppTextStyles.poppins(
      size: roomy ? 16 : 14,
      color: AppAdaptiveTokens.v2Ink,
      height: 1.5,
    );
    final text = TextTheme(
      displaySmall: AppTextStyles.pageTitle,
      headlineMedium: AppTextStyles.poppins(
        size: roomy ? 32 : 26,
        weight: FontWeight.w700,
        color: AppAdaptiveTokens.v2HeadingInk,
        height: 1.15,
      ),
      headlineSmall: AppTextStyles.poppins(
        size: roomy ? 24 : 20,
        weight: FontWeight.w700,
        color: AppAdaptiveTokens.v2Ink,
      ),
      titleLarge: AppTextStyles.poppins(
        size: roomy ? 18 : 16,
        weight: FontWeight.w600,
        color: AppAdaptiveTokens.v2Ink,
      ),
      titleMedium: AppTextStyles.poppins(
        size: 16,
        weight: FontWeight.w600,
        color: AppAdaptiveTokens.v2Ink,
      ),
      bodyLarge: body,
      bodyMedium: body,
      bodySmall: AppTextStyles.poppins(
        size: roomy ? 14 : 12,
        color: AppAdaptiveTokens.v2Muted,
      ),
      labelLarge: AppTextStyles.poppins(
        size: 14,
        weight: FontWeight.w600,
        color: AppAdaptiveTokens.v2Ink,
      ),
      labelMedium: AppTextStyles.poppins(
        size: 12,
        weight: FontWeight.w600,
        color: AppAdaptiveTokens.v2ActionContrast,
      ),
    );
    final duration = reducedMotion
        ? Duration.zero
        : AppAdaptiveTokens.v2InteractionDuration;
    OutlineInputBorder outline(Color color, [double thickness = 1]) =>
        OutlineInputBorder(
          borderRadius: BorderRadius.circular(8),
          borderSide: BorderSide(color: color, width: thickness),
        );
    return ThemeData(
      useMaterial3: true,
      colorScheme: scheme,
      textTheme: text,
      scaffoldBackgroundColor: AppColors.background,
      dividerTheme: const DividerThemeData(
        color: AppAdaptiveTokens.v2SidebarBorder,
        thickness: 1,
        space: 1,
      ),
      visualDensity: VisualDensity.standard,
      materialTapTargetSize: MaterialTapTargetSize.padded,
      splashFactory: reducedMotion ? NoSplash.splashFactory : null,
      filledButtonTheme: FilledButtonThemeData(
        style: _button(filled: true, duration: duration),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: _button(outlined: true, duration: duration),
      ),
      textButtonTheme: TextButtonThemeData(style: _button(duration: duration)),
      menuTheme: MenuThemeData(
        style: MenuStyle(
          backgroundColor: const WidgetStatePropertyAll(AppColors.surface),
          elevation: const WidgetStatePropertyAll(
            AppAdaptiveTokens.menuElevation,
          ),
          shape: WidgetStatePropertyAll(
            RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(
                AppAdaptiveTokens.controlRadius,
              ),
            ),
          ),
        ),
      ),
      menuButtonTheme: MenuButtonThemeData(style: _button(duration: duration)),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: AppColors.surface,
        hoverColor: AppAdaptiveTokens.hoverSurface,
        contentPadding: const EdgeInsets.symmetric(
          horizontal: AppAdaptiveTokens.lg,
          vertical: AppAdaptiveTokens.md,
        ),
        constraints: const BoxConstraints(minHeight: AppAdaptiveTokens.target),
        border: outline(AppAdaptiveTokens.fieldBorder),
        enabledBorder: outline(AppAdaptiveTokens.fieldBorder),
        focusedBorder: outline(AppAdaptiveTokens.focus, 2),
        disabledBorder: outline(AppColors.border),
        errorBorder: outline(AppAdaptiveTokens.errorText),
        focusedErrorBorder: outline(AppAdaptiveTokens.errorText, 2),
        errorStyle: text.bodySmall?.copyWith(
          color: AppAdaptiveTokens.errorText,
        ),
        helperStyle: text.bodySmall,
        errorMaxLines: 8,
        helperMaxLines: 8,
      ),
    );
  }

  static ButtonStyle _button({
    bool filled = false,
    bool outlined = false,
    required Duration duration,
  }) => ButtonStyle(
    minimumSize: const WidgetStatePropertyAll(
      Size(AppAdaptiveTokens.target, AppAdaptiveTokens.target),
    ),
    padding: const WidgetStatePropertyAll(
      EdgeInsets.symmetric(
        horizontal: AppAdaptiveTokens.lg,
        vertical: AppAdaptiveTokens.md,
      ),
    ),
    shape: WidgetStatePropertyAll(
      RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AppAdaptiveTokens.controlRadius),
      ),
    ),
    animationDuration: duration,
    elevation: const WidgetStatePropertyAll(0),
    textStyle: WidgetStatePropertyAll(
      AppTextStyles.poppins(size: 14, weight: FontWeight.w600),
    ),
    foregroundColor: WidgetStateProperty.resolveWith((states) {
      if (states.contains(WidgetState.disabled)) {
        return AppAdaptiveTokens.disabledText;
      }
      return filled ? Colors.white : AppAdaptiveTokens.focus;
    }),
    backgroundColor: WidgetStateProperty.resolveWith((states) {
      if (states.contains(WidgetState.disabled)) {
        return AppAdaptiveTokens.disabledSurface;
      }
      if (states.contains(WidgetState.pressed)) {
        return filled
            ? const Color(0xFF00434A)
            : AppAdaptiveTokens.pressedSurface;
      }
      if (states.contains(WidgetState.hovered)) {
        return filled
            ? const Color(0xFF006570)
            : AppAdaptiveTokens.hoverSurface;
      }
      return filled ? AppColors.primaryDark : Colors.transparent;
    }),
    overlayColor: const WidgetStatePropertyAll(Colors.transparent),
    side: WidgetStateProperty.resolveWith((states) {
      if (states.contains(WidgetState.focused)) {
        return BorderSide(
          color: filled ? Colors.white : AppAdaptiveTokens.focus,
          width: 2,
        );
      }
      return BorderSide(
        color: outlined ? AppAdaptiveTokens.fieldBorder : Colors.transparent,
        width: 2,
      );
    }),
  );
}
