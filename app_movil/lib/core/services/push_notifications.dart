import 'dart:async';
import 'dart:convert';
import 'dart:math';
import 'package:dio/dio.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../config/api_config.dart';
import '../providers/session_provider.dart';
import '../../features/student/providers/student_notifications_provider.dart';
import '../../features/company/providers/company_notifications_provider.dart';
import '../../features/company/providers/company_jobs_provider.dart';

const pushConfigured = bool.fromEnvironment('PUSH_ENABLED');
final pushMessengerKey = GlobalKey<ScaffoldMessengerState>();
final pushServiceProvider = Provider<PushService>((ref) {
  final service = PushService(ref);
  ref.onDispose(service.dispose);
  return service;
});

@pragma('vm:entry-point')
Future<void> pushBackgroundHandler(RemoteMessage message) async {
  if (pushConfigured) {
    await Firebase.initializeApp().timeout(const Duration(seconds: 12));
  }
}

String? pushOwner(String token) {
  try {
    final map =
        jsonDecode(
              utf8.decode(
                base64Url.decode(base64Url.normalize(token.split('.')[1])),
              ),
            )
            as Map;
    return (map['id'] ?? map['userId'] ?? map['sub'])?.toString();
  } catch (_) {
    return null;
  }
}

class PushService {
  PushService(this.ref, {this.apiFactory});
  final Dio Function(String session)? apiFactory;
  final Ref ref;
  final List<StreamSubscription<dynamic>> _subscriptions = [];
  final Set<String> _opened = {};
  final Set<String> _received = {};
  GoRouter? _router;
  bool ready = false;
  bool _syncFailed = false;
  bool _started = false;
  bool _disposed = false;
  String _boundSession = '';
  String _blockedSession = '';
  String? _pending;
  Future<void> _tail = Future.value();

  bool get supported =>
      pushConfigured &&
      !kIsWeb &&
      [
        TargetPlatform.android,
        TargetPlatform.iOS,
      ].contains(defaultTargetPlatform);
  String get token => ref.read(sessionProvider).asData?.value ?? '';
  Dio _api(String session) =>
      apiFactory?.call(session) ??
      ApiConfig.createDio(
        BaseOptions(
          baseUrl: ApiConfig.baseUrl,
          connectTimeout: const Duration(seconds: 5),
          receiveTimeout: const Duration(seconds: 8),
          headers: {'Authorization': 'Bearer $session'},
        ),
      );

  void attach(GoRouter router) {
    if (_router == router) {
      return;
    }
    _router?.routerDelegate.removeListener(_routeChanged);
    _router = router;
    router.routerDelegate.addListener(_routeChanged);
    unawaited(start());
  }

  void _routeChanged() {
    if (_disposed || _pending == null || token.isEmpty) {
      return;
    }
    final configuration = _router?.routerDelegate.currentConfiguration;
    if (configuration == null || configuration.matches.isEmpty) return;
    final path = configuration.last.matchedLocation;
    if (const {
          '/',
          '/session-check',
          '/welcome',
          '/role-selection',
          '/student-welcome',
          '/company-welcome',
          '/company-force-password',
          '/company-onboarding',
        }.contains(path) ||
        path.contains('login') ||
        path.startsWith('/register') ||
        path.startsWith('/company-register')) {
      return;
    }
    final id = _pending!;
    _pending = null;
    unawaited(open(id));
  }

  Future<void> start() async {
    if (_started || !supported) {
      return;
    }
    _started = true;
    try {
      await Firebase.initializeApp().timeout(const Duration(seconds: 12));
      if (_disposed) {
        return;
      }
      FirebaseMessaging.onBackgroundMessage(pushBackgroundHandler);
      await FirebaseMessaging.instance
          .setForegroundNotificationPresentationOptions(
            alert: false,
            badge: false,
            sound: false,
          );
      _subscriptions.add(
        FirebaseMessaging.onMessage.listen(
          (message) => unawaited(_receive(message)),
        ),
      );
      _subscriptions.add(
        FirebaseMessaging.onMessageOpenedApp.listen(_scheduleOpen),
      );
      _subscriptions.add(
        FirebaseMessaging.instance.onTokenRefresh.listen(
          (_) => syncSession(token),
        ),
      );
      ready = true;
      final initial = await FirebaseMessaging.instance.getInitialMessage();
      if (_disposed) {
        return;
      }
      if (initial != null) {
        _scheduleOpen(initial);
      }
      syncSession(token);
    } catch (_) {
      ready = false;
      _started = false;
    }
  }

  void _scheduleOpen(RemoteMessage message) {
    if (message.data['version'] != '1') {
      return;
    }
    final id = message.data['notificationId'];
    if (id == null || id.isEmpty) {
      return;
    }
    _pending = id;
    _routeChanged();
  }

