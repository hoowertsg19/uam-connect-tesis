import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/providers/session_provider.dart';
import '../../../../core/services/auth_error_handler.dart';
import '../../../../core/widgets/app_adaptive_controls.dart';
import '../../../company/providers/company_applicants_provider.dart';
import '../../data/internship_model.dart';
import '../../providers/student_profile_provider.dart';

typedef InternshipTarget = (bool company, String applicationId);

String _path(InternshipTarget target) =>
    '${target.$1 ? 'company' : 'participants'}/applications/${Uri.encodeComponent(target.$2)}';

final internshipCaseProvider = FutureProvider.autoDispose
    .family<Map<String, dynamic>, InternshipTarget>((ref, target) async {
      final client = target.$1
          ? ref.watch(companyApplicantsHttpProvider)
          : ref.watch(studentProfileDioProvider);
      final cancel = CancelToken();
      ref.onDispose(cancel.cancel);
      final token = await ref.watch(sessionProvider.future);
      if (!ref.mounted || token.isEmpty) {
        throw StateError('Sesión no disponible');
      }
      try {
        final result = await client.get(
          '${_path(target)}/internship',
          options: Options(headers: {'Authorization': 'Bearer $token'}),
          cancelToken: cancel,
        );
        final body = result.data;
        if (body is! Map || body['success'] != true || body['data'] is! Map) {
          throw const FormatException('Respuesta de pasantía inválida.');
        }
        return Map<String, dynamic>.from(body['data'] as Map);
      } catch (error) {
        if (ref.mounted) await logoutOnUnauthorized(ref, error);
        rethrow;
      }
    });

Future<String?> chooseInternshipEnrollment(
  BuildContext context,
  List<InternshipEnrollment> enrollments,
) => showDialog<String>(
  context: context,
  builder: (dialog) => SimpleDialog(
    title: const Text('Matrícula académica'),
    children: [
      for (final row in enrollments)
        SimpleDialogOption(
          onPressed: row.completed ? null : () => Navigator.pop(dialog, row.id),
          child: Text(
            row.completed
                ? '${row.name} · Pasantía curricular completada'
                : row.name,
          ),
        ),
      Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16),
        child: TextButton(
          onPressed: () => Navigator.pop(dialog),
          child: const Text('Volver'),
        ),
      ),
    ],
  ),
);

class InternshipPanel extends ConsumerStatefulWidget {
  const InternshipPanel({
    super.key,
    required this.applicationId,
    this.company = false,
  });

  final String applicationId;
  final bool company;

  @override
  ConsumerState<InternshipPanel> createState() => _InternshipPanelState();
}

class _InternshipPanelState extends ConsumerState<InternshipPanel> {
  bool busy = false;
  String? error;
  InternshipTarget get target => (widget.company, widget.applicationId);

