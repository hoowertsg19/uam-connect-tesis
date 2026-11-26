import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

const recruiterAcademicLevels = <String, String>{
  'SECONDARY': 'Secundaria',
  'HIGHER_TECHNICAL': 'Técnico superior',
  'UNIVERSITY_IN_PROGRESS': 'Universitario en curso',
  'BACHELOR_ENGINEERING': 'Licenciatura / Ingeniería',
  'SPECIALIZATION': 'Especialización',
  'MASTERS': 'Maestría',
  'DOCTORATE': 'Doctorado',
  'OTHER': 'Otro',
};

bool isCompanyContactPhone(String value) {
  final phone = value.trim();
  return RegExp(r'^\+?[0-9 ().-]+$').hasMatch(phone) &&
      phone.length <= 20 &&
      RegExp(
        r'^[0-9]{7,15}$',
      ).hasMatch(phone.replaceAll(RegExp(r'[^0-9]'), ''));
}

bool isCompanyPhoneExtension(String value) =>
    RegExp(r'^(?:[0-9]{1,10})?$').hasMatch(value.trim());

String normalizeRecruiterJobTitle(String value) =>
    value.trim().replaceAll(RegExp(r'\s+', unicode: true), ' ');

bool isRecruiterJobTitle(String value) {
  final length = normalizeRecruiterJobTitle(value).length;
  return length >= 2 &&
      length <= 100 &&
      !RegExp(r'[\p{Cc}\p{Cf}]', unicode: true).hasMatch(value);
}

class RecruiterJobTitleField extends StatelessWidget {
  const RecruiterJobTitleField({
    super.key,
    required this.controller,
    this.readOnly = false,
    this.requiredForRegistration = false,
  });

  final TextEditingController controller;
  final bool readOnly;
  final bool requiredForRegistration;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      identifier: 'company-recruiter-title',
      label: 'Cargo del reclutador',
      child: TextFormField(
        controller: controller,
        readOnly: readOnly,
        textCapitalization: TextCapitalization.sentences,
        inputFormatters: [LengthLimitingTextInputFormatter(100)],
        decoration: const InputDecoration(
          labelText: 'Cargo del reclutador',
          border: OutlineInputBorder(),
        ),
        validator: (value) =>
            requiredForRegistration && !isRecruiterJobTitle(value ?? '')
            ? 'Ingresa un cargo de 2 a 100 caracteres.'
            : null,
      ),
    );
  }
}

class RecruiterAcademicLevelField extends StatelessWidget {
  const RecruiterAcademicLevelField({
    super.key,
    required this.value,
    required this.onChanged,
    this.requiredForRegistration = false,
  });

  final String value;
  final ValueChanged<String?>? onChanged;
  final bool requiredForRegistration;

  @override
  Widget build(BuildContext context) {
    return DropdownButtonFormField<String>(
      initialValue: recruiterAcademicLevels.containsKey(value) ? value : null,
      isExpanded: true,
      decoration: const InputDecoration(
        labelText: 'Nivel académico',
        border: OutlineInputBorder(),
      ),
      items: recruiterAcademicLevels.entries
          .map(
            (option) => DropdownMenuItem(
              value: option.key,
              child: Text(option.value, overflow: TextOverflow.ellipsis),
            ),
          )
          .toList(growable: false),
      onChanged: onChanged,
      validator: (level) => requiredForRegistration && level == null
          ? 'Selecciona un nivel académico.'
          : null,
    );
  }
}

class CompanyCorporatePhoneFields extends StatelessWidget {
  const CompanyCorporatePhoneFields({
    super.key,
    required this.phone,
    required this.extension,
    this.readOnly = false,
    this.requiredForRegistration = false,
  });

  final TextEditingController phone;
  final TextEditingController extension;
  final bool readOnly;
  final bool requiredForRegistration;

  @override
  Widget build(BuildContext context) {
    final phoneField = Semantics(
      identifier: 'company-corporate-phone',
      label: 'Teléfono corporativo',
      child: TextFormField(
        controller: phone,
        readOnly: readOnly,
        keyboardType: TextInputType.phone,
        inputFormatters: [LengthLimitingTextInputFormatter(20)],
        decoration: const InputDecoration(
          hintText: '+505 22550000',
          border: OutlineInputBorder(),
        ),
        validator: (value) =>
            requiredForRegistration && !isCompanyContactPhone(value ?? '')
            ? 'Ingresa un teléfono corporativo válido.'
            : null,
      ),
    );
    final extensionField = Semantics(
      identifier: 'company-phone-extension',
      label: 'Extensión telefónica opcional',
      child: TextFormField(
        controller: extension,
        readOnly: readOnly,
        keyboardType: TextInputType.number,
        inputFormatters: [LengthLimitingTextInputFormatter(10)],
        decoration: const InputDecoration(
          hintText: '0042',
          border: OutlineInputBorder(),
        ),
        validator: (value) => isCompanyPhoneExtension(value ?? '')
            ? null
            : 'Usa de 1 a 10 dígitos.',
      ),
    );
    Widget labeled(String label, Widget input) => Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(label, style: Theme.of(context).textTheme.bodyMedium),
        const SizedBox(height: 6),
        input,
      ],
    );
    final labeledPhone = labeled('Teléfono corporativo', phoneField);
    final labeledExtension = labeled('Extensión', extensionField);
    return LayoutBuilder(
      builder: (context, constraints) {
        if (constraints.maxWidth < 250 ||
            MediaQuery.textScalerOf(context).scale(14) > 21) {
          return Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              labeledPhone,
              const SizedBox(height: 12),
              labeledExtension,
            ],
          );
        }
        return Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(child: labeledPhone),
            const SizedBox(width: 10),
            SizedBox(width: 102, child: labeledExtension),
          ],
        );
      },
    );
  }
}
