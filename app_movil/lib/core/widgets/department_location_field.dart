import 'package:flutter/material.dart';

const nicaraguaDepartments = <String>[
  'Boaco',
  'Carazo',
  'Chinandega',
  'Chontales',
  'Estelí',
  'Granada',
  'Jinotega',
  'León',
  'Madriz',
  'Managua',
  'Masaya',
  'Matagalpa',
  'Nueva Segovia',
  'Río San Juan',
  'Rivas',
  'Región Autónoma de la Costa Caribe Norte',
  'Región Autónoma de la Costa Caribe Sur',
];
String _normalize(String value) {
  var result = value.toLowerCase().trim();
  const accents = {'á': 'a', 'é': 'e', 'í': 'i', 'ó': 'o', 'ú': 'u', 'ü': 'u'};
  accents.forEach((key, value) {
    result = result.replaceAll(key, value);
  });
  return result;
}

/// Selección local: conserva la apariencia del formulario sin consultar servicios.
class DepartmentLocationField extends StatefulWidget {
  const DepartmentLocationField({
    super.key,
    required this.controller,
    required this.builder,
    required this.itemBuilder,
    required this.onSelected,
    this.hideOnEmpty = false,
    this.singleFocusSemantics = false,
  });
  final TextEditingController controller;
  final Widget Function(BuildContext, TextEditingController, FocusNode) builder;
  final Widget Function(BuildContext, String) itemBuilder;
  final ValueChanged<String> onSelected;
  final bool hideOnEmpty;
  final bool singleFocusSemantics;

  static Future<String?> pick(BuildContext context) =>
      showModalBottomSheet<String>(
        context: context,
        isScrollControlled: true,
        useSafeArea: true,
        builder: (_) => const _DepartmentPicker(),
      );
  @override
  State<DepartmentLocationField> createState() =>
      _DepartmentLocationFieldState();
}

class _DepartmentLocationFieldState extends State<DepartmentLocationField> {
  final focus = FocusNode(canRequestFocus: false);
  final _triggerFocus = FocusNode();
  bool opening = false;
  @override
  void dispose() {
    focus.dispose();
    _triggerFocus.dispose();
    super.dispose();
  }

  Future<void> _open() async {
    if (opening) return;
    opening = true;
    FocusScope.of(context).unfocus();
    try {
      final result = await DepartmentLocationField.pick(context);
      if (mounted && result != null) {
        setState(() => widget.controller.text = result);
        widget.onSelected(result);
      }
    } finally {
      opening = false;
      if (mounted && widget.singleFocusSemantics) _triggerFocus.requestFocus();
    }
  }

  @override
  Widget build(BuildContext context) {
    final trigger = InkWell(
      focusNode: widget.singleFocusSemantics ? _triggerFocus : null,
      excludeFromSemantics: widget.singleFocusSemantics,
      onTap: _open,
      child: ExcludeSemantics(
        child: AbsorbPointer(
          child: widget.builder(context, widget.controller, focus),
        ),
      ),
    );
    if (widget.singleFocusSemantics) {
      return ListenableBuilder(
        listenable: _triggerFocus,
        builder: (context, child) => Semantics(
          container: true,
          button: true,
          focusable: true,
          focused: _triggerFocus.hasPrimaryFocus,
          label: 'Seleccionar departamento',
          value: widget.controller.text,
          onFocus: _triggerFocus.requestFocus,
          onTap: _open,
          child: child,
        ),
        child: ExcludeSemantics(child: trigger),
      );
    }
    return Semantics(
      button: true,
      label: 'Seleccionar departamento',
      value: widget.controller.text,
      onTap: _open,
      child: trigger,
    );
  }
}

class _DepartmentPicker extends StatefulWidget {
  const _DepartmentPicker();
  @override
  State<_DepartmentPicker> createState() => _DepartmentPickerState();
}

class _DepartmentPickerState extends State<_DepartmentPicker> {
  String query = '';
  @override
  Widget build(BuildContext context) {
    final matches = nicaraguaDepartments
        .where((name) => _normalize(name).contains(_normalize(query)))
        .toList();
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: SizedBox(
        height:
            (MediaQuery.sizeOf(context).height -
                MediaQuery.viewInsetsOf(context).bottom) *
            .85,
        child: Padding(
          padding: EdgeInsets.fromLTRB(16, 12, 16, 12),
          child: ListView(
            children: [
              Row(
                children: [
                  const Expanded(
                    child: Text(
                      'Departamento o región',
                      style: TextStyle(
                        fontWeight: FontWeight.w600,
                        fontSize: 18,
                      ),
                    ),
                  ),
                  IconButton(
                    tooltip: 'Cerrar',
                    onPressed: () => Navigator.pop(context),
                    icon: const Icon(Icons.close),
                  ),
                ],
              ),
              TextField(
                key: const Key('department-search'),
                decoration: const InputDecoration(
                  labelText: 'Buscar departamento',
                  prefixIcon: Icon(Icons.search),
                ),
                onChanged: (value) => setState(() => query = value),
              ),
              const SizedBox(height: 8),
              if (matches.isEmpty)
                const Padding(
                  padding: EdgeInsets.all(16),
                  child: Text('No se encontraron departamentos.'),
                )
              else
                for (final department in matches)
                  ListTile(
                    title: Text(department),
                    onTap: () => Navigator.pop(context, department),
                  ),
            ],
          ),
        ),
      ),
    );
  }
}
