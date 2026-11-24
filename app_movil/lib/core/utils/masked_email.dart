String maskedEmail(String value) {
  final pieces = value.trim().split('@');
  if (pieces.length != 2 || pieces.first.isEmpty) return 'Correo protegido';
  final visible = pieces.first.substring(0, pieces.first.length > 2 ? 2 : 1);
  return '$visible***@${pieces.last}';
}
