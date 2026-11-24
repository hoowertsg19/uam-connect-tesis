const Map<String, List<String>> institutionalFacultyMajors = {
  'Facultad de Ciencias Administrativas y Económicas': [
    'Administración de Empresas',
    'Contabilidad y Finanzas',
    'Economía Empresarial',
    'Negocios Internacionales',
  ],
  'Facultad de Ingeniería y Arquitectura': [
    'Arquitectura',
    'Ingeniería Civil',
    'Ingeniería Industrial',
    'Ingeniería en Sistemas de Información',
  ],
  'Facultad de Marketing, Diseño y Ciencias de la Comunicación': [
    'Marketing y Publicidad',
    'Diseño y Comunicación Visual',
    'Comunicación y Relaciones Públicas',
  ],
  'Facultad de Ciencias Médicas': ['Medicina', 'Psicología', 'Nutrición'],
  'Facultad de Ciencias Jurídicas, Humanidades y Relaciones Internacionales': [
    'Derecho',
    'Diplomacia y Relaciones Internacionales',
  ],
  'Facultad de Odontología': ['Odontología'],
  'UAM College': [
    'Global Management',
    'Global Finance',
    'Strategic Marketing',
    'International Development',
  ],
};
final institutionalCareers =
    institutionalFacultyMajors.values.expand((v) => v).toList()..sort();
