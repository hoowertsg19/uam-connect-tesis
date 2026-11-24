import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/config/api_config.dart';
import '../../../../core/providers/session_provider.dart';
import '../../../../core/services/auth_error_handler.dart';
import '../../../../core/services/cv_opener.dart';
import '../../../../core/services/cv_selection.dart';
import 'schedule_import.dart';

const _endpoint = 'profile/student/schedule';
const _days = [
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
  'Domingo',
];
final scheduleDioProvider = Provider<Dio>(
  (ref) => ApiConfig.createDio(BaseOptions(baseUrl: ApiConfig.baseUrl)),
);

class _PrivateValueKey extends ValueKey<Object> {
  const _PrivateValueKey(super.value);

  @override
  String toString() => '[horario privado]';
}

class _Hours {
  const _Hours({this.id, this.day = 1, this.start = '', this.end = ''});
  factory _Hours.json(Map row) => _Hours(
    id: row['id'] as String?,
    day: row['day'] as int,
    start: row['start'] as String,
    end: row['end'] as String,
  );
  final String? id;
  final int day;
  final String start;
  final String end;
  String get label => '${_days[day - 1]} $start–$end';
  bool overlaps(_Hours other) =>
      day == other.day &&
      start.compareTo(other.end) < 0 &&
      other.start.compareTo(end) < 0;
  Map<String, Object?> get json => {
    if (id != null) 'id': id,
    'day': day,
    'start': start,
    'end': end,
  };
}

List<Map> _rows(Object? value) =>
    (value as List? ?? []).whereType<Map>().toList();

Widget _sessionDialog(String token, Widget child) => Consumer(
  builder: (context, ref, _) {
    if (ref.watch(sessionProvider).asData?.value == token) return child;
    return AlertDialog(
      title: const Text('La sesión cambió'),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: const Text('Cerrar'),
        ),
      ],
    );
  },
);

class WeeklySchedule extends ConsumerWidget {
  const WeeklySchedule({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final token = ref.watch(sessionProvider).asData?.value;
    if (token == null || token.isEmpty) return const SizedBox.shrink();
    return _SchedulePanel(key: _PrivateValueKey(token), token: token);
  }
}

class _SchedulePanel extends ConsumerStatefulWidget {
  const _SchedulePanel({required super.key, required this.token});
  final String token;
  @override
  ConsumerState<_SchedulePanel> createState() => _SchedulePanelState();
}

class _SchedulePanelState extends ConsumerState<_SchedulePanel> {
  final _cancel = CancelToken();
  Map? _view;
  bool _busy = false;
  String? _error;
  String? _notice;
  SelectedCv? _pendingPdf;

  bool get _current =>
      mounted && ref.read(sessionProvider).asData?.value == widget.token;

  @override
  void dispose() {
    _cancel.cancel();
    super.dispose();
  }

  Future<bool> _request(
    String method, [
    String suffix = '',
    Object? body,
  ]) async {
    if (_busy || !_current) return false;
    setState(() {
      _busy = true;
      _error = null;
      _notice = null;
    });
    try {
      final result = await ref
          .read(scheduleDioProvider)
          .request(
            '$_endpoint$suffix',
            data: body,
            cancelToken: _cancel,
            options: Options(
              method: method,
              headers: {
                'Authorization': 'Bearer ${widget.token}',
                if (method != 'GET')
                  'X-Schedule-Revision': '${_view?['revision']}',
              },
            ),
          );
      if (!_current) return false;
      setState(() {
        _view = (result.data as Map)['data'] as Map;
        if (method != 'GET') _notice = 'Cambios guardados.';
      });
      return true;
    } catch (error) {
      if (!_current) return false;
      if (isUnauthorizedError(error)) {
        await ref.read(sessionProvider.notifier).logoutIfToken(widget.token);
      }
      if (_current) {
        setState(
          () => _error = authAwareMessage(
            error,
            fallback: 'No se pudo consultar o guardar el horario.',
          ),
        );
      }
      return false;
    } finally {
      if (_current) setState(() => _busy = false);
    }
  }

