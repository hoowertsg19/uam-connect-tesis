import 'dart:convert';
import 'dart:math';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/providers/session_provider.dart';
import '../../../../core/services/auth_error_handler.dart';
import '../../providers/company_profile_provider.dart';

const _path = 'company/profile/identity-changes';
const _labels = {
  'companyName': 'Razón social',
  'nif': 'NIF/RUC',
  'contactName': 'Responsable registrado',
};
const _statuses = {
  'PENDING': 'Pendiente de revisión',
  'APPROVED': 'Aprobada',
  'REJECTED': 'Rechazada',
  'CANCELLED': 'Cancelada',
};
final _nifFormat = RegExp(
  r'^(?:[JNRE]\d{13}|(?!0000)\d{13}[A-Z]|[A-Z]{3}\d{7}-[A-Z])$',
  caseSensitive: false,
);

typedef _Record = Map<String, dynamic>;

class CompanyIdentityChanges extends ConsumerStatefulWidget {
  const CompanyIdentityChanges({super.key, required this.profile});
  final CompanyProfileData profile;

  @override
  ConsumerState<CompanyIdentityChanges> createState() =>
      _CompanyIdentityChangesState();
}

class _CompanyIdentityChangesState
    extends ConsumerState<CompanyIdentityChanges> {
  final _reason = TextEditingController();
  Map<String, String>? _draft;
  _Record? _results;
  _Record? _record;
  String? _error;
  String? _notice;
  String? _fingerprint;
  String? _requestKey;
  bool _busy = false;
  bool _needsProfile = false;
  int _page = 1;
  CancelToken? _cancel;

  String? get _owner => ref.read(sessionProvider).asData?.value;
  bool _current(String? owner) =>
      mounted && owner != null && owner.isNotEmpty && _owner == owner;

  @override
  void dispose() {
    _cancel?.cancel();
    _reason.dispose();
    super.dispose();
  }

  Future<void> _operation(
    Future<void> Function(Dio, Options, CancelToken, String) task,
  ) async {
    final owner = _owner;
    if (owner == null || _busy || !_current(owner)) return;
    final cancel = CancelToken();
    _cancel = cancel;
    setState(() {
      _error = null;
      _needsProfile = false;
      _busy = true;
    });
    try {
      await task(
        ref.read(companyProfileHttpProvider),
        Options(headers: {'Authorization': 'Bearer $owner'}),
        cancel,
        owner,
      );
    } on DioException catch (error) {
      if (!_current(owner) || cancel.isCancelled) return;
      if (isUnauthorizedError(error)) {
        await ref.read(sessionProvider.notifier).logoutIfToken(owner);
      }
      if (!_current(owner)) return;
      final info = error.response?.data;
      setState(() {
        _needsProfile = info is Map && info['code'] == 'IDENTITY_PROFILE_STALE';
        _error = info is Map && info['message'] is String
            ? info['message'] as String
            : 'No se pudo conectar. Puedes reintentar.';
      });
    } catch (_) {
      if (_current(owner) && !cancel.isCancelled) {
        setState(
          () =>
              _error = 'No se pudo completar la operación. Puedes reintentar.',
        );
      }
    } finally {
      if (_current(owner) && !cancel.isCancelled) setState(() => _busy = false);
    }
  }

  _Record _data(Response response) {
    final body = response.data;
    if (body is! Map || body['success'] != true || body['data'] is! Map) {
      throw const FormatException();
    }
    return _Record.from(body['data'] as Map);
  }

  Future<void> _load([int page = 1]) =>
      _operation((client, options, cancel, owner) async {
        final result = _data(
          await client.get(
            _path,
            queryParameters: {'page': page},
            options: options,
            cancelToken: cancel,
          ),
        );
        if (_current(owner)) {
          setState(() {
            _results = result;
            _page = page;
          });
        }
      });

  Future<void> _read(String id) =>
      _operation((client, options, cancel, owner) async {
        final result = _data(
          await client.get(
            '$_path/${Uri.encodeComponent(id)}',
            options: options,
            cancelToken: cancel,
          ),
        );
        if (_current(owner)) {
          setState(() {
            _clearDraft();
            _record = result;
            _notice = null;
          });
        }
      });

  void _clearDraft() {
    _draft = null;
    _reason.clear();
    _fingerprint = null;
    _requestKey = null;
  }

  Future<bool> _confirm(String title, String message, String label) async =>
      await showDialog<bool>(
        context: context,
        builder: (dialogContext) => AlertDialog(
          title: Text(title),
          content: Text(message),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialogContext, false),
              child: const Text('Volver'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(dialogContext, true),
              child: Text(label),
            ),
          ],
        ),
      ) ??
      false;

  Future<void> _submit() async {
    final owner = _owner;
    final draft = _draft;
    final revision = widget.profile.revision;
    if (draft == null || revision == null) return;
    final reason = _reason.text.trim();
    if (draft.isEmpty || reason.length < 3) {
      setState(
        () => _error =
            'Selecciona los campos y escribe un motivo de al menos 3 caracteres.',
      );
      return;
    }
    final proposed = {
      for (final field in _labels.keys)
        if (draft.containsKey(field)) field: draft[field]!.trim(),
    };
    final originals = {
      'companyName': widget.profile.companyName,
      'nif': widget.profile.nif,
      'contactName': widget.profile.contactName,
    };
    for (final entry in proposed.entries) {
      if (entry.value.isEmpty || entry.value == originals[entry.key]?.trim()) {
        setState(
          () => _error = 'Ingresa un valor nuevo para ${_labels[entry.key]}.',
        );
        return;
      }
      if (entry.key == 'nif' && !_nifFormat.hasMatch(entry.value)) {
        setState(() => _error = 'Ingresa un NIF/RUC con formato válido.');
        return;
      }
    }
    final confirmed = await _confirm(
      'Enviar solicitud de modificación',
      'La administración revisará toda la propuesta antes de actualizar tus datos verificados.',
      'Confirmar envío',
    );
    if (!confirmed || !_current(owner)) return;
    final data = {'proposed': proposed, 'reason': reason, 'revision': revision};
    final fingerprint = jsonEncode(data);
    if (_fingerprint != fingerprint) {
      final random = Random.secure();
      _requestKey = List.generate(
        16,
        (_) => random.nextInt(256).toRadixString(16).padLeft(2, '0'),
      ).join();
      _fingerprint = fingerprint;
    }
    await _operation((client, options, cancel, owner) async {
      final result = _data(
        await client.post(
          _path,
          data: {...data, 'requestKey': _requestKey},
          options: options,
          cancelToken: cancel,
        ),
      );
      if (!_current(owner)) return;
      setState(() {
        _clearDraft();
        _record = result;
        _notice = 'Solicitud registrada.';
      });
      await _refreshAfterWrite(client, options, cancel, owner);
    });
  }

  Future<void> _retire() async {
    final id = _record?['id'] as String?;
    final owner = _owner;
    if (id == null) return;
    final approved = await _confirm(
      'Retirar solicitud',
      'La solicitud quedará cancelada en el historial.',
      'Confirmar retirada',
    );
    if (!approved || !_current(owner)) return;
    await _operation((client, options, cancel, owner) async {
      final result = _data(
        await client.post(
          '$_path/${Uri.encodeComponent(id)}/cancel',
          options: options,
          cancelToken: cancel,
        ),
      );
      if (!_current(owner)) return;
      setState(() {
        _record = result;
        _notice = 'Solicitud cancelada.';
      });
      await _refreshAfterWrite(client, options, cancel, owner);
    });
  }

  Future<void> _refreshAfterWrite(
    Dio client,
    Options options,
    CancelToken cancel,
    String owner,
  ) async {
    final result = _data(
      await client.get(_path, options: options, cancelToken: cancel),
    );
    if (_current(owner)) {
      setState(() {
        _results = result;
        _page = 1;
      });
    }
  }

  Future<void> _refreshProfile() async {
    final owner = _owner;
    if (_busy || !_current(owner)) return;
    setState(() => _busy = true);
    try {
      await ref.read(companyProfileProvider.notifier).refresh();
      if (_current(owner)) {
        setState(() {
          _error = null;
          _needsProfile = false;
        });
      }
    } catch (_) {
      if (_current(owner)) {
        setState(() => _error = 'No se pudo recargar el perfil.');
      }
    } finally {
      if (_current(owner)) setState(() => _busy = false);
    }
  }

  String _date(Object? raw) {
    final instant = raw is String ? DateTime.tryParse(raw) : null;
    if (instant == null) return '';
    final local = instant.toUtc().subtract(const Duration(hours: 6));
    return MaterialLocalizations.of(context).formatMediumDate(local);
  }

  @override
  Widget build(BuildContext context) {
    final results = _results;
    final rows = results?['rows'] as List? ?? [];
    final pending = results?['pendingId'] != null;
    final total = (results?['pagination'] as Map?)?['totalPages'] as int? ?? 1;
    return ExpansionTile(
      title: const Text('Solicitar modificación'),
      subtitle: const Text('Identidad empresarial e historial'),
      expandedCrossAxisAlignment: CrossAxisAlignment.stretch,
      childrenPadding: const EdgeInsets.all(12),
      onExpansionChanged: (open) {
        if (open) _load(_page);
      },
      children: [
        if (_busy)
          const LinearProgressIndicator(
            semanticsLabel: 'Consultando solicitudes',
          ),
        if (_notice case final text?)
          Semantics(liveRegion: true, child: Text(text)),
        if (_error case final text?) ...[
          Semantics(
            liveRegion: true,
            child: Text(
              text,
              style: TextStyle(color: Theme.of(context).colorScheme.error),
            ),
          ),
          TextButton(
            onPressed: _busy
                ? null
                : (_needsProfile ? _refreshProfile : () => _load(_page)),
            child: Text(
              _needsProfile
                  ? 'Recargar perfil vigente'
                  : 'Actualizar solicitudes',
            ),
          ),
        ],
        if (results != null)
          TextButton(
            onPressed: _busy ? null : () => _load(_page),
            child: const Text('Actualizar historial'),
          ),
        if (pending) const Text('Tienes una solicitud pendiente de revisión.'),
        if (results != null && rows.isEmpty)
          const Text('Todavía no hay solicitudes.'),
        for (final row in rows.whereType<Map>())
          ListTile(
            contentPadding: EdgeInsets.zero,
            title: Text(_statuses[row['status']] ?? 'Solicitud'),
            subtitle: Text(_date(row['createdAt'])),
            trailing: const Icon(Icons.chevron_right),
            onTap: _busy ? null : () => _read(row['id'] as String),
          ),
        if (total > 1)
          Wrap(
            spacing: 6,
            children: [
              TextButton(
                onPressed: _busy || _page <= 1 ? null : () => _load(_page - 1),
                child: const Text('Página anterior'),
              ),
              TextButton(
                onPressed: _busy || _page >= total
                    ? null
                    : () => _load(_page + 1),
                child: const Text('Página siguiente'),
              ),
            ],
          ),
        if (results != null &&
            !pending &&
            !_busy &&
            _draft == null &&
            _error == null &&
            widget.profile.revision != null)
          OutlinedButton(
            onPressed: () => setState(() {
              _draft = {};
              _record = null;
              _notice = null;
            }),
            child: const Text('Nueva solicitud'),
          ),
        if (_record case final row?) _details(row),
        if (_draft case final draft?) ..._editor(draft),
      ],
    );
  }

  Widget _details(_Record row) {
    final fields = (row['fields'] as List).whereType<String>();
    final previous = row['previous'] as Map;
    final proposed = row['proposed'] as Map;
    final current = row['current'] as Map;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              _statuses[row['status']] ?? 'Solicitud',
              style: Theme.of(context).textTheme.titleMedium,
            ),
            for (final field in fields) ...[
              Text(
                _labels[field] ?? field,
                style: Theme.of(context).textTheme.titleSmall,
              ),
              Text('Al solicitar · ${previous[field]}'),
              Text('Propuesto · ${proposed[field]}'),
              Text('Vigente · ${current[field]}'),
              const SizedBox(height: 6),
            ],
            Text('Motivo · ${row['reason']}'),
            if (row['resolvedAt'] != null)
              Text(
                'Resultado · ${_date(row['resolvedAt'])}\n${row['resolutionReason'] ?? _statuses[row['status']]}',
              ),
            if (row['status'] == 'PENDING')
              OutlinedButton(
                onPressed: _busy ? null : _retire,
                child: const Text('Retirar solicitud'),
              ),
            if (row['status'] == 'APPROVED')
              OutlinedButton(
                onPressed: _busy ? null : _refreshProfile,
                child: const Text('Actualizar perfil verificado'),
              ),
          ],
        ),
      ),
    );
  }

  List<Widget> _editor(Map<String, String> draft) => [
    const Text(
      'La identidad vigente se conserva durante la revisión. Escribe el motivo sin incluir claves ni documentos.',
    ),
    for (final entry in _labels.entries) ...[
      CheckboxListTile(
        contentPadding: EdgeInsets.zero,
        title: Text('Cambiar ${entry.value}'),
        value: draft.containsKey(entry.key),
        onChanged: _busy
            ? null
            : (value) {
                setState(() {
                  if (value == true) {
                    draft[entry.key] = '';
                  } else {
                    draft.remove(entry.key);
                  }
                });
              },
      ),
      if (draft.containsKey(entry.key))
        TextFormField(
          key: ValueKey(entry.key),
          initialValue: draft[entry.key],
          enabled: !_busy,
          maxLength: entry.key == 'nif' ? 14 : 120,
          decoration: InputDecoration(
            labelText: 'Valor propuesto para ${entry.value}',
          ),
          onChanged: (value) => draft[entry.key] = value,
        ),
    ],
    TextField(
      controller: _reason,
      enabled: !_busy,
      maxLength: 1000,
      maxLines: 3,
      decoration: const InputDecoration(labelText: 'Motivo de la solicitud'),
    ),
    FilledButton(
      onPressed: _busy ? null : _submit,
      child: const Text('Revisar envío'),
    ),
    OutlinedButton(
      onPressed: _busy
          ? null
          : () => setState(() {
              _clearDraft();
              _error = null;
            }),
      child: const Text('Cancelar borrador'),
    ),
  ];
}
