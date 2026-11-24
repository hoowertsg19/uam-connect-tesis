import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/providers/session_provider.dart';
import '../../../../core/services/auth_error_handler.dart';
import '../../data/personal_profile.dart';
import '../../providers/student_profile_provider.dart';
import 'personal_disclosure_input.dart';

class PersonalInformationEditor extends ConsumerStatefulWidget {
  const PersonalInformationEditor({super.key});

  @override
  ConsumerState<PersonalInformationEditor> createState() =>
      _PersonalInformationEditorState();
}

class _PersonalInformationEditorState
    extends ConsumerState<PersonalInformationEditor> {
  PersonalProfile? _profile;
  CancelToken? _operation;
  String? _loadedSession;
  String? _error;
  bool _disabled = false;
  bool _loading = false;

  bool _current(CancelToken operation, String session) =>
      mounted &&
      identical(_operation, operation) &&
      ref.read(sessionProvider).asData?.value == session;

  Future<void> _load() async {
    final session = ref.read(sessionProvider).asData?.value;
    if (session == null || session.isEmpty) return;
    _operation?.cancel();
    final operation = _operation = CancelToken();
    setState(() {
      _loading = true;
      _profile = null;
      _error = null;
    });
    try {
      final result = await PersonalProfileApi(
        ref.read(studentProfileDioProvider),
      ).load(session, operation);
      if (!_current(operation, session)) return;
      setState(() {
        _loadedSession = session;
        _profile = result;
        _disabled = result == null;
        _loading = false;
      });
    } catch (error) {
      if (!_current(operation, session)) return;
      if (isUnauthorizedError(error)) {
        await ref.read(sessionProvider.notifier).logoutIfToken(session);
      }
      if (_current(operation, session)) {
        setState(() {
          _error = 'No se pudo cargar tu información personal.';
          _loading = false;
        });
      }
    }
  }

  Future<PersonalRecord?> _save(
    int revision,
    Map<String, Object?> changes,
  ) async {
    final session = _loadedSession;
    if (session == null || ref.read(sessionProvider).asData?.value != session) {
      return null;
    }
    _operation?.cancel();
    final operation = _operation = CancelToken();
    try {
      final result = await PersonalProfileApi(
        ref.read(studentProfileDioProvider),
      ).save(session, operation, revision, changes);
      return _current(operation, session) ? result : null;
    } catch (error) {
      if (!_current(operation, session)) return null;
      if (isUnauthorizedError(error)) {
        await ref.read(sessionProvider.notifier).logoutIfToken(session);
      }
      if (!_current(operation, session)) return null;
      rethrow;
    }
  }

  @override
  void dispose() {
    _operation?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    ref.listen(sessionProvider, (previous, next) {
      if (previous?.asData?.value == next.asData?.value) return;
      _operation?.cancel();
      setState(() {
        _loadedSession = null;
        _profile = null;
        _disabled = false;
        _error = null;
        _loading = false;
      });
    });
    return ExpansionTile(
      title: const Text('Consultar y editar información personal'),
      tilePadding: EdgeInsets.zero,
      maintainState: true,
      onExpansionChanged: (expanded) {
        if (expanded && _profile == null && !_loading && !_disabled) _load();
      },
      children: [
        if (_loading)
          Semantics(
            liveRegion: true,
            child: const Text('Cargando información personal…'),
          ),
        if (_error != null) Semantics(liveRegion: true, child: Text(_error!)),
        if (_disabled)
          const Text('La información personal privada está desactivada.'),
        if (!_loading && !_disabled && _profile == null)
          TextButton(
            onPressed: _load,
            child: Text(
              _error == null ? 'Cargar información personal' : 'Reintentar',
            ),
          ),
        if (_profile case final profile?)
          _PersonalForm(profile: profile, onSave: _save, onReload: _load),
      ],
    );
  }
}

class _PersonalForm extends StatefulWidget {
  const _PersonalForm({
    required this.profile,
    required this.onSave,
    required this.onReload,
  });
  final PersonalProfile profile;
  final Future<PersonalRecord?> Function(int, Map<String, Object?>) onSave;
  final VoidCallback onReload;

  @override
  State<_PersonalForm> createState() => _PersonalFormState();
}