  Future<void> _editClass(Map view, [Map? row]) async {
    final classes = _rows(view['classes']);
    final work = _rows((view['availability'] as Map)['intervals']);
    await showDialog<bool>(
      context: context,
      builder: (_) => _sessionDialog(
        widget.token,
        _SlotDialog(
          token: widget.token,
          classMode: true,
          row: row,
          enrollments: _rows(view['enrollments']),
          legacyMajor: view['legacyMajor'] as String?,
          onSave: (body) async {
            final saved = await _request(
              row == null ? 'POST' : 'PATCH',
              row == null ? '/classes' : '/classes/${row['id']}',
              body,
            );
            return saved
                ? null
                : _error ?? 'El horario cambió. Vuelve a consultar.';
          },
          blocked: [
            ...classes.where(
              (item) => item['inEffect'] == true && item['id'] != row?['id'],
            ),
            ...work,
          ].map(_Hours.json).toList(),
        ),
      ),
    );
  }

  Future<void> _confirmDelete(String title, String suffix) async {
    final approved = await showDialog<bool>(
      context: context,
      builder: (dialog) => AlertDialog(
        title: Text(title),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialog),
            child: const Text('Cancelar'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(dialog, true),
            child: const Text('Confirmar retirada'),
          ),
        ],
      ),
    );
    if (approved == true && _current) await _request('DELETE', suffix);
  }

  Future<void> _pickPdf() async {
    try {
      final selection = await pickCv(allowedExtensions: const ['pdf']);
      if (_current && selection != null) {
        setState(() => _pendingPdf = selection);
      }
    } catch (error) {
      if (_current) {
        setState(
          () => _error = error is FormatException
              ? error.message
              : 'No se pudo seleccionar el PDF.',
        );
      }
    }
  }

  Future<void> _uploadPdf() async {
    final file = _pendingPdf;
    if (file == null) return;
    final body = FormData.fromMap({
      'file': MultipartFile.fromBytes(file.bytes, filename: file.name),
    });
    if (await _request('PUT', '/document', body) && _current) {
      setState(() => _pendingPdf = null);
    }
  }

  Future<void> _downloadPdf(Map document) async {
    final url = '${ApiConfig.baseUrl}$_endpoint/document/download';
    final result = await openCvUrl(
      url,
      filename: document['originalName'] as String?,
    );
    if (_current && !result.opened) setState(() => _error = result.message);
  }

  @override
  Widget build(BuildContext context) {
    final view = _view;
    final classes = _rows(view?['classes']);
    final work = view?['availability'] as Map?;
    final pdf = view?['document'] as Map?;
    return ExpansionTile(
      title: const Text('Horarios y disponibilidad'),
      onExpansionChanged: (expanded) {
        if (expanded && view == null) _request('GET');
      },
      children: [
        if (_busy) const LinearProgressIndicator(),
        if (_error != null)
          Semantics(
            liveRegion: true,
            child: Text(
              _error!,
              style: TextStyle(color: Theme.of(context).colorScheme.error),
            ),
          ),
        if (_notice != null) Semantics(liveRegion: true, child: Text(_notice!)),
        TextButton(
          onPressed: _busy ? null : () => _request('GET'),
          child: Text(
            view == null ? 'Reintentar consulta' : 'Recargar horario',
          ),
        ),
        if (view != null && work != null)
          Padding(
            padding: const EdgeInsets.all(12),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Text('Hora local de Managua'),
                const SizedBox(height: 12),
                _title(context, 'Resumen semanal'),
                for (var day = 1; day <= _days.length; day++)
                  _DayView(day: day, classes: classes, work: work),
                const SizedBox(height: 12),
                ScheduleImport(
                  token: widget.token,
                  view: view,
                  isCurrent: () => _current,
                  dio: ref.read(scheduleDioProvider),
                  onSnapshot: (data) {
                    if (_current) setState(() => _view = data);
                  },
                  onUnauthorized: () => ref
                      .read(sessionProvider.notifier)
                      .logoutIfToken(widget.token),
                ),
                const SizedBox(height: 12),
                _title(context, 'Mi horario de clases'),
                if (classes.isEmpty)
                  const Text('Aún no has registrado clases.'),
                for (final row in classes)
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        '${_Hours.json(row).label} · ${row['title'] ?? 'Clase'}${row['enrollmentName'] == null ? '' : " · ${row['enrollmentName']}"}${row['inEffect'] == true ? '' : ' · Sin vigencia'}',
                      ),
                      Wrap(
                        spacing: 6,
                        children: [
                          TextButton(
                            onPressed: _busy
                                ? null
                                : () => _editClass(view, row),
                            child: const Text('Editar clase'),
                          ),
                          TextButton(
                            onPressed: _busy
                                ? null
                                : () => _confirmDelete(
                                    'Eliminar clase',
                                    '/classes/${row['id']}',
                                  ),
                            child: const Text('Eliminar clase'),
                          ),
                        ],
                      ),
                    ],
                  ),
                Align(
                  alignment: AlignmentDirectional.centerStart,
                  child: OutlinedButton(
                    onPressed: _busy ? null : () => _editClass(view),
                    child: const Text('Agregar clase'),
                  ),
                ),
                const Divider(),
                _WorkEditor(
                  key: _PrivateValueKey(work.toString()),
                  token: widget.token,
                  saved: work,
                  busy: _busy,
                  activeClasses: classes
                      .where((row) => row['inEffect'] == true)
                      .map(_Hours.json)
                      .toList(),
                  onSave: (body) => _request('PUT', '/availability', body),
                ),
                const Divider(),
                _title(context, 'Documento de horario'),
                const Text(
                  'El PDF es un respaldo privado. Registra tus clases manualmente.',
                ),
                if (pdf == null)
                  const Text('Sin PDF adjunto.')
                else
                  Text(
                    '${pdf['originalName']} · ${((pdf['byteSize'] as int) / 1024).ceil()} KiB',
                  ),
                if (_pendingPdf case final file?)
                  Text(
                    '${file.name} · ${(file.bytes.length / 1024).ceil()} KiB',
                  ),
                Wrap(
                  spacing: 8,
                  runSpacing: 4,
                  children: [
                    OutlinedButton(
                      onPressed: _busy ? null : _pickPdf,
                      child: Text(
                        pdf == null
                            ? 'Seleccionar PDF'
                            : 'Seleccionar otro PDF',
                      ),
                    ),
                    if (_pendingPdf != null)
                      FilledButton(
                        onPressed: _busy ? null : _uploadPdf,
                        child: Text(
                          pdf == null ? 'Adjuntar PDF' : 'Sustituir PDF',
                        ),
                      ),
                    if (pdf != null) ...[
                      TextButton(
                        onPressed: _busy ? null : () => _downloadPdf(pdf),
                        child: const Text('Descargar PDF del horario'),
                      ),
                      TextButton(
                        onPressed: _busy
                            ? null
                            : () => _confirmDelete(
                                'Retirar PDF del horario',
                                '/document',
                              ),
                        child: const Text('Retirar PDF'),
                      ),
                    ],
                  ],
                ),
              ],
            ),
          ),
      ],
    );
  }
}

