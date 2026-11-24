import 'package:flutter/material.dart';

import 'app_colors.dart';

/// Escala lógica de las composiciones adaptativas.
abstract final class AppAdaptiveTokens {
  static const xs = 4.0;
  static const sm = 8.0;
  static const md = 12.0;
  static const lg = 16.0;
  static const xl = 24.0;
  static const xxl = 32.0;
  static const section = 48.0;

  static const content = 1440.0;
  static const denseWorkspace = 1600.0;
  static const form = 800.0;
  static const fields = 480.0;
  static const reading = 720.0;
  static const rail = 80.0;
  static const sidebar = 240.0;
  static const target = 48.0;
  static const controlRadius = 12.0;
  static const panelRadius = 16.0;
  static const heroRadius = 20.0;
  static const raised = 1.0;
  static const menuElevation = 3.0;

  static const focus = Color(0xFF00585E);
  static const fieldBorder = Color(0xFF778493);
  static const mutedText = Color(0xFF536170);
  static const disabledText = Color(0xFF566474);
  static const disabledSurface = Color(0xFFE9EEF1);

  // Tonos de texto para las superficies de estado ya existentes.
  static const successText = Color(0xFF056044);
  static const warningText = Color(0xFF854500);
  static const errorText = Color(0xFFA32121);
  static const infoText = Color(0xFF174C9C);
  static const hoverSurface = AppColors.primarySurface;
  static const pressedSurface = Color(0xFFDCEFF1);

  // Tokens oficiales Web Experience 2.0 (Design System V2 · Figma Pagina 11).
  static const v2Brand = Color(0xFF0099A8);
  static const v2Action = Color(0xFF007985);
  static const v2ActionContrast = Color(0xFF007A87);
  static const v2DeepDark = Color(0xFF073F4B);
  static const v2Ink = Color(0xFF142E38);
  static const v2HeadingInk = Color(0xFF14343E);
  static const v2Muted = Color(0xFF566D77);
  static const v2SecondaryText = Color(0xFF647982);
  static const v2Line = Color(0xFFD8E3E6);
  static const v2SidebarBorder = Color(0xFFDCE9EB);
  static const v2Tint = Color(0xFFE7F6F6);
  static const v2SidebarActive = Color(0xFFE6F7F5);
  static const v2SidebarInactive = Color(0xFF42566A);
  static const v2Canvas = Color(0xFFF4F7F8);
  static const v2SurfaceSoft = Color(0xFFF0FAFB);
  static const v2ParticipantCardBg = Color(0xFFEDF9F8);
  static const v2ParticipantCardBorder = Color(0xFF9EE0E2);
  static const v2CompanyCardBorder = Color(0xFFDDE8E9);
  static const v2CompanyAccentBar = Color(0xFFA4CED0);
  static const v2HighlightCyan = Color(0xFF0ED8DD);
  static const v2InteractionDuration = Duration(milliseconds: 120);
}
