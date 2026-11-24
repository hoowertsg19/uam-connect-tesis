import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../config/api_config.dart';

class CompanySector {
  const CompanySector({required this.label, required this.vacancyOnly});

  final String label;
  final bool vacancyOnly;
}

final companySectorHttpProvider = Provider<Dio>((ref) {
  final dio = ApiConfig.createDio(
    BaseOptions(
      baseUrl: ApiConfig.baseUrl,
      connectTimeout: const Duration(seconds: 12),
      receiveTimeout: const Duration(seconds: 20),
    ),
  );
  ref.onDispose(() => dio.close(force: true));
  return dio;
});

final companySectorsProvider = FutureProvider.autoDispose<List<CompanySector>>((
  ref,
) async {
  final client = ref.watch(companySectorHttpProvider);
  final cancel = CancelToken();
  ref.onDispose(cancel.cancel);
  final response = await client.get<Map<String, dynamic>>(
    'auth/register/company/sectors',
    cancelToken: cancel,
  );
  final data = response.data?['data'];
  if (data is! Map || data['sectors'] is! List) {
    throw const FormatException('Catálogo de sectores inválido.');
  }
  final rows = <CompanySector>[];
  for (final item in data['sectors'] as List) {
    if (item is! Map ||
        item['label'] is! String ||
        !const {'company', 'vacancy'}.contains(item['scope'])) {
      throw const FormatException('Sector inválido.');
    }
    rows.add(
      CompanySector(
        label: item['label'] as String,
        vacancyOnly: item['scope'] == 'vacancy',
      ),
    );
  }
  if (rows.isEmpty) throw const FormatException('El catálogo está vacío.');
  return rows;
}, retry: (_, _) => null);

List<String> companySectorOptions(
  AsyncValue<List<CompanySector>> catalog, {
  String? current,
  bool includeVacancy = false,
}) {
  return <String>{
    if (current != null && current.trim().isNotEmpty) current,
    for (final item in catalog.asData?.value ?? const <CompanySector>[])
      if (includeVacancy || !item.vacancyOnly) item.label,
  }.toList();
}

class CompanySectorCatalogFeedback extends StatelessWidget {
  const CompanySectorCatalogFeedback({
    super.key,
    required this.catalog,
    required this.onRetry,
  });

  final AsyncValue<List<CompanySector>> catalog;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    if (catalog.hasError) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Semantics(
            liveRegion: true,
            child: const Text('No se pudo cargar el catálogo de sectores.'),
          ),
          TextButton(
            onPressed: onRetry,
            child: const Text('Reintentar sectores'),
          ),
        ],
      );
    }
    if (catalog.isLoading) {
      return Semantics(
        liveRegion: true,
        child: const Text('Cargando sectores…'),
      );
    }
    return const SizedBox.shrink();
  }
}
