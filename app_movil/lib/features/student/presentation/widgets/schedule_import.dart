import 'package:dio/dio.dart';
import 'package:flutter/material.dart';

import '../../../../core/services/auth_error_handler.dart';
import '../../../../core/services/cv_selection.dart';

const _endpoint = 'profile/student/schedule/import';
const _days = [
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
  'Domingo',
];
final _clock = RegExp(r'^(?:[01]\d|2[0-3]):[0-5]\d$');
const _fields = ['day', 'start', 'end', 'title', 'enrollmentId', 'period'];
List<Map> _records(Object? value) =>
    (value as List? ?? []).whereType<Map>().toList();

class ScheduleImport extends StatefulWidget {
  const ScheduleImport({
    super.key,
    required this.token,
    required this.view,
    required this.dio,
    required this.isCurrent,
    required this.onSnapshot,
    required this.onUnauthorized,
    this.selectFile,
  });
  final String token;
  final Map view;
  final Dio dio;
  final bool Function() isCurrent;
  final void Function(Map) onSnapshot;
  final Future<bool> Function() onUnauthorized;
  final Future<SelectedCv?> Function()? selectFile;

  @override
  State<ScheduleImport> createState() => _ScheduleImportState();
}

class _ScheduleImportState extends State<ScheduleImport> {
  final _cancel = CancelToken();
  Map? _config;
  SelectedCv? _file;
  bool _busy = false;
  bool _consent = false;
  bool _tableOnly = false;
  bool _stale = false;
  int? _revision;
  String? _ticket;
  String? _error;
  String? _notice;
  final _blocks = <Map<String, Object?>>[];
  int _newBlock = 0;

  bool get _current => mounted && widget.isCurrent();
  bool get _requiresReview =>
      _ticket != null && (_stale || _revision != widget.view['revision']);

  @override
  void dispose() {
    _cancel.cancel();
    super.dispose();
  }

  Future<Map?> _request(String action, {Object? data, bool get = false}) async {
    if (!_current || _busy) return null;
    setState(() {
      _busy = true;
      _error = null;
      _notice = null;
    });
    try {
      final result = await widget.dio.request(
        '$_endpoint$action',
        data: data,
        cancelToken: _cancel,
        options: Options(
          method: get ? 'GET' : 'POST',
          receiveTimeout: const Duration(seconds: 60),
          headers: {'Authorization': 'Bearer ${widget.token}'},
        ),
      );
      return _current ? (result.data as Map)['data'] as Map : null;
    } catch (error) {
      if (!_current) return null;
      if (isUnauthorizedError(error)) await widget.onUnauthorized();
      if (_current) {
        final payload = error is DioException ? error.response?.data : null;
        setState(() {
          _stale =
              _stale ||
              (payload is Map &&
                  payload['code'] == 'SCHEDULE_REVISION_CONFLICT');
          _error = payload is Map && payload['message'] is String
              ? payload['message'] as String
              : 'No se pudo completar la operación. Comprueba tu conexión y vuelve a intentarlo.';
        });
      }
      return null;
    } finally {
      if (_current) setState(() => _busy = false);
    }
  }

  Future<void> _load() async {
    final value = await _request('', get: true);
    if (_current && value != null) setState(() => _config = value);
  }

  Future<void> _pick() async {
    try {
      final picker = widget.selectFile;
      final file = picker == null
          ? await pickCv(allowedExtensions: const ['pdf', 'jpg', 'jpeg', 'png'])
          : await picker();
      if (!_current || file == null) return;
      setState(() {
        _file = file;
        _consent = false;
        _tableOnly = false;
        _error = null;
      });
    } catch (error) {
      if (_current) {
        setState(
          () => _error = error is FormatException
              ? error.message
              : 'No se pudo seleccionar el archivo.',
        );
      }
    }
  }