Widget _title(BuildContext context, String label) => Semantics(
  header: true,
  child: Text(label, style: Theme.of(context).textTheme.titleMedium),
);

class _DayView extends StatelessWidget {
  const _DayView({
    required this.day,
    required this.classes,
    required this.work,
  });
  final int day;
  final List<Map> classes;
  final Map work;
  @override
  Widget build(BuildContext context) {
    final classRows = classes.where(
      (row) => row['day'] == day && row['inEffect'] == true,
    );
    final intervals = _rows(
      work['intervals'],
    ).where((row) => row['day'] == day);
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(_days[day - 1], style: Theme.of(context).textTheme.titleSmall),
          for (final row in classRows)
            Text('${row['start']}–${row['end']} · ${row['title'] ?? 'Clase'}'),
          for (final row in intervals)
            Text('${row['start']}–${row['end']} · Disponible'),
          if (classRows.isEmpty && intervals.isEmpty)
            Text(
              work['declared'] == true
                  ? 'Sin bloques registrados'
                  : 'Disponibilidad sin completar',
            ),
        ],
      ),
    );
  }
}

class _WorkEditor extends StatefulWidget {
  const _WorkEditor({
    required super.key,
    required this.token,
    required this.saved,
    required this.activeClasses,
    required this.busy,
    required this.onSave,
  });
  final String token;
  final Map saved;
  final List<_Hours> activeClasses;
  final bool busy;
  final Future<bool> Function(Map<String, Object?>) onSave;
  @override
  State<_WorkEditor> createState() => _WorkEditorState();
}

