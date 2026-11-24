import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../config/api_config.dart';
import '../config/dev_connection_service.dart';
import '../providers/session_provider.dart';
import '../theme/app_colors.dart';
import '../theme/app_text_styles.dart';

/// Abre el gestor de red de desarrollo exclusivamente en compilaciones DEBUG.
Future<void> showDevConnectionSheet(BuildContext context) async {
  if (!kDebugMode) return;
  await showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    showDragHandle: true,
    backgroundColor: AppColors.background,
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
    ),
    builder: (_) => const _DevConnectionSheet(),
  );
}

/// Acceso compacto y discreto disponible únicamente en builds DEBUG.
class DevConnectionTriggerChip extends StatefulWidget {
  const DevConnectionTriggerChip({super.key, this.darkSurface = false});

  final bool darkSurface;

  @override
  State<DevConnectionTriggerChip> createState() =>
      _DevConnectionTriggerChipState();
}

class _DevConnectionTriggerChipState extends State<DevConnectionTriggerChip> {
  String _hostLabel() {
    final uri = Uri.tryParse(ApiConfig.baseUrl);
    if (uri == null || uri.host.isEmpty) return 'DEV';
    return uri.hasPort ? '${uri.host}:${uri.port}' : uri.host;
  }

  @override
  Widget build(BuildContext context) {
    if (!kDebugMode) return const SizedBox.shrink();
    final bg = widget.darkSurface
        ? Colors.black.withValues(alpha: 0.45)
        : AppColors.primarySurface;
    final borderColor = widget.darkSurface
        ? Colors.white.withValues(alpha: 0.35)
        : AppColors.primary.withValues(alpha: 0.3);
    final fg = widget.darkSurface ? Colors.white : AppColors.primaryDark;

    return Semantics(
      button: true,
      label: 'Conexión de desarrollo',
      child: Material(
        type: MaterialType.transparency,
        child: InkWell(
          borderRadius: BorderRadius.circular(999),
          onTap: () async {
            await showDevConnectionSheet(context);
            if (mounted) setState(() {});
          },
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 6),
            decoration: BoxDecoration(
              color: bg,
              borderRadius: BorderRadius.circular(999),
              border: Border.all(color: borderColor),
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(Icons.lan_outlined, size: 15, color: fg),
                const SizedBox(width: 6),
                Flexible(
                  child: Text(
                    'DEV · ${_hostLabel()}',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: AppTextStyles.poppins(
                      size: 11.5,
                      weight: FontWeight.w600,
                      color: fg,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _DevConnectionSheet extends ConsumerStatefulWidget {
  const _DevConnectionSheet();

  @override
  ConsumerState<_DevConnectionSheet> createState() =>
      _DevConnectionSheetState();
}

class _DevConnectionSheetState extends ConsumerState<_DevConnectionSheet> {
  late DevNetworkProfile _selectedProfile;
  late final TextEditingController _urlController;
  DevDiagnosticResult? _diagnostic;
  bool _testing = false;
  bool _saving = false;
  String? _inlineError;

  @override
  void initState() {
    super.initState();
    _selectedProfile = ApiConfig.devActiveProfile;
    _urlController = TextEditingController(
      text: _initialTextForProfile(_selectedProfile),
    );
  }

  @override
  void dispose() {
    _urlController.dispose();
    super.dispose();
  }

  String _initialTextForProfile(DevNetworkProfile profile) {
    final saved = ApiConfig.devSavedProfileUrls[profile];
    if (saved != null && saved.isNotEmpty) return saved;
    switch (profile) {
      case DevNetworkProfile.predeterminado:
        return ApiConfig.baseUrl;
      case DevNetworkProfile.casa:
        return ApiConfig.wifiUrl;
      case DevNetworkProfile.iphone:
        return ApiConfig.iphoneUrl;
      case DevNetworkProfile.hotspot:
      case DevNetworkProfile.otraRed:
        return '';
    }
  }

  void _selectProfile(DevNetworkProfile profile) {
    setState(() {
      _selectedProfile = profile;
      _inlineError = null;
      _diagnostic = null;
      _urlController.text = _initialTextForProfile(profile);
    });
  }

  Future<void> _testConnection() async {
    if (_testing || _saving) return;
    FocusScope.of(context).unfocus();
    final targetInput =
        _selectedProfile == DevNetworkProfile.predeterminado &&
            _urlController.text.trim().isEmpty
        ? ApiConfig.baseUrl
        : _urlController.text;

    setState(() {
      _testing = true;
      _inlineError = null;
      _diagnostic = null;
    });

    final result = await DevConnectionService.testConnectivity(targetInput);
    if (!mounted) return;
    setState(() {
      _testing = false;
      _diagnostic = result;
      if (result.normalizedUrl != null &&
          _selectedProfile != DevNetworkProfile.predeterminado) {
        _urlController.text = result.normalizedUrl!;
      }
    });
  }

  Future<void> _saveAndApply() async {
    if (_saving || _testing) return;
    FocusScope.of(context).unfocus();

    if (ApiConfig.hasCompileTimeOverride) {
      setState(() {
        _inlineError =
            'Esta ejecución usa --dart-define=API_BASE_URL fijo desde compilación.';
      });
      return;
    }

    if (_selectedProfile != DevNetworkProfile.predeterminado) {
      final check = ApiConfig.validateAndNormalizeDevUrl(_urlController.text);
      if (!check.isValid) {
        setState(() => _inlineError = check.errorMessage);
        return;
      }
      _urlController.text = check.normalizedUrl!;
    }

    setState(() {
      _saving = true;
      _inlineError = null;
    });

    try {
      final originChanged = await ApiConfig.applyDevConnection(
        profile: _selectedProfile,
        customUrl: _urlController.text,
      );
      if (!mounted) return;

      final hasToken =
          ref.read(sessionProvider).asData?.value.isNotEmpty ?? false;
      if (originChanged && hasToken) {
        await ref.read(sessionProvider.notifier).clearForServerSwitch();
      }
      if (!mounted) return;
      Navigator.of(context).pop();
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            originChanged && hasToken
                ? 'Servidor actualizado a ${ApiConfig.baseUrl}. Inicia sesión de nuevo en este entorno.'
                : 'Conexión de desarrollo guardada: ${ApiConfig.baseUrl}',
          ),
        ),
      );
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _inlineError = e.toString().replaceFirst('Invalid argument(s): ', '');
      });
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _restoreDefault() async {
    if (_saving || _testing) return;
    setState(() {
      _saving = true;
      _inlineError = null;
    });

    try {
      final originChanged = await ApiConfig.restoreDefaultDevConfig();
      if (!mounted) return;
      final hasToken =
          ref.read(sessionProvider).asData?.value.isNotEmpty ?? false;
      if (originChanged && hasToken) {
        await ref.read(sessionProvider.notifier).clearForServerSwitch();
      }
      if (!mounted) return;
      Navigator.of(context).pop();
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            'Configuración predeterminada restaurada: ${ApiConfig.baseUrl}',
          ),
        ),
      );
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final hasActiveSession =
        ref.watch(sessionProvider).asData?.value.isNotEmpty ?? false;
    final bottomInset = MediaQuery.viewInsetsOf(context).bottom;
    final isDefault = _selectedProfile == DevNetworkProfile.predeterminado;

    return SafeArea(
      top: false,
      child: Padding(
        padding: EdgeInsets.fromLTRB(20, 4, 20, 20 + bottomInset),
        child: SingleChildScrollView(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            mainAxisSize: MainAxisSize.min,
            children: [
              Row(
                children: [
                  Container(
                    padding: const EdgeInsets.all(9),
                    decoration: BoxDecoration(
                      color: AppColors.primarySurface,
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: const Icon(
                      Icons.settings_ethernet_rounded,
                      color: AppColors.primary,
                      size: 20,
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Conexión de desarrollo',
                          style: AppTextStyles.poppins(
                            size: 18,
                            weight: FontWeight.w700,
                            color: AppColors.textPrimary,
                          ),
                        ),
                        Text(
                          'Exclusivo en DEBUG · No aparece en producción',
                          style: AppTextStyles.poppins(
                            size: 11.5,
                            color: AppColors.textSecondary,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 16),
              Container(
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: AppColors.border),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Servidor configurado actualmente',
                      style: AppTextStyles.poppins(
                        size: 11.5,
                        weight: FontWeight.w600,
                        color: AppColors.textSecondary,
                      ),
                    ),
                    const SizedBox(height: 4),
                    SelectableText(
                      ApiConfig.baseUrl,
                      style: AppTextStyles.poppins(
                        size: 13.5,
                        weight: FontWeight.w700,
                        color: AppColors.primaryDark,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      'Perfil activo: ${ApiConfig.devActiveProfile.label}',
                      style: AppTextStyles.poppins(
                        size: 12,
                        color: AppColors.textSecondary,
                      ),
                    ),
                  ],
                ),
              ),
              if (hasActiveSession) ...[
                const SizedBox(height: 12),
                Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: const Color(0xFFFFF7ED),
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(color: const Color(0xFFFED7AA)),
                  ),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Icon(
                        Icons.verified_user_outlined,
                        size: 18,
                        color: Color(0xFFB45309),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          'Si cambias a otro backend, la sesión actual se cerrará localmente para no enviar tu JWT a un servidor distinto.',
                          style: AppTextStyles.poppins(
                            size: 11.5,
                            color: const Color(0xFF92400E),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
              const SizedBox(height: 16),
              Text(
                'Perfil de red',
                style: AppTextStyles.poppins(
                  size: 13,
                  weight: FontWeight.w600,
                  color: AppColors.textPrimary,
                ),
              ),
              const SizedBox(height: 8),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (final profile in DevNetworkProfile.values)
                    ChoiceChip(
                      label: Text(profile.label),
                      selected: _selectedProfile == profile,
                      onSelected: (_) => _selectProfile(profile),
                      selectedColor: AppColors.primary,
                      labelStyle: AppTextStyles.poppins(
                        size: 12.5,
                        weight: FontWeight.w600,
                        color: _selectedProfile == profile
                            ? Colors.white
                            : AppColors.textPrimary,
                      ),
                    ),
                ],
              ),
              const SizedBox(height: 14),
              TextField(
                controller: _urlController,
                enabled: !isDefault && !_saving && !_testing,
                keyboardType: TextInputType.url,
                autocorrect: false,
                enableSuggestions: false,
                decoration: InputDecoration(
                  labelText: isDefault
                      ? 'Dirección automática / predeterminada'
                      : 'Dirección del backend local',
                  hintText: 'http://192.168.X.X:5000/api/',
                  helperText: isDefault
                      ? 'Usa el modo predeterminado (${ApiConfig.wifiUrl}) o elige Casa / iPhone / Hotspot / Otra red.'
                      : 'Obtén la IPv4 ejecutando ipconfig en el equipo del backend.',
                  helperMaxLines: 2,
                  filled: true,
                  fillColor: isDefault
                      ? AppColors.surfaceVariant
                      : Colors.white,
                  prefixIcon: const Icon(Icons.dns_outlined),
                  errorText: _inlineError,
                  errorMaxLines: 3,
                ),
              ),
              const SizedBox(height: 12),
              OutlinedButton.icon(
                onPressed: _testing || _saving ? null : _testConnection,
                icon: _testing
                    ? const SizedBox(
                        width: 16,
                        height: 16,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      )
                    : const Icon(Icons.network_check_rounded),
                label: Text(
                  _testing ? 'Comprobando conexión…' : 'Comprobar conexión',
                ),
              ),
              if (_diagnostic != null) ...[
                const SizedBox(height: 12),
                _DiagnosticCard(result: _diagnostic!),
              ],
              const SizedBox(height: 16),
              Row(
                children: [
                  Expanded(
                    child: TextButton(
                      onPressed: _saving || _testing ? null : _restoreDefault,
                      child: const Text('Restaurar predeterminado'),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: FilledButton(
                      onPressed: _saving || _testing ? null : _saveAndApply,
                      child: Text(_saving ? 'Guardando…' : 'Guardar y usar'),
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _DiagnosticCard extends StatelessWidget {
  const _DiagnosticCard({required this.result});

  final DevDiagnosticResult result;

  @override
  Widget build(BuildContext context) {
    final (
      Color bg,
      Color border,
      Color fg,
      IconData icon,
    ) = switch (result.outcome) {
      DevDiagnosticOutcome.connected => (
        const Color(0xFFECFDF5),
        const Color(0xFFA7F3D0),
        const Color(0xFF047857),
        Icons.check_circle_outline_rounded,
      ),
      DevDiagnosticOutcome.connectedRegistrationDisabled ||
      DevDiagnosticOutcome.timeout => (
        const Color(0xFFFFFBEB),
        const Color(0xFFFDE68A),
        const Color(0xFFB45309),
        Icons.warning_amber_rounded,
      ),
      _ => (
        const Color(0xFFFEF2F2),
        const Color(0xFFFECACA),
        const Color(0xFFB91C1C),
        Icons.error_outline_rounded,
      ),
    };

    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: border),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, size: 19, color: fg),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  result.title,
                  style: AppTextStyles.poppins(
                    size: 13,
                    weight: FontWeight.w700,
                    color: fg,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  result.message,
                  style: AppTextStyles.poppins(size: 12, color: fg),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