  Future<void> _analyze() async {
    final file = _file;
    if (file == null || !_tableOnly || !_consent) return;
    final result = await _request(
      '/analyze',
      data: FormData.fromMap({
        'file': MultipartFile.fromBytes(file.bytes, filename: file.name),
        'consentVersion': _config!['consentVersion'],
        'consent': 'true',
        'scheduleOnly': 'true',
      }),
    );
    if (!_current || result == null) return;
    setState(() {
      _file = null;
      _ticket = result['ticket'] as String;
      _revision = result['revision'] as int;
      _blocks
        ..clear()
        ..addAll(
          _records(
            result['blocks'],
          ).map((row) => Map<String, Object?>.from(row)),
        );
    });
  }

  Future<void> _review() async {
    final result = await _request('/review', data: {'ticket': _ticket});
    if (!_current || result == null) return;
    final view = result['view'] as Map;
    widget.onSnapshot(view);
    setState(() {
      _stale = false;
      _ticket = result['ticket'] as String;
      _revision = view['revision'] as int;
      _notice =
          'Horario actualizado. Revisa los conflictos y confirma la propuesta.';
    });
  }

  Future<void> _confirm() async {
    if (_requiresReview) return;
    final result = await _request(
      '/confirm',
      data: {
        'ticket': _ticket,
        'blocks': _blocks
            .map((row) => {for (final field in _fields) field: row[field]})
            .toList(),
      },
    );
    if (!_current || result == null) return;
    widget.onSnapshot(result);
    _clear('Bloques guardados en tu horario.');
  }

  void _clear(String message) => setState(() {
    _ticket = null;
    _revision = null;
    _blocks.clear();
    _file = null;
    _consent = false;
    _tableOnly = false;
    _stale = false;
    _error = null;
    _notice = message;
  });

  List<String> _conflicts(Map row, List<Map> enrollments) {
    final result = <String>{};
    final start = row['start'] as String? ?? '';
    final end = row['end'] as String? ?? '';
    if (row['day'] == null ||
        !_clock.hasMatch(start) ||
        !_clock.hasMatch(end) ||
        start.compareTo(end) >= 0) {
      result.add(
        'Completa el día y las horas. El fin debe ser posterior al inicio.',
      );
    }
    if ((enrollments.isNotEmpty || row['enrollmentId'] != null) &&
        !enrollments.any((item) => item['id'] == row['enrollmentId'])) {
      result.add(
        'Selecciona una matrícula vigente o corrige la matrícula anterior.',
      );
    }
    if (result.isNotEmpty) return result.toList();
    final work = _records((widget.view['availability'] as Map)['intervals']);
    final classes = _records(
      widget.view['classes'],
    ).where((item) => item['inEffect'] == true);
    for (final other in [
      ...classes,
      ...work,
      ..._blocks.where((item) => item != row),
    ]) {
      final from = other['start'] as String? ?? '';
      final to = other['end'] as String? ?? '';
      if (other['day'] == row['day'] &&
          _clock.hasMatch(from) &&
          _clock.hasMatch(to) &&
          start.compareTo(to) < 0 &&
          from.compareTo(end) < 0) {
        result.add(
          'Coincide con ${other['kind'] == 'WORK' ? 'disponibilidad laboral' : 'otra clase'} de $from a $to.',
        );
      }
    }
    return result.toList();
  }

  void _change(Map row, String field, Object? value) => setState(() {
    row[field] = value;
    row['edited'] = true;
    if (field == 'enrollmentId') row['period'] = null;
  });