class _WorkEditorState extends State<_WorkEditor> {
  late bool _declared = widget.saved['declared'] == true;
  late bool _shared = widget.saved['shared'] == true;
  late final List<_Hours> _intervals = _rows(
    widget.saved['intervals'],
  ).map(_Hours.json).toList();
  bool _dirty = false;

  Future<void> _edit([int? index]) async {
    final item = index == null ? null : _intervals[index];
    final response = await showDialog<Map<String, Object?>>(
      context: context,
      builder: (_) => _sessionDialog(
        widget.token,
        _SlotDialog(
          token: widget.token,
          row: item?.json,
          blocked: [
            ...widget.activeClasses,
            for (var i = 0; i < _intervals.length; i++)
              if (i != index) _intervals[i],
          ],
        ),
      ),
    );
    if (!mounted || response == null) return;
    setState(() {
      if (index == null) {
        _intervals.add(_Hours.json(response));
      } else {
        _intervals[index] = _Hours.json(response);
      }
      _dirty = true;
    });
  }

  @override
  Widget build(BuildContext context) {
    final conflicts = _intervals
        .where((slot) => widget.activeClasses.any(slot.overlaps))
        .toList();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        _title(context, 'Mi disponibilidad laboral'),
        Text(
          widget.saved['declared'] == true
              ? 'Disponibilidad guardada.'
              : 'Disponibilidad sin completar.',
        ),
        CheckboxListTile(
          contentPadding: EdgeInsets.zero,
          title: const Text('Declarar disponibilidad'),
          value: _declared,
          onChanged: widget.busy
              ? null
              : (value) => setState(() {
                  _declared = value == true;
                  _dirty = true;
                  if (!_declared) {
                    _shared = false;
                    _intervals.clear();
                  }
                }),
        ),
        if (_declared) ...[
          CheckboxListTile(
            contentPadding: EdgeInsets.zero,
            title: const Text(
              'Compartir con empresas de mis postulaciones autorizadas',
            ),
            value: _shared,
            onChanged: widget.busy
                ? null
                : (value) => setState(() {
                    _shared = value == true;
                    _dirty = true;
                  }),
          ),
          if (_intervals.isEmpty) const Text('Sin intervalos declarados.'),
          for (var index = 0; index < _intervals.length; index++)
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(_intervals[index].label),
                Wrap(
                  spacing: 6,
                  children: [
                    TextButton(
                      onPressed: widget.busy ? null : () => _edit(index),
                      child: const Text('Editar intervalo'),
                    ),
                    TextButton(
                      onPressed: widget.busy
                          ? null
                          : () => setState(() {
                              _intervals.removeAt(index);
                              _dirty = true;
                            }),
                      child: const Text('Quitar intervalo'),
                    ),
                  ],
                ),
              ],
            ),
          OutlinedButton(
            onPressed: widget.busy || _intervals.length >= 56 ? null : _edit,
            child: const Text('Agregar intervalo laboral'),
          ),
        ],
        if (conflicts.isNotEmpty)
          Semantics(
            liveRegion: true,
            child: Text(
              'Coincide con clases: ${conflicts.map((slot) => slot.label).join(', ')}.',
            ),
          ),
        if (_dirty) const Text('Cambios pendientes.'),
        FilledButton(
          onPressed: widget.busy || !_dirty || conflicts.isNotEmpty
              ? null
              : () async {
                  if (await widget.onSave({
                        'declared': _declared,
                        'shared': _shared,
                        'intervals': _intervals
                            .map((slot) => slot.json)
                            .toList(),
                      }) &&
                      mounted) {
                    setState(() => _dirty = false);
                  }
                },
          child: const Text('Guardar disponibilidad'),
        ),
      ],
    );
  }
}

