import 'dart:async';
import 'dart:js_interop';
import 'package:web/web.dart' as web;
import 'session_signals.dart';

SessionSignals createSessionSignals() => _BrowserSignals();

class _BrowserSignals implements SessionSignals {
  static const _key = 'uam.session.signal.v1';
  static const _message = 'session-changed-v1';
  final _events = StreamController<void>.broadcast();
  web.BroadcastChannel? _channel;
  late final JSFunction _messageListener, _storageListener, _visibilityListener;
  Timer? _debounce;
  bool _disposed = false;
  int _sequence = 0;
  _BrowserSignals() {
    _messageListener = ((web.MessageEvent event) {
      if (event.data.dartify() == _message) _signal();
    }).toJS;
    _storageListener = ((web.StorageEvent event) {
      if (event.key == _key || event.key == null) _signal();
    }).toJS;
    _visibilityListener = ((web.Event event) {
      if (web.document.visibilityState == 'visible') _signal();
    }).toJS;
    try {
      _channel = web.BroadcastChannel(_key);
      _channel!.addEventListener('message', _messageListener);
    } catch (_) {
      // El fallback usa sólo metadatos de invalidación, sin datos de sesión.
    }
    web.window.addEventListener('storage', _storageListener);
    web.document.addEventListener('visibilitychange', _visibilityListener);
  }
  void _signal() {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 100), () {
      if (!_disposed) _events.add(null);
    });
  }

  @override
  Stream<void> get changes => _events.stream;
  @override
  void notifyChange() {
    try {
      if (_channel != null) {
        _channel!.postMessage(_message.toJS);
      } else {
        web.window.localStorage.setItem(
          _key,
          '${DateTime.now().millisecondsSinceEpoch}:${_sequence++}',
        );
      }
    } catch (_) {
      // Storage/canales bloqueados: no se filtran excepciones ni se altera JWT.
    }
  }

  @override
  void dispose() {
    _disposed = true;
    _debounce?.cancel();
    _channel?.close();
    web.window.removeEventListener('storage', _storageListener);
    web.document.removeEventListener('visibilitychange', _visibilityListener);
    _events.close();
  }
}
