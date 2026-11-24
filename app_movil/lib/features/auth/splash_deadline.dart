import 'dart:async';

class SplashDeadline {
  SplashDeadline(void Function() onExpired)
    : _timer = Timer(const Duration(seconds: 8), onExpired);

  final Timer _timer;
  void dispose() => _timer.cancel();
}