class _SlotDialog extends StatefulWidget {
  const _SlotDialog({
    required this.token,
    this.classMode = false,
    this.row,
    this.enrollments = const [],
    this.legacyMajor,
    required this.blocked,
    this.onSave,
  });
  final String token;
  final bool classMode;
  final Map? row;
  final List<Map> enrollments;
  final String? legacyMajor;
  final List<_Hours> blocked;
  final Future<String?> Function(Map<String, Object?>)? onSave;
  @override
  State<_SlotDialog> createState() => _SlotDialogState();
}

class _SlotDialogState extends State<_SlotDialog> {
  late final _title = TextEditingController(
    text: widget.row?['title'] as String? ?? '',
  );
  late int _day = widget.row?['day'] as int? ?? 1;
  late String _start = widget.row?['start'] as String? ?? '';
  late String _end = widget.row?['end'] as String? ?? '';
  late bool _active = widget.row?['active'] != false;
  late String _enrollment = widget.row?['enrollmentId'] as String? ?? '';
  late String _period = widget.row?['period'] as String? ?? '';
  String? _saveError;
  bool _saving = false;

  @override
  void dispose() {
    _title.dispose();
    super.dispose();
  }

  Future<void> _pickTime(bool start) async {
    final current = start ? _start : _end;
    final initial = current.isEmpty
        ? const TimeOfDay(hour: 8, minute: 0)
        : TimeOfDay(
            hour: int.parse(current.substring(0, 2)),
            minute: int.parse(current.substring(3)),
          );
    final value = await showTimePicker(
      context: context,
      initialTime: initial,
      builder: (context, child) => _sessionDialog(
        widget.token,
        MediaQuery(
          data: MediaQuery.of(context).copyWith(alwaysUse24HourFormat: true),
          child: child!,
        ),
      ),
    );
    if (value == null || !mounted) return;
    final text =
        '${value.hour.toString().padLeft(2, '0')}:${value.minute.toString().padLeft(2, '0')}';
    setState(() {
      if (start) {
        _start = text;
      } else {
        _end = text;
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final slot = _Hours(
      id: widget.row?['id'] as String?,
      day: _day,
      start: _start,
      end: _end,
    );
    final complete = _start.isNotEmpty && _end.isNotEmpty;
    final reversed = complete && _start.compareTo(_end) >= 0;
    final conflicts = complete && !reversed && _active
        ? widget.blocked.where(slot.overlaps).toList()
        : <_Hours>[];
    final course = widget.enrollments
        .where((row) => row['id'] == _enrollment)
        .firstOrNull;
    final periods = {
      ...(course?['periods'] as List? ?? []).whereType<String>(),
      if (_period.isNotEmpty) _period,
    };
    final needsEnrollment = widget.enrollments.any(
      (row) => row['active'] == true,
    );
    return AlertDialog(
      scrollable: true,
      title: Text(
        widget.classMode
            ? (widget.row == null ? 'Agregar clase' : 'Editar clase')
            : 'Intervalo laboral',
      ),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (widget.classMode)
            DropdownButtonFormField<String>(
              initialValue: _enrollment,
              isExpanded: true,
              decoration: const InputDecoration(
                labelText: 'Carrera o matrícula',
              ),
              items: [
                DropdownMenuItem(
                  value: '',
                  child: Text(
                    widget.enrollments.isEmpty
                        ? widget.legacyMajor ?? 'Sin matrícula verificada'
                        : 'Selecciona una matrícula',
                  ),
                ),
                if (_enrollment.isNotEmpty && course == null)
                  DropdownMenuItem(
                    value: _enrollment,
                    child: const Text('Matrícula registrada anteriormente'),
                  ),
                for (final row in widget.enrollments)
                  DropdownMenuItem(
                    value: row['id'] as String,
                    child: Text(
                      row['name'] as String,
                      overflow: TextOverflow.ellipsis,
                    ),
                  ),
              ],
              onChanged: (value) => setState(() {
                _enrollment = value ?? '';
                _period = '';
              }),
            ),
          DropdownButtonFormField<int>(
            initialValue: _day,
            decoration: const InputDecoration(labelText: 'Día'),
            items: [
              for (var i = 0; i < _days.length; i++)
                DropdownMenuItem(value: i + 1, child: Text(_days[i])),
            ],
            onChanged: (value) {
              if (value != null) setState(() => _day = value);
            },
          ),
          OutlinedButton(
            onPressed: () => _pickTime(true),
            child: Text(
              _start.isEmpty ? 'Elegir hora de inicio' : 'Inicio: $_start',
            ),
          ),
          OutlinedButton(
            onPressed: () => _pickTime(false),
            child: Text(_end.isEmpty ? 'Elegir hora de fin' : 'Fin: $_end'),
          ),
          if (widget.classMode) ...[
            TextField(
              controller: _title,
              maxLength: 120,
              decoration: const InputDecoration(
                labelText: 'Asignatura o actividad (opcional)',
              ),
            ),
            if (periods.isNotEmpty)
              DropdownButtonFormField<String>(
                key: _PrivateValueKey(_enrollment),
                initialValue: _period,
                isExpanded: true,
                decoration: const InputDecoration(
                  labelText: 'Período (opcional)',
                ),
                items: [
                  const DropdownMenuItem(value: '', child: Text('Sin período')),
                  for (final period in periods)
                    DropdownMenuItem(value: period, child: Text(period)),
                ],
                onChanged: (value) => setState(() => _period = value ?? ''),
              ),
            CheckboxListTile(
              contentPadding: EdgeInsets.zero,
              title: const Text('Clase vigente'),
              value: _active,
              onChanged: (value) => setState(() => _active = value == true),
            ),
          ],
          if (reversed)
            Semantics(
              liveRegion: true,
              child: const Text('La hora de fin debe ser posterior al inicio.'),
            ),
          if (conflicts.isNotEmpty)
            Semantics(
              liveRegion: true,
              child: Text(
                'Coincide con ${conflicts.map((item) => item.label).join(', ')}.',
              ),
            ),
          if (_saveError != null)
            Semantics(liveRegion: true, child: Text(_saveError!)),
        ],
      ),
      actions: [
        TextButton(
          onPressed: _saving ? null : () => Navigator.pop(context),
          child: const Text('Cancelar'),
        ),
        FilledButton(
          onPressed:
              _saving ||
                  !complete ||
                  reversed ||
                  conflicts.isNotEmpty ||
                  needsEnrollment && _enrollment.isEmpty
              ? null
              : () async {
                  final result = slot.json;
                  if (widget.classMode) {
                    result.remove('id');
                    result.addAll({
                      'active': _active,
                      'title': _title.text.trim(),
                      'enrollmentId': _enrollment.isEmpty ? null : _enrollment,
                      'period': _period.isEmpty ? null : _period,
                    });
                  }
                  final save = widget.onSave;
                  if (save == null) {
                    Navigator.pop(context, result);
                    return;
                  }
                  setState(() {
                    _saving = true;
                    _saveError = null;
                  });
                  final error = await save(result);
                  if (!mounted || !context.mounted) return;
                  if (error == null) {
                    Navigator.pop(context, true);
                  } else {
                    setState(() {
                      _saving = false;
                      _saveError = error;
                    });
                  }
                },
          child: Text(
            _saving
                ? 'Guardando…'
                : widget.classMode
                ? 'Guardar clase'
                : 'Guardar intervalo',
          ),
        ),
      ],
    );
  }
}

class CompanyDeclaredAvailability extends ConsumerWidget {
  const CompanyDeclaredAvailability({super.key, required this.applicationId});
  final String applicationId;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final token = ref.watch(sessionProvider).asData?.value;
    if (token == null || token.isEmpty) return const SizedBox.shrink();
    return _CompanyAvailability(
      key: _PrivateValueKey((token, applicationId)),
      token: token,
      applicationId: applicationId,
    );
  }
}

