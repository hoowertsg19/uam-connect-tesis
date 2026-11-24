import 'package:flutter/material.dart';

import '../../data/personal_profile.dart';

class PersonalDisclosureInput extends StatelessWidget {
  const PersonalDisclosureInput({
    super.key,
    required this.field,
    required this.value,
    required this.purpose,
    required this.onChanged,
    this.enabled = true,
  });

  final String field;
  final Map? value;
  final String? purpose;
  final bool enabled;
  final ValueChanged<Map<String, String>?> onChanged;

  @override
  Widget build(BuildContext context) {
    final state = value?['state'] as String? ?? '';
    final label = personalFieldLabels[field]!;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        DropdownButtonFormField<String>(
          key: ValueKey(field),
          initialValue: state,
          isExpanded: true,
          decoration: InputDecoration(labelText: label),
          items: [
            const DropdownMenuItem(value: '', child: Text('Sin responder')),
            const DropdownMenuItem(
              value: 'DECLINED',
              child: Text('Prefiero no declarar'),
            ),
            if (purpose != null || state == 'DECLARED')
              DropdownMenuItem(
                value: 'DECLARED',
                enabled: purpose != null,
                child: const Text('Deseo declarar'),
              ),
          ],
          onChanged: !enabled
              ? null
              : (next) => onChanged(switch (next) {
                  'DECLINED' => {'state': 'DECLINED'},
                  'DECLARED' => {'state': 'DECLARED', 'value': ''},
                  _ => null,
                }),
        ),
        Text(
          'Opcional. ${purpose ?? 'La declaración se habilitará con una finalidad institucional aprobada.'}',
        ),
        if (state == 'DECLARED')
          TextFormField(
            initialValue: value?['value'] as String?,
            decoration: InputDecoration(labelText: '$label declarada'),
            maxLength: 120,
            enabled: enabled && purpose != null,
            autocorrect: false,
            enableSuggestions: false,
            onChanged: (text) =>
                onChanged({'state': 'DECLARED', 'value': text.trim()}),
            validator: (text) => text?.trim().isNotEmpty == true
                ? null
                : 'Completa el dato o elige no declararlo.',
          ),
      ],
    );
  }
}