class _PersonalFormState extends State<_PersonalForm> {
  late PersonalRecord _record = widget.profile.record;
  late final _values = Map<String, Object?>.from(_record.values);
  final _key = GlobalKey<FormState>();
  bool _showDocuments = false;
  bool _busy = false;
  bool _conflict = false;
  bool _saved = false;
  String? _error;

  String? _value(String field) => _values[field] as String?;
  bool get _foreign => isForeignNationality(_value('nationality'));

  bool _differs(Object? a, Object? b) => a is Map && b is Map
      ? a['state'] != b['state'] || a['value'] != b['value']
      : a != b;

  Map<String, Object?> get _changes => {
    for (final field in personalFieldLabels.keys)
      if (_differs(_values[field], _record.values[field]))
        field: _values[field],
  };

  void _update(String key, Object? value) => setState(() {
    _values[key] = value;
    _saved = false;
  });

  Future<void> _submit() async {
    if (_busy || _conflict || !_key.currentState!.validate()) return;
    final changes = _changes;
    if (changes.isEmpty) return;
    final replaced = changes.keys
        .where((field) => _record.values[field] != null)
        .map((field) => personalFieldLabels[field]!.toLowerCase())
        .toList();
    setState(() {
      _busy = true;
      _error = null;
      _saved = false;
    });
    try {
      if (replaced.isNotEmpty) {
        final confirmed = await showDialog<bool>(
          context: context,
          builder: (dialog) => AlertDialog(
            title: const Text('Revisar cambios'),
            content: Text(
              'Vas a retirar o sustituir datos guardados en ${replaced.join(', ')}.',
            ),
            actions: [
              TextButton(
                onPressed: () => Navigator.pop(dialog, false),
                child: const Text('Volver'),
              ),
              FilledButton(
                onPressed: () => Navigator.pop(dialog, true),
                child: const Text('Confirmar cambios'),
              ),
            ],
          ),
        );
        if (!mounted || confirmed != true) return;
      }
      final next = await widget.onSave(_record.revision, changes);
      if (!mounted || next == null) return;
      setState(() {
        _record = next;
        _values.addAll(next.values);
        _saved = true;
        _showDocuments = false;
      });
    } catch (error) {
      if (!mounted) return;
      final body = error is DioException ? error.response?.data : null;
      final code = body is Map ? body['code'] : null;
      final message = body is Map ? body['message'] : null;
      setState(() {
        _conflict = code == 'PERSONAL_PROFILE_CONFLICT';
        _error =
            code is String &&
                code.startsWith('PERSONAL_PROFILE_') &&
                message is String
            ? message
            : 'No se pudo guardar tu información personal.';
      });
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Widget _select(
    String field,
    List<PersonalOption> options, {
    String? note,
    String? Function(String?)? validator,
  }) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        DropdownButtonFormField<String>(
          key: ValueKey(field),
          initialValue: _value(field) ?? '',
          isExpanded: true,
          items: [
            const DropdownMenuItem(value: '', child: Text('Sin indicar')),
            for (final option in options)
              DropdownMenuItem(
                value: option.code,
                child: Text(option.name, overflow: TextOverflow.ellipsis),
              ),
          ],
          decoration: InputDecoration(labelText: personalFieldLabels[field]),
          onChanged: _busy
              ? null
              : (value) =>
                    _update(field, value?.isEmpty == false ? value : null),
          validator: validator,
        ),
        if (note != null)
          Padding(padding: const EdgeInsets.only(top: 4), child: Text(note)),
      ],
    );
  }

  Widget _document(String field, {String? note}) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        TextFormField(
          key: ValueKey(field),
          initialValue: _value(field),
          decoration: InputDecoration(labelText: personalFieldLabels[field]),
          obscureText: !_showDocuments,
          enableSuggestions: false,
          autocorrect: false,
          enabled: !_busy,
          maxLength: 40,
          onChanged: (value) =>
              _update(field, value.trim().isEmpty ? null : value.trim()),
          validator: (_) {
            final value = _value(field);
            if (field == 'passportNumber') {
              if (_foreign && value == null) {
                return 'Indica tu pasaporte para la nacionalidad declarada.';
              }
              if (!_foreign && value != null) {
                return 'Retira el pasaporte o indica una nacionalidad extranjera.';
              }
            }
            return value == null ||
                    RegExp(
                      r'^[A-Za-z0-9][A-Za-z0-9. /-]{2,39}$',
                    ).hasMatch(value)
                ? null
                : 'Usa entre 3 y 40 letras, números y separadores válidos.';
          },
        ),
        if (note != null) Text(note),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    final profile = widget.profile;
    final department = _value('departmentCode');
    final municipality = _value('municipalityCode');
    final nicaragua = _value('originCountry') == 'NI';
    final municipalities = profile.municipalities[department] ?? const [];
    final old = profile.municipalities.values
        .expand((items) => items)
        .where((option) => option.code == municipality)
        .firstOrNull;
    return Form(
      key: _key,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children:
            [
                  const Text(
                    'Tus datos privados se gestionan por separado del perfil profesional.',
                  ),
                  _select('originCountry', profile.countries),
                  if (nicaragua || department != null || municipality != null)
                    _select(
                      'departmentCode',
                      nicaragua
                          ? profile.departments
                          : profile.departments
                                .where((option) => option.code == department)
                                .toList(),
                      note: nicaragua
                          ? null
                          : 'Retira los datos de procedencia de Nicaragua para confirmar el nuevo país.',
                      validator: (_) => !nicaragua && department != null
                          ? 'Retira el departamento anterior.'
                          : null,
                    ),
                  if (department != null || municipality != null)
                    _select(
                      'municipalityCode',
                      [
                        ...municipalities,
                        if (old != null &&
                            !municipalities.any(
                              (item) => item.code == old.code,
                            ))
                          PersonalOption(
                            old.code,
                            '${old.name} (selección anterior)',
                          ),
                      ],
                      validator: (_) =>
                          municipality != null &&
                              !municipalities.any(
                                (item) => item.code == municipality,
                              )
                          ? 'Selecciona un municipio compatible o retira el anterior.'
                          : null,
                    ),
                  _select(
                    'nationality',
                    profile.countries,
                    note:
                        'Declara tu nacionalidad independientemente del país de procedencia.',
                  ),
                  _select('maritalStatus', profile.maritalStatuses),
                  _document(
                    'identityNumber',
                    note:
                        'Opcional. Conserva los ceros iniciales de tu documento.',
                  ),
                  if (_foreign || _value('passportNumber') != null)
                    _document(
                      'passportNumber',
                      note: _foreign
                          ? 'Requerido para la nacionalidad extranjera declarada.'
                          : 'Retira el pasaporte para confirmar el cambio.',
                    ),
                  OutlinedButton(
                    onPressed: _busy
                        ? null
                        : () =>
                              setState(() => _showDocuments = !_showDocuments),
                    child: Text(
                      _showDocuments
                          ? 'Ocultar documentos'
                          : 'Mostrar documentos',
                    ),
                  ),
                  for (final field in personalDisclosureFields)
                    PersonalDisclosureInput(
                      field: field,
                      value: _values[field] as Map?,
                      purpose: profile.purposes[field],
                      enabled: !_busy,
                      onChanged: (value) => _update(field, value),
                    ),
                  if (_error != null)
                    Semantics(
                      liveRegion: true,
                      child: Text(
                        _error!,
                        style: TextStyle(
                          color: Theme.of(context).colorScheme.error,
                        ),
                      ),
                    ),
                  if (_saved)
                    Semantics(
                      liveRegion: true,
                      child: const Text('Información personal guardada.'),
                    ),
                  FilledButton(
                    onPressed: _busy || _conflict || _changes.isEmpty
                        ? null
                        : _submit,
                    child: Text(_busy ? 'Guardando…' : 'Guardar información'),
                  ),
                  if (_conflict)
                    OutlinedButton(
                      onPressed: widget.onReload,
                      child: const Text(
                        'Descartar borrador y cargar la versión vigente',
                      ),
                    ),
                ]
                .map(
                  (child) => Padding(
                    padding: const EdgeInsets.only(bottom: 12),
                    child: child,
                  ),
                )
                .toList(),
      ),
    );
  }
}
