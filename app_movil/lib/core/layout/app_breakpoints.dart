/// Tramos de composición en píxeles lógicos del espacio asignado.
enum AppWidth {
  compact,
  medium,
  expanded,
  wide;

  static AppWidth fromWidth(double width) => switch (width) {
    < 600 => compact,
    < 840 => medium,
    < 1200 => expanded,
    _ => wide,
  };

  double get gutter => switch (this) {
    compact => 16,
    medium => 24,
    expanded || wide => 32,
  };
}
