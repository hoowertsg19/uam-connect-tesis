String compactMajorName(String major) {
  final String normalizedMajor = major.trim();
  if (normalizedMajor.isEmpty) return 'Perfil UAM';

  const Map<String, String> compactNames = <String, String>{
    'Administración de Empresas': 'Admin. Empresas',
    'Contabilidad y Finanzas': 'Conta. y Finanzas',
    'Economía Empresarial': 'Econ. Empresarial',
    'Negocios Internacionales': 'Neg. Internacionales',
    'Ingeniería Civil': 'Ing. Civil',
    'Ingeniería Industrial': 'Ing. Industrial',
    'Ingeniería en Sistemas de Información': 'Ing. Sistemas',
    'Marketing y Publicidad': 'Mkt. y Publicidad',
    'Diseño y Comunicación Visual': 'Diseño Visual',
    'Comunicación y Relaciones Públicas': 'Com. y RRPP',
    'Diplomacia y Relaciones Internacionales': 'Diplomacia y RRII',
    'Strategic Marketing': 'Strategic Mkt.',
    'International Development': 'Intl. Development',
  };

  return compactNames[normalizedMajor] ?? normalizedMajor;
}