class _CompanyAvailability extends ConsumerStatefulWidget {
  const _CompanyAvailability({
    required super.key,
    required this.token,
    required this.applicationId,
  });
  final String token;
  final String applicationId;
  @override
  ConsumerState<_CompanyAvailability> createState() =>
      _CompanyAvailabilityState();
}

class _CompanyAvailabilityState extends ConsumerState<_CompanyAvailability> {
  final _cancel = CancelToken();
  bool _busy = false;
  bool _loaded = false;
  String? _error;
  List<_Hours>? _slots;
  bool get _current =>
      mounted && ref.read(sessionProvider).asData?.value == widget.token;
  @override
  void dispose() {
    _cancel.cancel();
    super.dispose();
  }

  Future<void> _load() async {
    if (!_current || _busy) return;
    setState(() {
      _busy = true;
      _error = null;
      _loaded = false;
      _slots = null;
    });
    try {
      final result = await ref
          .read(scheduleDioProvider)
          .get(
            'company/applications/${Uri.encodeComponent(widget.applicationId)}/availability',
            options: Options(
              headers: {'Authorization': 'Bearer ${widget.token}'},
            ),
            cancelToken: _cancel,
          );
      if (!_current) return;
      final data = ((result.data as Map)['data'] as Map)['availability'];
      setState(() {
        _slots = data == null ? null : _rows(data).map(_Hours.json).toList();
        _loaded = true;
      });
    } catch (error) {
      if (!_current) return;
      if (isUnauthorizedError(error)) {
        await ref.read(sessionProvider.notifier).logoutIfToken(widget.token);
      }
      if (_current) {
        setState(
          () => _error = authAwareMessage(
            error,
            fallback: 'No se pudo consultar la disponibilidad.',
          ),
        );
      }
    } finally {
      if (_current) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => ExpansionTile(
    title: const Text('Disponibilidad laboral compartida'),
    onExpansionChanged: (open) {
      if (open) _load();
    },
    children: [
      if (_busy) const LinearProgressIndicator(),
      if (_error != null) Semantics(liveRegion: true, child: Text(_error!)),
      if (_loaded)
        if (_slots case final slots?) ...[
          if (slots.isEmpty)
            const Text(
              'La persona declaró que no tiene intervalos disponibles.',
            ),
          if (slots.isNotEmpty) const Text('Hora local de Managua'),
          for (final slot in slots) Text(slot.label),
        ] else
          const Text('No hay disponibilidad compartida.'),
      TextButton(
        onPressed: _busy ? null : _load,
        child: const Text('Actualizar disponibilidad'),
      ),
    ],
  );
}
