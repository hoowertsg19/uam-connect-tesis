import 'package:flutter/material.dart';
import '../../../../core/theme.dart';

const skillSuggestions = <String, List<String>>{
  'Destacadas': [
    'Excel',
    'Trabajo en equipo',
    'Comunicación',
    'Resolución de problemas',
    'Inglés',
    'Gestión de proyectos',
  ],
  'Tecnología': [
    'Flutter',
    'Dart',
    'React',
    'Node.js',
    'Python',
    'Java',
    'SQL',
    'Git',
    'APIs REST',
    'Soporte técnico',
    'QA',
    'Power BI',
  ],
  'Negocios': [
    'Ventas',
    'Atención al cliente',
    'Marketing',
    'Contabilidad',
    'Finanzas',
    'Negociación',
    'Logística',
    'Investigación de mercados',
  ],
  'Diseño': [
    'Figma',
    'Diseño gráfico',
    'Diseño UX/UI',
    'Illustrator',
    'Photoshop',
    'Redacción',
    'Presentaciones',
  ],
  'Personales': [
    'Liderazgo',
    'Proactividad',
    'Organización',
    'Pensamiento crítico',
    'Adaptabilidad',
    'Gestión del tiempo',
  ],
};

class SkillSelector extends StatefulWidget {
  const SkillSelector({
    super.key,
    required this.skills,
    required this.onChanged,
    this.enabled = true,
  });
  final List<String> skills;
  final ValueChanged<List<String>> onChanged;
  final bool enabled;
  @override
  State<SkillSelector> createState() => _SkillSelectorState();
}

class _SkillSelectorState extends State<SkillSelector> {
  final _search = TextEditingController();
  String _group = 'Destacadas';
  String? _error;
  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  bool _contains(String value) =>
      widget.skills.any((s) => s.toLowerCase() == value.toLowerCase());
  void _add(String value) {
    final cleaned = value.trim().replaceAll(RegExp(r'\s+'), ' ');
    if (cleaned.isEmpty) return;
    if (cleaned.contains(RegExp(r'[,;\n]'))) {
      setState(() => _error = 'Agrega una habilidad a la vez.');
      return;
    }
    if (_contains(cleaned)) {
      setState(() => _error = 'Esa habilidad ya está en tu perfil.');
      return;
    }
    if (widget.skills.length >= 30) {
      setState(
        () => _error = 'Conserva hasta 30 habilidades que te representen.',
      );
      return;
    }
    widget.onChanged([...widget.skills, cleaned]);
    setState(() {
      _search.clear();
      _error = null;
    });
  }

  @override
  Widget build(BuildContext context) {
    final query = _search.text.trim();
    final suggestions =
        (query.isEmpty
                ? skillSuggestions[_group]!
                : skillSuggestions.values.expand((v) => v).toSet())
            .where(
              (s) =>
                  !_contains(s) &&
                  s.toLowerCase().contains(query.toLowerCase()),
            )
            .take(12)
            .toList();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text('Lo que sabes hacer', style: AppTextStyles.title),
        const SizedBox(height: 6),
        const Text(
          'Elige sugerencias o busca una habilidad. Puedes quitarla tocando la ×.',
        ),
        const SizedBox(height: 14),
        if (widget.skills.isNotEmpty)
          Wrap(
            spacing: 7,
            runSpacing: 7,
            children: [
              for (final skill in widget.skills)
                InputChip(
                  label: Text(skill),
                  backgroundColor: AppColors.primarySurface,
                  onDeleted: widget.enabled
                      ? () => widget.onChanged(
                          widget.skills.where((s) => s != skill).toList(),
                        )
                      : null,
                  deleteButtonTooltipMessage: 'Quitar $skill',
                  labelStyle: AppTextStyles.body.copyWith(
                    color: AppColors.primaryDark,
                  ),
                ),
            ],
          ),
        const SizedBox(height: 14),
        TextField(
          controller: _search,
          enabled: widget.enabled,
          maxLength: 60,
          onChanged: (_) => setState(() => _error = null),
          onSubmitted: widget.enabled ? _add : null,
          textInputAction: TextInputAction.done,
          decoration: InputDecoration(
            labelText: 'Buscar habilidad',
            hintText: 'Ej. Power BI',
            counterText: '',
            errorText: _error,
            prefixIcon: const Icon(Icons.search_rounded),
            suffixIcon: query.isEmpty
                ? null
                : IconButton(
                    tooltip: 'Limpiar búsqueda de habilidades',
                    onPressed: () => setState(_search.clear),
                    icon: const Icon(Icons.close_rounded),
                  ),
          ),
        ),
        const SizedBox(height: 12),
        if (query.isEmpty)
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: [
                for (final group in skillSuggestions.keys)
                  Padding(
                    padding: const EdgeInsets.only(right: 7),
                    child: ChoiceChip(
                      label: Text(group),
                      selected: _group == group,
                      onSelected: widget.enabled
                          ? (_) => setState(() => _group = group)
                          : null,
                    ),
                  ),
              ],
            ),
          ),
        const SizedBox(height: 12),
        Wrap(
          spacing: 7,
          runSpacing: 7,
          children: [
            for (final skill in suggestions)
              ActionChip(
                avatar: const Icon(
                  Icons.add_rounded,
                  size: 17,
                  color: AppColors.primary,
                ),
                label: Text(skill),
                onPressed: widget.enabled ? () => _add(skill) : null,
              ),
          ],
        ),
        if (query.isNotEmpty &&
            !_contains(query) &&
            !suggestions.any((s) => s.toLowerCase() == query.toLowerCase()))
          Padding(
            padding: const EdgeInsets.only(top: 10),
            child: OutlinedButton.icon(
              onPressed: widget.enabled ? () => _add(query) : null,
              icon: const Icon(Icons.add),
              label: Text('Agregar «$query»'),
            ),
          ),
      ],
    );
  }
}