  Future<void> _send(Map<String, String> body, String token) async {
    if (busy || token.isEmpty) return;
    final key = target;
    final client = key.$1
        ? ref.read(companyApplicantsHttpProvider)
        : ref.read(studentProfileDioProvider);
    setState(() {
      busy = true;
      error = null;
    });
    bool current() =>
        mounted && token == ref.read(sessionProvider).asData?.value;
    try {
      await client.request(
        '${_path(key)}${key.$1 ? '/internship/cancellation-request' : '/internship-enrollment'}',
        data: body,
        options: Options(
          method: key.$1 ? 'POST' : 'PUT',
          headers: {'Authorization': 'Bearer $token'},
        ),
      );
      if (current()) ref.invalidate(internshipCaseProvider(key));
    } catch (cause) {
      if (current()) {
        if (isUnauthorizedError(cause)) {
          await ref.read(sessionProvider.notifier).logoutIfToken(token);
        }
        if (current()) {
          setState(
            () => error = authAwareMessage(
              cause,
              fallback: 'No se pudo guardar el cambio. Intenta nuevamente.',
            ),
          );
        }
      }
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> _select(List<InternshipEnrollment> choices) async {
    final token = ref.read(sessionProvider).asData?.value ?? '';
    final selection = await chooseInternshipEnrollment(context, choices);
    if (!mounted ||
        selection == null ||
        token != ref.read(sessionProvider).asData?.value) {
      return;
    }
    await _send({'internshipEnrollmentId': selection}, token);
  }

  Future<void> _cancel() async {
    final token = ref.read(sessionProvider).asData?.value ?? '';
    final reason = await showDialog<String>(
      context: context,
      builder: (_) => const _CancellationDialog(),
    );
    if (!mounted ||
        reason == null ||
        token != ref.read(sessionProvider).asData?.value) {
      return;
    }
    await _send({'reason': reason}, token);
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(internshipCaseProvider(target));
    return AppSurface(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            'Seguimiento de pasantía',
            style: Theme.of(context).textTheme.titleMedium,
          ),
          const SizedBox(height: 8),
          state.when(
            skipLoadingOnRefresh: false,
            loading: () => const Text('Consultando pasantía…'),
            error: (_, _) => Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('No se pudo consultar el estado de la pasantía.'),
                TextButton(
                  onPressed: () =>
                      ref.invalidate(internshipCaseProvider(target)),
                  child: const Text('Reintentar'),
                ),
              ],
            ),
            data: (data) {
              final placement = data['commitment'] as Map?;
              final status = placement?['status'];
              final label = internshipStatusLabel(status);
              final live =
                  status == 'ACTIVE' || status == 'ACCEPTED_PENDING_START';
              final requested = placement?['cancelRequested'] == true;
              final options = InternshipEnrollment.fromList(
                data['enrollments'],
              );
              return Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  if (label != null) Text(label),
                  if (placement?['kind'] != null)
                    Text(
                      placement?['kind'] == 'CURRICULAR'
                          ? 'Pasantía curricular'
                          : 'Pasantía no curricular',
                    ),
                  if (requested && live)
                    const Text(
                      'Cancelación pendiente de resolución administrativa. La reserva sigue vigente.',
                    ),
                  if (placement?['reconciled'] == true)
                    const Text('Conciliada sin compromiso vigente.'),
                  if (data['historical'] == true)
                    const Text(
                      'La pasantía histórica requiere conciliación administrativa.',
                    ),
                  if (data['eligible'] == true)
                    const Text('Candidatura elegible para selección.'),
                  if (data['message'] is String)
                    Text(data['message'] as String),
                  if (widget.company && live && !requested)
                    TextButton(
                      onPressed: busy ? null : _cancel,
                      child: const Text('Solicitar cancelación'),
                    ),
                  if (data['selectionRequired'] == true)
                    if (options.any((row) => !row.completed))
                      TextButton(
                        onPressed: busy ? null : () => _select(options),
                        child: const Text('Elegir matrícula'),
                      )
                    else
                      const Text(
                        'Necesitas una matrícula verificada y elegible.',
                      ),
                ],
              );
            },
          ),
          if (error != null) Semantics(liveRegion: true, child: Text(error!)),
        ],
      ),
    );
  }
}

class _CancellationDialog extends StatefulWidget {
  const _CancellationDialog();

  @override
  State<_CancellationDialog> createState() => _CancellationDialogState();
}

class _CancellationDialogState extends State<_CancellationDialog> {
  String reason = '';

  @override
  Widget build(BuildContext context) => AlertDialog(
    scrollable: true,
    title: const Text('Solicitar cancelación'),
    content: TextField(
      maxLength: 1000,
      minLines: 2,
      maxLines: 5,
      decoration: const InputDecoration(labelText: 'Motivo'),
      onChanged: (value) => setState(() => reason = value.trim()),
    ),
    actions: [
      TextButton(
        onPressed: () => Navigator.pop(context),
        child: const Text('Volver'),
      ),
      FilledButton(
        onPressed: reason.length < 3
            ? null
            : () => Navigator.pop(context, reason),
        child: const Text('Enviar solicitud'),
      ),
    ],
  );
}
