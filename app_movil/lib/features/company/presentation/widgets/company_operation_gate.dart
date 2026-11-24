import 'dart:async';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/config/api_config.dart';
import '../../../../core/providers/session_provider.dart';
import '../../../../core/services/auth_error_handler.dart';

final companyOperationDioProvider = Provider<Dio>(
  (ref) => ApiConfig.createDio(
    BaseOptions(
      baseUrl: ApiConfig.baseUrl,
      connectTimeout: const Duration(seconds: 12),
      receiveTimeout: const Duration(seconds: 12),
    ),
  ),
);

final companyOperationProvider = FutureProvider.autoDispose
    .family<bool, String>((ref, token) async {
      final cancel = CancelToken();
      ref.onDispose(cancel.cancel);
      try {
        final reply = await ref
            .watch(companyOperationDioProvider)
            .get<Map<String, dynamic>>(
              'company/operation-status',
              options: Options(headers: {'Authorization': 'Bearer $token'}),
              cancelToken: cancel,
            );
        final data = reply.data?['data'];
        if (data is Map && data['operationStatus'] == 'SUSPENDED') return false;
        if (data is Map &&
            data['operationStatus'] == 'ENABLED' &&
            data['canOperate'] == true) {
          return true;
        }
        throw const FormatException('Estado empresarial inválido.');
      } on DioException catch (error) {
        if (!cancel.isCancelled && isUnauthorizedError(error)) {
          unawaited(ref.read(sessionProvider.notifier).logoutIfToken(token));
        }
        rethrow;
      }
    });

class CompanyOperationGate extends ConsumerStatefulWidget {
  const CompanyOperationGate({
    super.key,
    required this.location,
    required this.child,
  });
  final String location;
  final Widget child;

  @override
  ConsumerState<CompanyOperationGate> createState() =>
      _CompanyOperationGateState();
}

class _CompanyOperationGateState extends ConsumerState<CompanyOperationGate>
    with WidgetsBindingObserver {
  Timer? _refresh;

  bool get _isInbox =>
      widget.location == '/company-notifications' ||
      widget.location.startsWith('/company-notifications/');

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _refresh = Timer.periodic(const Duration(seconds: 30), (_) => _reload());
  }

  @override
  void dispose() {
    _refresh?.cancel();
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) _reload();
  }

  void _reload() {
    final token = ref.read(sessionProvider).value;
    if (token != null && token.isNotEmpty) {
      ref.invalidate(companyOperationProvider(token));
    }
  }

  @override
  Widget build(BuildContext context) {
    final session = ref.watch(sessionProvider).value;
    final operation = session == null || session.isEmpty
        ? null
        : ref.watch(companyOperationProvider(session));
    if (_isInbox) return widget.child;
    if (operation == null) {
      return const Scaffold(body: Center(child: CircularProgressIndicator()));
    }
    if (operation.hasValue) {
      return operation.value == true
          ? widget.child
          : _notice(context, suspended: true);
    }
    return switch (operation) {
      AsyncError() => _notice(context, suspended: false),
      _ => const Scaffold(
        body: Center(
          child: CircularProgressIndicator(
            semanticsLabel: 'Comprobando habilitación empresarial',
          ),
        ),
      ),
    };
  }

  Widget _notice(BuildContext context, {required bool suspended}) {
    return Scaffold(
      appBar: AppBar(title: const Text('Espacio empresa')),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(24),
          children: [
            Text(
              suspended
                  ? 'Empresa suspendida'
                  : 'No pudimos verificar la habilitación',
              style: Theme.of(context).textTheme.headlineSmall,
            ),
            const SizedBox(height: 12),
            Text(
              suspended
                  ? 'Las operaciones empresariales están temporalmente deshabilitadas. Consulta tus avisos o comunícate con la administración de UAM Connect para solicitar asistencia.'
                  : 'Actualiza el estado de tu cuenta para continuar.',
            ),
            const SizedBox(height: 16),
            Wrap(
              spacing: 12,
              runSpacing: 8,
              children: [
                FilledButton(
                  onPressed: _reload,
                  child: const Text('Actualizar estado'),
                ),
                OutlinedButton(
                  onPressed: () => context.go('/company-notifications'),
                  child: const Text('Consultar avisos'),
                ),
                TextButton(
                  onPressed: () =>
                      unawaited(ref.read(sessionProvider.notifier).logout()),
                  child: const Text('Cerrar sesión'),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
