import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/providers/session_provider.dart';
import '../../../../core/services/auth_error_handler.dart';
import '../../../../core/theme.dart';
import '../../../../core/widgets/app_adaptive_controls.dart';
import '../../../student/data/internship_model.dart';
import '../../data/company_internship.dart';
import '../../providers/company_applicants_provider.dart';
import '../widgets/company_workspace_content.dart';

const _route = '/company-internships';
const _states = {
  '': 'Todos',
  'ACCEPTED_PENDING_START': 'Pendiente de inicio',
  'ACTIVE': 'En curso',
  'COMPLETED': 'Finalizada',
  'CANCELLED': 'Cancelada',
  'HISTORICAL': 'Pendiente de conciliación',
};

class CompanyInternshipsScreen extends ConsumerStatefulWidget {
  const CompanyInternshipsScreen({super.key, this.applicationId});
  final String? applicationId;

  @override
  ConsumerState<CompanyInternshipsScreen> createState() =>
      _CompanyInternshipsScreenState();
}

class _CompanyInternshipsScreenState
    extends ConsumerState<CompanyInternshipsScreen> {
  String filter = '';
  int page = 1;
  bool saving = false;
  String? error;
  InternshipEmploymentResult? confirmed;

  @override
  void didUpdateWidget(covariant CompanyInternshipsScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.applicationId != widget.applicationId) {
      saving = false;
      error = null;
      confirmed = null;
    }
  }

  void _open(String id) =>
      context.push('$_route?application=${Uri.encodeQueryComponent(id)}');

  Future<void> _save(String id) async {
    if (saving) return;
    final token = ref.read(sessionProvider).asData?.value ?? '';
    if (token.isEmpty) return;
    final body = await showDialog<Map<String, String>>(
      context: context,
      builder: (_) => const EmploymentResultDialog(),
    );
    bool current() =>
        mounted &&
        widget.applicationId == id &&
        ref.read(sessionProvider).asData?.value == token;
    if (body == null || !current() || saving) return;
    setState(() {
      saving = true;
      error = null;
    });
    try {
      final response = await ref
          .read(companyApplicantsHttpProvider)
          .put(
            'company/internships/${Uri.encodeComponent(id)}/employment',
            data: body,
            options: Options(headers: {'Authorization': 'Bearer $token'}),
          );
      final outcome = InternshipEmploymentResult.fromJson(
        companyInternshipEnvelope(response.data)['outcome'] as Map,
      );
      if (!current()) return;
      setState(() => confirmed = outcome);
      ref.invalidate(companyInternshipProvider(id));
      ref.invalidate(companyInternshipsProvider);
    } catch (cause) {
      if (current() && isUnauthorizedError(cause)) {
        await ref.read(sessionProvider.notifier).logoutIfToken(token);
      }
      if (current()) {
        setState(
          () => error = authAwareMessage(
            cause,
            fallback: 'No se pudo confirmar el resultado. Intenta nuevamente.',
          ),
        );
        if (cause is DioException && cause.response?.statusCode == 409) {
          ref.invalidate(companyInternshipProvider(id));
        }
      }
    } finally {
      if (current()) setState(() => saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    ref.listen(sessionProvider, (before, after) {
      if (before?.asData?.value != after.asData?.value) {
        setState(() {
          confirmed = null;
          saving = false;
          error = null;
        });
      }
    });
    final id = widget.applicationId;
    return Scaffold(
      backgroundColor: AppColors.background,
      body: CompanyWorkspaceContent(
        child: SafeArea(
          child: ListView(
            padding: const EdgeInsets.all(18),
            children: [
              Align(
                alignment: Alignment.centerLeft,
                child: TextButton.icon(
                  onPressed: () {
                    if (context.canPop()) {
                      context.pop();
                    } else {
                      context.go(id == null ? '/company-dashboard' : _route);
                    }
                  },
                  icon: const Icon(Icons.arrow_back),
                  label: Text(
                    id == null ? 'Volver al panel' : 'Volver a mis pasantes',
                  ),
                ),
              ),
              Text('Mis pasantes', style: AppTextStyles.pageTitle),
              const SizedBox(height: 16),
              if (id == null) ..._list() else _detail(id),
            ],
          ),
        ),
      ),
    );
  }

  List<Widget> _list() {
    final key = (filter, page);
    final results = ref.watch(companyInternshipsProvider(key));
    return [
      DropdownButtonFormField<String>(
        key: ValueKey(filter),
        initialValue: filter,
        isExpanded: true,
        decoration: const InputDecoration(labelText: 'Estado del compromiso'),
        items: [
          for (final item in _states.entries)
            DropdownMenuItem(value: item.key, child: Text(item.value)),
        ],
        onChanged: (value) => setState(() {
          filter = value ?? '';
          page = 1;
        }),
      ),
      const SizedBox(height: 12),
      results.when(
        skipLoadingOnRefresh: false,
        loading: () => const Center(
          child: CircularProgressIndicator(
            semanticsLabel: 'Consultando pasantes',
          ),
        ),
        error: (cause, _) => _retry(
          cause,
          () => ref.invalidate(companyInternshipsProvider(key)),
        ),
        data: (data) => Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (data.rows.isEmpty) const Text('No hay pasantes en esta vista.'),
            for (final row in data.rows)
              Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: AppSurface(
                  child: ListTile(
                    contentPadding: EdgeInsets.zero,
                    title: Text(
                      row.participant.isEmpty ? row.title : row.participant,
                    ),
                    subtitle: Text(
                      [
                        row.title,
                        _status(row),
                        if (row.commitment?['status'] == 'COMPLETED')
                          row.outcome?.label ?? 'Resultado laboral pendiente',
                      ].join('\n'),
                    ),
                    trailing: const Icon(Icons.chevron_right),
                    onTap: () => _open(row.id),
                  ),
                ),
              ),
            if (page > 1 || data.hasNext)
              Wrap(
                spacing: 10,
                runSpacing: 8,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  OutlinedButton(
                    onPressed: page == 1 ? null : () => setState(() => page--),
                    child: const Text('Anterior'),
                  ),
                  Text('Página $page'),
                  OutlinedButton(
                    onPressed: data.hasNext
                        ? () => setState(() => page++)
                        : null,
                    child: const Text('Siguiente'),
                  ),
                ],
              ),
          ],
        ),
      ),
    ];
  }

  String _status(CompanyInternship row) =>
      internshipStatusLabel(row.commitment?['status']) ??
      'Pendiente de conciliación';

  Widget _retry(Object cause, VoidCallback refresh) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      Text(
        authAwareMessage(cause, fallback: 'No se pudo consultar la pasantía.'),
      ),
      TextButton(onPressed: refresh, child: const Text('Reintentar')),
    ],
  );

  Widget _detail(String id) {
    final resource = companyInternshipProvider(id);
    return ref
        .watch(resource)
        .when(
          loading: () => const Center(
            child: CircularProgressIndicator(
              semanticsLabel: 'Consultando pasantía',
            ),
          ),
          error: (cause, _) => _retry(cause, () => ref.invalidate(resource)),
          data: (row) {
            final placement = row.commitment;
            final outcome = row.outcome ?? confirmed;
            return AppSurface(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    row.participant.isEmpty ? 'Participante' : row.participant,
                    style: AppTextStyles.heading2,
                  ),
                  Text(row.title),
                  const SizedBox(height: 12),
                  Text('Estado · ${_status(row)}'),
                  Text(
                    'Matrícula · ${row.enrollment?['name'] ?? row.enrollment?['code'] ?? 'Pendiente de verificación'}',
                  ),
                  Text(
                    'Tipo · ${switch (row.kind) {
                      'CURRICULAR' => 'Curricular',
                      'NON_CURRICULAR' => 'No curricular',
                      _ => 'Pendiente de clasificación',
                    }}',
                  ),
                  Text('Aceptación · ${_date(placement?['reservedAt'])}'),
                  Text('Inicio · ${_date(placement?['startedAt'])}'),
                  Text(
                    '${placement?['status'] == 'CANCELLED' ? 'Cancelación' : 'Finalización'} · ${_date(placement?['endedAt'])}',
                  ),
                  if (placement?['status'] == 'COMPLETED') ...[
                    const Divider(),
                    Text(
                      outcome?.label ?? 'Resultado laboral pendiente',
                      style: AppTextStyles.title,
                    ),
                    if (confirmed != null)
                      Semantics(
                        liveRegion: true,
                        child: const Text('Resultado laboral registrado.'),
                      ),
                    if (outcome != null) ...[
                      if (outcome.hiredOn != null)
                        Text('Contratación · ${outcome.hiredOn}'),
                      if (outcome.position != null)
                        Text('Cargo · ${outcome.position}'),
                      Text('Decisión · ${_date(outcome.decidedAt)}'),
                    ] else
                      FilledButton(
                        onPressed: saving ? null : () => _save(id),
                        child: const Text('Registrar resultado laboral'),
                      ),
                    if (error != null)
                      Semantics(liveRegion: true, child: Text(error!)),
                    if (row.history.isNotEmpty)
                      ExpansionTile(
                        tilePadding: EdgeInsets.zero,
                        title: const Text('Historial del resultado'),
                        children: [
                          for (final entry in row.history) _history(entry),
                        ],
                      ),
                  ],
                ],
              ),
            );
          },
        );
  }

  Widget _history(Map entry) {
    final result = InternshipEmploymentResult.fromJson(entry['result'] as Map);
    final old = entry['previous'] is Map
        ? InternshipEmploymentResult.fromJson(entry['previous'] as Map)
        : null;
    return ListTile(
      contentPadding: EdgeInsets.zero,
      title: Text(
        old == null ? result.label : '${old.label} → ${result.label}',
      ),
      subtitle: Text(
        [
          '${_date(result.decidedAt)} · ${entry['actorRole'] == 'ADMIN' ? 'Administración' : 'Empresa'}',
          if (old?.hiredOn != null) 'Contratación anterior · ${old!.hiredOn}',
          if (old?.position != null) 'Cargo anterior · ${old!.position}',
          if (result.hiredOn != null) 'Contratación · ${result.hiredOn}',
          if (result.position != null) 'Cargo · ${result.position}',
          if (entry['reason'] is String) entry['reason'] as String,
        ].join('\n'),
      ),
    );
  }
}

