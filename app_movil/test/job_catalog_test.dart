import 'dart:async';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/job_catalog_provider.dart';

class Session extends SessionNotifier {
  @override
  Future<String> build() async => 'fixture';
}

class FakeCatalog extends CatalogRepository {
  final requests = <Completer<Map<String, dynamic>>>[];
  @override
  Future<Map<String, dynamic>> fetch(String token, Map<String, String> query) {
    final c = Completer<Map<String, dynamic>>();
    requests.add(c);
    return c.future;
  }
}

Map<String, dynamic> payload(String id) => {
  'jobs': [
    {'id': id, 'title': id},
  ],
  'pagination': {'page': 1, 'total': 1, 'totalPages': 1},
  'filters': {'sectors': <String>[], 'careers': <String>[]},
  'profile': {'major': ''},
};

class PagedCatalog extends CatalogRepository {
  @override
  Future<Map<String, dynamic>> fetch(
    String token,
    Map<String, String> query,
  ) async {
    final page = int.parse(query['page']!);
    final data = payload('oferta$page');
    data['pagination'] = {'page': page, 'total': 2, 'totalPages': 2};
    return data;
  }
}

void main() {
  test(
    'la última búsqueda prevalece y un cambio de sesión borra filtros y resultados',
    () async {
      final fake = FakeCatalog();
      final container = ProviderContainer(
        overrides: [
          sessionProvider.overrideWith(Session.new),
          catalogRepositoryProvider.overrideWithValue(fake),
        ],
      );
      addTearDown(container.dispose);
      await container.read(sessionProvider.future);
      final controller = container.read(jobCatalogProvider.notifier);
      final old = controller.load('explore', query: {'search': 'vieja'});
      final latest = controller.load('explore', query: {'search': 'nueva'});
      fake.requests[1].complete(payload('nueva'));
      await latest;
      fake.requests[0].complete(payload('vieja'));
      await old;
      expect(
        container.read(jobCatalogProvider).views['explore']!.jobs.single.id,
        'nueva',
      );
      container.invalidate(sessionProvider);
      await container.read(sessionProvider.future);
      expect(container.read(jobCatalogProvider).views, isEmpty);
    },
  );
  test(
    'actualizar conserva todas las páginas cargadas al volver del detalle',
    () async {
      final container = ProviderContainer(
        overrides: [
          sessionProvider.overrideWith(Session.new),
          catalogRepositoryProvider.overrideWithValue(PagedCatalog()),
        ],
      );
      addTearDown(container.dispose);
      await container.read(sessionProvider.future);
      final controller = container.read(jobCatalogProvider.notifier);
      await controller.load('explore');
      await controller.load('explore', append: true);
      expect(
        container.read(jobCatalogProvider).views['explore']!.jobs.length,
        2,
      );
      await controller.load('explore');
      expect(
        container.read(jobCatalogProvider).views['explore']!.jobs.length,
        2,
      );
      expect(container.read(jobCatalogProvider).views['explore']!.page, 2);
    },
  );
}
