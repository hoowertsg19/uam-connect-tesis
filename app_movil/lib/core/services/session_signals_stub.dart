import 'session_signals.dart';

SessionSignals createSessionSignals() => _NoSignals();

class _NoSignals implements SessionSignals {
  @override
  Stream<void> get changes => const Stream.empty();
  @override
  void notifyChange() {}
  @override
  void dispose() {}
}