String _date(Object? value) => value is String
    ? (DateTime.tryParse(value)?.toLocal().toIso8601String().split('T').first ??
          '—')
    : '—';

class EmploymentResultDialog extends StatefulWidget {
  const EmploymentResultDialog({super.key});

  @override
  State<EmploymentResultDialog> createState() => _EmploymentResultDialogState();
}

class _EmploymentResultDialogState extends State<EmploymentResultDialog> {
  String? status, hiredOn;
  final position = TextEditingController();
  Map<String, String>? pending;

  @override
  void dispose() {
    position.dispose();
    super.dispose();
  }

  Future<void> _pick() async {
    final now = DateTime.now();
    final chosen = await showDatePicker(
      context: context,
      firstDate: DateTime(1900),
      lastDate: now,
      initialDate: DateTime.tryParse(hiredOn ?? '') ?? now,
    );
    if (mounted && chosen != null) {
      setState(() => hiredOn = chosen.toIso8601String().split('T').first);
    }
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    scrollable: true,
    title: Text(
      pending == null
          ? 'Registrar resultado laboral'
          : 'Confirmar resultado laboral',
    ),
    content: pending != null
        ? Text(
            [
              pending!['status'] == 'HIRED' ? 'Contratado' : 'No contratado',
              pending!['hiredOn'],
              pending!['position'],
              'Una corrección posterior requiere administración.',
            ].nonNulls.join('\n'),
          )
        : Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              DropdownButtonFormField<String>(
                initialValue: status,
                isExpanded: true,
                decoration: const InputDecoration(
                  labelText: 'Resultado laboral',
                ),
                items: const [
                  DropdownMenuItem(value: 'HIRED', child: Text('Contratado')),
                  DropdownMenuItem(
                    value: 'NOT_HIRED',
                    child: Text('No contratado'),
                  ),
                ],
                onChanged: (value) => setState(() => status = value),
              ),
              if (status == 'HIRED') ...[
                TextButton(
                  onPressed: _pick,
                  child: Text(hiredOn ?? 'Seleccionar fecha de contratación'),
                ),
                TextField(
                  controller: position,
                  maxLength: 160,
                  decoration: const InputDecoration(
                    labelText: 'Cargo (opcional)',
                  ),
                ),
              ],
            ],
          ),
    actions: [
      TextButton(
        onPressed: () {
          if (pending == null) {
            Navigator.pop(context);
          } else {
            setState(() => pending = null);
          }
        },
        child: const Text('Volver'),
      ),
      if (pending == null)
        FilledButton(
          onPressed: status == null || (status == 'HIRED' && hiredOn == null)
              ? null
              : () => setState(
                  () => pending = {
                    'status': status!,
                    if (status == 'HIRED') ...{
                      'hiredOn': hiredOn!,
                      if (position.text.trim().isNotEmpty)
                        'position': position.text.trim(),
                    },
                  },
                ),
          child: const Text('Revisar'),
        )
      else
        FilledButton(
          onPressed: () => Navigator.pop(context, pending),
          child: const Text('Confirmar'),
        ),
    ],
  );
}