  void syncSession(String session) {
    _tail = _tail
        .then((_) async {
          if (_disposed ||
              !ready ||
              (session.isNotEmpty && session == _blockedSession)) {
            return;
          }
          if (_boundSession.isNotEmpty && _boundSession != session) {
            await unregister(_boundSession);
            _opened.clear();
            _received.clear();
          }
          _boundSession = session;
          if (session.isEmpty) _blockedSession = '';
          if (session.isEmpty || token != session) {
            return;
          }
          _syncFailed = false;
          final preference = await enabled(session);
          final permissions = await FirebaseMessaging.instance
              .getNotificationSettings();
          if (permissions.authorizationStatus !=
                  AuthorizationStatus.authorized &&
              permissions.authorizationStatus !=
                  AuthorizationStatus.provisional) {
            await unregister(session);
            return;
          }
          if (defaultTargetPlatform == TargetPlatform.iOS &&
              await FirebaseMessaging.instance.getAPNSToken() == null) {
            return;
          }
          final fcmToken = await FirebaseMessaging.instance.getToken();
          if (fcmToken == null ||
              token != session ||
              _disposed ||
              _blockedSession == session) {
            return;
          }
          final api = _api(session);
          try {
            await api.put(
              'notifications/devices/${await installationId()}',
              data: {
                'token': fcmToken,
                'platform': defaultTargetPlatform == TargetPlatform.iOS
                    ? 'ios'
                    : 'android',
                'enabled': preference,
              },
            );
          } finally {
            api.close();
          }
          _routeChanged();
        })
        .catchError((Object _) {
          _syncFailed = true;
        });
  }

  Future<String> installationId() async {
    final prefs = await SharedPreferences.getInstance();
    final saved = prefs.getString('push_installation_id');
    if (saved != null) {
      return saved;
    }
    final bytes = List.generate(16, (_) => Random.secure().nextInt(256));
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    final h = bytes.map((n) => n.toRadixString(16).padLeft(2, '0')).join();
    final id =
        '${h.substring(0, 8)}-${h.substring(8, 12)}-${h.substring(12, 16)}-${h.substring(16, 20)}-${h.substring(20)}';
    await prefs.setString('push_installation_id', id);
    return id;
  }

  Future<bool> enabled(String session) async =>
      (await SharedPreferences.getInstance()).getBool(
        'push_enabled_${pushOwner(session)}',
      ) ??
      false;

  Future<void> setEnabled(bool value) async {
    final ownerSession = token;
    if (ownerSession.isEmpty || pushOwner(ownerSession) == null) {
      throw StateError('Inicia sesión para activar tus avisos.');
    }
    if (value) {
      await start();
      if (!ready) {
        throw StateError(
          'Las notificaciones aún no están disponibles en este dispositivo.',
        );
      }
      final result = await FirebaseMessaging.instance.requestPermission();
      if (result.authorizationStatus != AuthorizationStatus.authorized &&
          result.authorizationStatus != AuthorizationStatus.provisional) {
        throw StateError(
          'Permite las notificaciones de UAM Connect en los ajustes del teléfono.',
        );
      }
    }
    if (token != ownerSession || _disposed) {
      return;
    }
    await (await SharedPreferences.getInstance()).setBool(
      'push_enabled_${pushOwner(ownerSession)}',
      value,
    );
    if (value) {
      _blockedSession = '';
      syncSession(ownerSession);
      await _tail;
      if (_syncFailed && token == ownerSession) {
        throw StateError(
          'No pudimos registrar el dispositivo. Volveremos a intentarlo al abrir la app.',
        );
      }
    } else {
      await detachSession(ownerSession);
    }
  }

  Future<void> detachSession(String session) async {
    if (!supported || session.isEmpty) return;
    _blockedSession = session;
    try {
      await _tail.timeout(const Duration(seconds: 15));
    } catch (_) {}
    await unregister(session);
  }

  Future<void> unregister(String session) async {
    if (!supported || session.isEmpty) {
      return;
    }
    final prefs = await SharedPreferences.getInstance();
    final id = prefs.getString('push_installation_id');
    if (id == null) {
      return;
    }
    final api = _api(session);
    try {
      await api
          .delete('notifications/devices/$id')
          .timeout(const Duration(seconds: 4));
    } catch (_) {
      // Revoca también el registro FCM si la desvinculación API no está disponible.
      try {
        if (ready) {
          await FirebaseMessaging.instance.deleteToken().timeout(
            const Duration(seconds: 3),
          );
        }
      } catch (_) {}
    } finally {
      api.close(force: true);
    }
  }

  void refreshInbox() {
    if (sessionRoleFromToken(token) == 'COMPANY') {
      ref.invalidate(companyNotificationsProvider);
    } else {
      ref.invalidate(studentNotificationsProvider);
    }
  }

  Future<void> _receive(RemoteMessage message) async {
    if (message.data['version'] != '1' || token.isEmpty) {
      return;
    }
    final id = message.data['notificationId'];
    if (_received.length > 256) {
      _received.clear();
    }
    if (id == null || !_received.add('$token:$id')) {
      return;
    }
    final ownerSession = token;
    final api = _api(ownerSession);
    try {
      await api.get('notifications/${Uri.encodeComponent(id)}');
      if (token != ownerSession || _disposed) {
        return;
      }
      refreshInbox();
      pushMessengerKey.currentState?.showSnackBar(
        SnackBar(
          content: const Text('Tienes una nueva notificación en UAM Connect.'),
          action: SnackBarAction(
            label: 'Ver',
            onPressed: () => unawaited(open(id)),
          ),
        ),
      );
    } catch (_) {
    } finally {
      api.close();
    }
  }

