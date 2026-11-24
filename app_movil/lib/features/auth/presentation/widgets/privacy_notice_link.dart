import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:bolsa_trabajo_uam/features/auth/data/registration_service.dart';

/// Consulta el aviso público vigente; no presupone contacto ni plazos aprobados.
class PrivacyNoticeLink extends ConsumerStatefulWidget {
  const PrivacyNoticeLink({super.key});
  @override
  ConsumerState<PrivacyNoticeLink> createState() => _PrivacyNoticeLinkState();
}

class _PrivacyNoticeLinkState extends ConsumerState<PrivacyNoticeLink> {
  bool _busy = false;
  Future<void> _showPolicy() async {
    if (_busy) return;
    setState(() => _busy = true);
    try {
      await showPilotPrivacyNotice(context);
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('No se pudo consultar el aviso. Intenta nuevamente.'),
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => TextButton(
    onPressed: _busy ? null : _showPolicy,
    child: Text(
      _busy ? 'Consultando aviso...' : 'Consultar privacidad del piloto',
    ),
  );
}

Future<void> showPilotPrivacyNotice(
  BuildContext context, {
  Map<String, dynamic>? policy,
}) => showDialog<void>(
  context: context,
  builder: (_) => _PilotPrivacyDialog(policy: policy),
);

class _PilotPrivacyDialog extends ConsumerStatefulWidget {
  const _PilotPrivacyDialog({this.policy});
  final Map<String, dynamic>? policy;
  @override
  ConsumerState<_PilotPrivacyDialog> createState() =>
      _PilotPrivacyDialogState();
}

class _PilotPrivacyDialogState extends ConsumerState<_PilotPrivacyDialog> {
  late Future<Map<String, dynamic>> _policy;
  @override
  void initState() {
    super.initState();
    _load();
  }

  void _load() {
    _policy = widget.policy != null
        ? Future.value(widget.policy!)
        : ref.read(registrationServiceProvider).privacyPolicy();
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: const Text('Privacidad del piloto'),
    content: SingleChildScrollView(
      child: FutureBuilder<Map<String, dynamic>>(
        future: _policy,
        builder: (context, snapshot) {
          if (snapshot.connectionState != ConnectionState.done) {
            return const Text('Consultando aviso…');
          }
          if (snapshot.hasError || snapshot.data == null) {
            return Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Text(
                  'No se pudo consultar el aviso. Intenta nuevamente.',
                ),
                TextButton(
                  onPressed: () => setState(_load),
                  child: const Text('Reintentar'),
                ),
              ],
            );
          }
          final policy = snapshot.data!;
          final value = policy['url'] ?? policy['privacyPolicyUrl'];
          final uri = value is String ? Uri.tryParse(value) : null;
          final url =
              uri != null &&
                  ['http', 'https'].contains(uri.scheme) &&
                  uri.host.isNotEmpty &&
                  uri.userInfo.isEmpty
              ? uri.toString()
              : null;
          return Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (policy['version'] is String)
                Text('Versión: ${policy['version']}'),
              for (final key in [
                'responsible',
                'purpose',
                'retention',
                'contact',
                'content',
              ])
                if (policy[key] is String && (policy[key] as String).isNotEmpty)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 12),
                    child: Text(policy[key] as String),
                  ),
              if (url != null) ...[
                const Text('Aviso público:'),
                SelectableText(url),
                TextButton(
                  onPressed: () => Clipboard.setData(ClipboardData(text: url)),
                  child: const Text('Copiar enlace'),
                ),
              ],
            ],
          );
        },
      ),
    ),
    actions: [
      TextButton(
        onPressed: () => Navigator.pop(context),
        child: const Text('Cerrar'),
      ),
    ],
  );
}

/// La casilla acepta la versión cargada/consultable, nunca una constante ni
/// una versión obtenida silenciosamente después de aceptar otra.
class PrivacyConsentField extends ConsumerStatefulWidget {
  const PrivacyConsentField({super.key, required this.onChanged});
  final void Function(bool accepted, String version) onChanged;
  @override
  ConsumerState<PrivacyConsentField> createState() =>
      _PrivacyConsentFieldState();
}

class _PrivacyConsentFieldState extends ConsumerState<PrivacyConsentField> {
  late Future<Map<String, dynamic>> _policy;
  bool _accepted = false;
  @override
  void initState() {
    super.initState();
    _policy = ref.read(registrationServiceProvider).privacyPolicy();
  }

  void _retry() {
    widget.onChanged(false, '');
    setState(() {
      _accepted = false;
      _policy = ref.read(registrationServiceProvider).privacyPolicy();
    });
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<Map<String, dynamic>>(
    future: _policy,
    builder: (context, snapshot) {
      if (snapshot.connectionState != ConnectionState.done) {
        return const Padding(
          padding: EdgeInsets.symmetric(vertical: 12),
          child: Text('Consultando aviso vigente…'),
        );
      }
      if (snapshot.hasError || snapshot.data == null) {
        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'No se pudo consultar el aviso. El registro requiere consultar y aceptar su versión vigente.',
            ),
            TextButton(onPressed: _retry, child: const Text('Reintentar')),
          ],
        );
      }
      final policy = snapshot.data!;
      final version = policy['version'] is String
          ? policy['version'] as String
          : '';
      final available =
          policy['registrationAvailable'] == true && version.isNotEmpty;
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (!available)
            const Text(
              'El registro está temporalmente cerrado mientras se configura y aprueba el aviso institucional.',
            ),
          TextButton(
            onPressed: () => showPilotPrivacyNotice(context, policy: policy),
            child: Text(
              available
                  ? 'Consultar aviso vigente · $version'
                  : 'Consultar privacidad del piloto',
            ),
          ),
          CheckboxListTile(
            contentPadding: EdgeInsets.zero,
            controlAffinity: ListTileControlAffinity.leading,
            title: const Text(
              'He leído el aviso y acepto el tratamiento de mis datos para participar en el piloto.',
            ),
            value: _accepted,
            onChanged: available
                ? (value) {
                    setState(() => _accepted = value == true);
                    widget.onChanged(_accepted, _accepted ? version : '');
                  }
                : null,
          ),
        ],
      );
    },
  );
}