  @override
  Widget build(BuildContext context) => ExpansionTile(
    title: const Text('Importar horario con IA'),
    onExpansionChanged: (expanded) {
      if (expanded && _config == null) _load();
    },
    expandedCrossAxisAlignment: CrossAxisAlignment.stretch,
    childrenPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
    children: [
      if (_busy) const LinearProgressIndicator(),
      if (_error case final error?)
        Semantics(
          liveRegion: true,
          child: Text(
            error,
            style: TextStyle(color: Theme.of(context).colorScheme.error),
          ),
        ),
      if (_notice case final notice?)
        Semantics(liveRegion: true, child: Text(notice)),
      if (_config == null && !_busy)
        TextButton(
          onPressed: _load,
          child: const Text('Consultar disponibilidad del análisis'),
        ),
      if (_config?['enabled'] == false)
        const Text(
          'El análisis con IA está desactivado o el proveedor aún no está disponible. Puedes seguir editando tu horario manualmente.',
        ),
      if (_config?['enabled'] == true && _ticket == null) ..._fileForm(),
      if (_ticket != null) ..._proposal(context),
    ],
  );

  List<Widget> _fileForm() {
    final file = _file;
    return [
      OutlinedButton(
        onPressed: _busy ? null : _pick,
        child: const Text('Seleccionar foto o PDF'),
      ),
      if (file != null)
        Text(
          '${file.name} · ${file.name.split('.').last.toUpperCase()} · ${(file.bytes.length / 1024).ceil()} KiB',
        ),
      Text(
        'Hasta ${_config!['maxPages']} páginas y 5 MiB. El análisis busca días, horas, asignaturas, carrera y período. Puede contener errores y debes revisar los bloques antes de guardarlos.',
      ),
      CheckboxListTile(
        contentPadding: EdgeInsets.zero,
        title: const Text(
          'Confirmo que el archivo muestra solo la tabla del horario. Preparé una copia sin nombres personales, CIF ni otros identificadores.',
        ),
        value: _tableOnly,
        onChanged: _busy || file == null
            ? null
            : (value) => setState(() => _tableOnly = value == true),
      ),
      CheckboxListTile(
        contentPadding: EdgeInsets.zero,
        title: Text(
          'Autorizo el envío de la imagen o de las páginas convertidas en imágenes a ${_config!['provider']} para este análisis.',
        ),
        value: _consent,
        onChanged: _busy || file == null
            ? null
            : (value) => setState(() => _consent = value == true),
      ),
      FilledButton(
        onPressed: _busy || !_consent || !_tableOnly ? null : _analyze,
        child: Text(
          _error == null ? 'Analizar horario' : 'Reintentar análisis',
        ),
      ),
    ];
  }

  List<Widget> _proposal(BuildContext context) {
    final enrollments = _records(
      widget.view['enrollments'],
    ).where((item) => item['active'] == true).toList();
    final messages = _blocks
        .map((row) => _conflicts(row, enrollments))
        .toList();
    return [
      Text('Revisar propuesta', style: Theme.of(context).textTheme.titleMedium),
      const Text(
        'Puedes corregir los bloques, quitar duplicados o añadir clases omitidas.',
      ),
      if (_requiresReview) ...[
        const Text(
          'El horario cambió después del análisis. Actualiza la revisión antes de guardar.',
        ),
        OutlinedButton(
          onPressed: _busy ? null : _review,
          child: const Text('Actualizar revisión'),
        ),
      ],
      for (var i = 0; i < _blocks.length; i++)
        _row(context, _blocks[i], i, enrollments, messages[i]),
      Wrap(
        spacing: 8,
        runSpacing: 4,
        children: [
          OutlinedButton(
            onPressed: _busy || _blocks.length >= 40
                ? null
                : () => setState(() {
                    _blocks.add({
                      'id': 'manual-${++_newBlock}',
                      'edited': true,
                      'warnings': [],
                    });
                  }),
            child: const Text('Añadir bloque'),
          ),
          TextButton(
            onPressed: _busy ? null : () => _clear('Propuesta descartada.'),
            child: const Text('Descartar propuesta'),
          ),
          FilledButton(
            onPressed:
                _busy ||
                    _requiresReview ||
                    _blocks.isEmpty ||
                    messages.any((item) => item.isNotEmpty)
                ? null
                : _confirm,
            child: const Text('Guardar bloques confirmados'),
          ),
        ],
      ),
    ];
  }

