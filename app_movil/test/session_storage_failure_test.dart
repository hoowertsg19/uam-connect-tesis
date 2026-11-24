import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:bolsa_trabajo_uam/core/services/session_store.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';

class _Blocked implements SessionStore {
  @override
  Future<String?> read() async => throw StateError('blocked');
  @override
  Future<void> write(String value) async => throw StateError('blocked');
  @override
  Future<void> delete() async => throw StateError('blocked');
}

class _Ready extends SessionNotifier {
  @override
  Future<String> build() async => 'existing';
}

class _BrowserBlocked extends _Blocked {
  @override
  Future<void> write(String value) async =>
      throw const SessionStorageUnavailable();
}

class _SameTab implements SessionStore {
  int writes = 0;
  @override
  Future<String?> read() async => 'existing';
  @override
  Future<void> write(String value) async => writes++;
  @override
  Future<void> delete() async {}
}

class _Revalidated extends SessionNotifier {
  int verifications = 0;
  @override
  Future<String> build() async => 'existing';
  @override
  Future<void> revalidate() async {
    verifications++;
  }
}

void main() {
  test(
    'escritura web fallida oculta también el estado privado anterior',
    () async {
      debugDefaultTargetPlatformOverride = TargetPlatform.windows;
      addTearDown(() => debugDefaultTargetPlatformOverride = null);
      final container = ProviderContainer(
        overrides: [
          sessionProvider.overrideWith(_Ready.new),
          sessionStoreProvider.overrideWithValue(_BrowserBlocked()),
        ],
      );
      addTearDown(container.dispose);
      await container.read(sessionProvider.future);
      await expectLater(
        container.read(sessionProvider.notifier).setToken('new'),
        throwsA(isA<SessionUnavailable>()),
      );
      expect(container.read(sessionProvider).asData, isNull);
    },
  );
  test(
    'señal remota revalida la misma cuenta sin desmontar su navegación',
    () async {
      final store = _SameTab();
      final container = ProviderContainer(
        overrides: [
          sessionProvider.overrideWith(_Revalidated.new),
          sessionStoreProvider.overrideWithValue(store),
        ],
      );
      addTearDown(container.dispose);
      final states = <AsyncValue<String>>[];
      final sub = container.listen(
        sessionProvider,
        (_, next) => states.add(next),
      );
      addTearDown(sub.close);
      await container.read(sessionProvider.future);
      states.clear();
      final notifier = container.read(sessionProvider.notifier) as _Revalidated;
      await notifier.synchronizeFromStorage(revalidateUnchanged: true);
      expect(await container.read(sessionProvider.future), 'existing');
      expect(notifier.verifications, 1);
      expect(states.any((state) => state.isLoading), isFalse);
      expect(store.writes, 0);
    },
  );
  test(
    'logout con storage bloqueado oculta datos sin afirmar borrado persistente',
    () async {
      debugDefaultTargetPlatformOverride = TargetPlatform.windows;
      addTearDown(() => debugDefaultTargetPlatformOverride = null);
      final container = ProviderContainer(
        overrides: [
          sessionProvider.overrideWith(_Ready.new),
          sessionStoreProvider.overrideWithValue(_Blocked()),
        ],
      );
      addTearDown(container.dispose);
      await container.read(sessionProvider.future);
      await expectLater(
        container.read(sessionProvider.notifier).logout(),
        throwsA(isA<SessionUnavailable>()),
      );
      expect(container.read(sessionProvider).asData, isNull);
      expect(container.read(sessionProvider).error, isA<SessionUnavailable>());
    },
  );
  test(
    'storage bloqueado durante sincronización oculta sesión y falla cerrado',
    () async {
      final container = ProviderContainer(
        overrides: [
          sessionProvider.overrideWith(_Ready.new),
          sessionStoreProvider.overrideWithValue(_Blocked()),
        ],
      );
      addTearDown(container.dispose);
      await container.read(sessionProvider.future);
      await container.read(sessionProvider.notifier).synchronizeFromStorage();
      expect(container.read(sessionProvider).error, isA<SessionUnavailable>());
      expect(container.read(sessionProvider).asData, isNull);
    },
  );
  test(
    'fallo de persistencia no establece nuevo JWT sólo en memoria',
    () async {
      debugDefaultTargetPlatformOverride = TargetPlatform.windows;
      addTearDown(() => debugDefaultTargetPlatformOverride = null);
      final container = ProviderContainer(
        overrides: [
          sessionProvider.overrideWith(_Ready.new),
          sessionStoreProvider.overrideWithValue(_Blocked()),
        ],
      );
      addTearDown(container.dispose);
      await container.read(sessionProvider.future);
      await expectLater(
        container.read(sessionProvider.notifier).setToken('new'),
        throwsStateError,
      );
      expect(container.read(sessionProvider).asData?.value, 'existing');
    },
  );
}
