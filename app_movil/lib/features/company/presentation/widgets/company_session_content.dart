import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/providers/session_provider.dart';

/// Retira formularios y acciones temporales de la cuenta anterior en web.
class CompanySessionContent extends ConsumerWidget {
  const CompanySessionContent({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (!kIsWeb) return child;
    final token = ref.watch(sessionProvider).asData?.value ?? '';
    final account = sessionAccountIdFromToken(token);
    if (account == null || sessionRoleFromToken(token) != 'COMPANY') {
      return const Center(
        child: CircularProgressIndicator(semanticsLabel: 'Comprobando sesión'),
      );
    }
    return KeyedSubtree(key: ValueKey(account), child: child);
  }
}
