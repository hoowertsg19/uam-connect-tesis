/**
 * Tokens de diseño oficiales UAM Connect — Figma V2
 * Fuentes: Página 11 (V2 Foundations & Components), Página 12 (AUTH-01),
 * Página 15 (V2 Responsive & Motion) y `app_adaptive_tokens.dart` / `motion.dart`.
 */

export const v2Colors = {
  brand: "#0099A8",
  action: "#007985",
  actionContrast: "#007A87",
  deepDark: "#073F4B",
  ink: "#142E38",
  headingInk: "#14343E",
  muted: "#566D77",
  secondaryText: "#647982",
  line: "#D8E3E6",
  dividerSoft: "#DFECEB",
  sidebarBorder: "#DCE9EB",
  tint: "#E7F6F6",
  canvas: "#F4F7F8",
  pageBackground: "#FBFDFD",
  surfaceSoft: "#F0FAFB",
  highlightCyan: "#0ED8DD",
  participantBg: "#EDF9F8",
  participantHover: "#E1F5F3",
  participantBorder: "#9EE0E2",
  participantBadgeBg: "#D5F0EE",
  participantBadgeInk: "#006A78",
  participantArrowCircle: "#008A98",
  companyBorder: "#DDE8E9",
  companyAccentBar: "#A4CED0",
  companyBadgeBg: "#ECF4F5",
  companyBadgeInk: "#365A66",
  error: "#B33232",
  errorBg: "#FDEEEE",
  warning: "#825500",
  warningBg: "#FFF4D9",
  success: "#17694A",
  successBg: "#E9F5EE",
  info: "#007A87",
  infoBg: "#E7F6F6",
} as const;

export const v2Spacing = {
  xs: "4px",
  sm: "8px",
  md: "12px",
  lg: "16px",
  xl: "24px",
  xxl: "32px",
  section: "48px",
} as const;

export const v2Radii = {
  control: "8px",
  card: "12px",
  panel: "16px",
  hero: "22px",
  editorialCard: "24px",
  pill: "9999px",
} as const;

export const v2Breakpoints = {
  mobileSmall: 320,
  mobile: 390,
  tablet: 768,
  desktop: 1024,
  wide: 1440,
} as const;

export const v2Motion = {
  microInteractionMs: 120,
  interactionMs: 140,
  stateChangeMs: 180,
  panelEntryMs: 240,
  easingStandard: "cubic-bezier(0.22, 1, 0.36, 1)",
} as const;

export const v2Shadows = {
  card: "0 1px 3px rgba(7, 63, 75, 0.05), 0 8px 24px rgba(7, 63, 75, 0.04)",
  cardHover:
    "0 4px 12px rgba(7, 63, 75, 0.08), 0 14px 28px rgba(0, 121, 133, 0.08)",
  elevated: "0 14px 28px rgba(7, 63, 75, 0.14)",
} as const;