  Widget _row(
    BuildContext context,
    Map row,
    int index,
    List<Map> enrollments,
    List<String> conflicts,
  ) {
    final selected = enrollments
        .where((item) => item['id'] == row['enrollmentId'])
        .firstOrNull;
    final periods = (selected?['periods'] as List? ?? [])
        .whereType<String>()
        .toList();
    final detected = row['detected'] as Map?;
    return Card(
      key: ValueKey(row['id']),
      margin: const EdgeInsets.symmetric(vertical: 6),
      child: Padding(
        padding: const EdgeInsets.all(10),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              'Bloque ${index + 1}${row['page'] == null ? '' : " · Página ${row['page']}"}${row['edited'] == true ? ' · Editado' : ''}',
              style: Theme.of(context).textTheme.titleSmall,
            ),
            if (detected != null)
              Text(
                'Detectado en el archivo · ${detected.values.whereType<String>().join(' · ')}',
              ),
            for (final item in (row['warnings'] as List).whereType<String>())
              Text(item),
            DropdownButtonFormField<int>(
              initialValue: row['day'] as int?,
              decoration: const InputDecoration(labelText: 'Día'),
              items: [
                for (var day = 0; day < _days.length; day++)
                  DropdownMenuItem(value: day + 1, child: Text(_days[day])),
              ],
              onChanged: _busy ? null : (value) => _change(row, 'day', value),
            ),
            for (final (field, label) in [
              ('start', 'Inicio (HH:mm)'),
              ('end', 'Fin (HH:mm)'),
              ('title', 'Asignatura (opcional)'),
            ])
              TextFormField(
                initialValue: row[field] as String?,
                enabled: !_busy,
                keyboardType: field == 'title'
                    ? TextInputType.text
                    : TextInputType.datetime,
                maxLength: field == 'title' ? 120 : 5,
                decoration: InputDecoration(labelText: label),
                onChanged: (value) =>
                    _change(row, field, value.trim().isEmpty ? null : value),
              ),
            if (enrollments.isNotEmpty || row['enrollmentId'] != null)
              DropdownButtonFormField<String>(
                initialValue: selected?['id'] as String? ?? '',
                isExpanded: true,
                decoration: const InputDecoration(labelText: 'Matrícula'),
                items: [
                  const DropdownMenuItem(
                    value: '',
                    child: Text('Selecciona la carrera'),
                  ),
                  for (final item in enrollments)
                    DropdownMenuItem(
                      value: item['id'] as String,
                      child: Text(
                        item['name'] as String,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                ],
                onChanged: _busy
                    ? null
                    : (value) => _change(
                        row,
                        'enrollmentId',
                        value == '' ? null : value,
                      ),
              ),
            if (periods.isNotEmpty)
              DropdownButtonFormField<String>(
                key: ValueKey(periods.join('|')),
                initialValue: periods.contains(row['period'])
                    ? row['period'] as String
                    : '',
                isExpanded: true,
                decoration: const InputDecoration(
                  labelText: 'Período (opcional)',
                ),
                items: [
                  const DropdownMenuItem(value: '', child: Text('Sin período')),
                  for (final period in periods)
                    DropdownMenuItem(value: period, child: Text(period)),
                ],
                onChanged: _busy
                    ? null
                    : (value) =>
                          _change(row, 'period', value == '' ? null : value),
              ),
            if (conflicts.isNotEmpty)
              Semantics(
                liveRegion: true,
                child: Text(
                  conflicts.join('\n'),
                  style: TextStyle(color: Theme.of(context).colorScheme.error),
                ),
              ),
            TextButton(
              onPressed: _busy
                  ? null
                  : () => setState(() => _blocks.removeAt(index)),
              child: Text('Quitar bloque ${index + 1}'),
            ),
          ],
        ),
      ),
    );
  }
}