  Future<void> open(String id, {GoRouter? router}) async {
    final navigation = router ?? _router;
    if (navigation == null) {
      return;
    }
    final session = token;
    if (session.isEmpty) {
      _pending = id;
      return;
    }
    final key = '$session:$id';
    if (!_opened.add(key)) {
      return;
    }
    final api = _api(session);
    final company = sessionRoleFromToken(session) == 'COMPANY';
    final inbox = company ? '/company-notifications' : '/student-notifications';
    try {
      final response = await api.get(
        'notifications/${Uri.encodeComponent(id)}',
      );
      if (_disposed || token != session) {
        _opened.remove(key);
        return;
      }
      final notice = Map<String, dynamic>.from(response.data['data'] as Map);
      final metadata = Map<String, dynamic>.from(
        notice['metadata'] as Map? ?? {},
      );
      if (notice['isRead'] != true) {
        await api.patch('notifications/${Uri.encodeComponent(id)}/read');
      }
      if (_disposed || token != session) {
        _opened.remove(key);
        return;
      }
      refreshInbox();
      if (!company &&
          notice['type'] == 'APPLICATION_STATUS' &&
          metadata['applicationId'] is String) {
        navigation.push(
          '/student-application-detail/${Uri.encodeComponent(metadata['applicationId'] as String)}',
        );
      } else if (company &&
          notice['type'] == 'VACANCY_STATUS' &&
          ['OPEN', 'REJECTED'].contains(metadata['status'])) {
        navigation.push(
          '/company-review-outcome',
          extra: {
            'approved': metadata['status'] == 'OPEN',
            'message': notice['message'],
          },
        );
      } else if (company && notice['type'] == 'NEW_APPLICANT') {
        final jobs = await ref.read(companyJobsProvider.future);
        if (_disposed || token != session) {
          return;
        }
        final job = jobs
            .where((job) => job.id == metadata['jobId'])
            .firstOrNull;
        if (job == null) {
          navigation.go(inbox);
        } else {
          navigation.push('/company-applicants', extra: job);
        }
      } else {
        navigation.go(inbox);
      }
    } catch (error) {
      _opened.remove(key);
      if (!_disposed && token == session) {
        if (error is DioException && error.response?.statusCode == 401) {
          _pending = id;
          await ref.read(sessionProvider.notifier).logoutIfToken(session);
        } else {
          navigation.go(inbox);
        }
      }
    } finally {
      api.close();
      Future<void>.delayed(
        const Duration(seconds: 2),
        () => _opened.remove(key),
      );
    }
  }

  void dispose() {
    _disposed = true;
    _router?.routerDelegate.removeListener(_routeChanged);
    for (final subscription in _subscriptions) {
      unawaited(subscription.cancel());
    }
  }
}

class PushSettingsTile extends ConsumerStatefulWidget {
  const PushSettingsTile({super.key});
  @override
  ConsumerState<PushSettingsTile> createState() => _PushSettingsTileState();
}

class _PushSettingsTileState extends ConsumerState<PushSettingsTile> {
  bool _busy = false;
  @override
  Widget build(BuildContext context) {
    final service = ref.watch(pushServiceProvider);
    final session = ref.watch(sessionProvider).asData?.value ?? '';
    return FutureBuilder<bool>(
      future: service.enabled(session),
      builder: (context, state) => SwitchListTile.adaptive(
        title: const Text('Notificaciones en este dispositivo'),
        subtitle: Text(
          service.supported
              ? 'Recibe avisos sobre postulaciones y vacantes en tu teléfono.'
              : 'Los avisos en este dispositivo estarán disponibles cuando se habilite el servicio.',
        ),
        value: state.data ?? false,
        onChanged: _busy || !service.supported
            ? null
            : (value) async {
                if (value) {
                  final accepted = await showDialog<bool>(
                    context: context,
                    builder: (context) => AlertDialog(
                      title: const Text('Activa tus avisos'),
                      content: Text(
                        sessionRoleFromToken(session) == 'COMPANY'
                            ? 'Te avisaremos cuando recibas postulaciones y cuando coordinación revise tus vacantes.'
                            : 'Te avisaremos cuando cambie el estado de tus postulaciones.',
                      ),
                      actions: [
                        TextButton(
                          onPressed: () => Navigator.pop(context, false),
                          child: const Text('Ahora no'),
                        ),
                        FilledButton(
                          onPressed: () => Navigator.pop(context, true),
                          child: const Text('Continuar'),
                        ),
                      ],
                    ),
                  );
                  if (accepted != true || !mounted) {
                    return;
                  }
                }
                setState(() => _busy = true);
                try {
                  await service.setEnabled(value);
                } catch (e) {
                  if (context.mounted) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      SnackBar(
                        content: Text(
                          e.toString().replaceFirst('Bad state: ', ''),
                        ),
                      ),
                    );
                  }
                } finally {
                  if (mounted) {
                    setState(() => _busy = false);
                  }
                }
              },
      ),
    );
  }
}
