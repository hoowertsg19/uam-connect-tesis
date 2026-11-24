import 'core/services/profile_photo_picker.dart';
import 'core/services/push_notifications.dart';
import 'dart:async';
import 'core/services/session_signals.dart';
import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:bolsa_trabajo_uam/core/router.dart';
import 'package:bolsa_trabajo_uam/core/theme.dart';
import 'core/web_navigation_stub.dart'
    if (dart.library.js_interop) 'core/web_navigation_web.dart';

import 'package:bolsa_trabajo_uam/core/providers/startup_provider.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  configureWebNavigation();
  unawaited(ProfilePhotoPicker.instance.recoverAtStartup());
  runApp(const ProviderScope(child: MyApp()));
}

class MyApp extends ConsumerStatefulWidget {
  const MyApp({super.key});

  @override
  ConsumerState<MyApp> createState() => _MyAppState();
}

class _MyAppState extends ConsumerState<MyApp> with WidgetsBindingObserver {
  StreamSubscription<void>? _sessionSignals;
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _sessionSignals = ref.read(sessionSignalsProvider).changes.listen((_) {
      if (mounted) {
        unawaited(
          ref
              .read(sessionProvider.notifier)
              .synchronizeFromStorage(revalidateUnchanged: true),
        );
      }
    });
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _sessionSignals?.cancel();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    // Web ya revalida al volver visible mediante SessionSignals.
    if (kIsWeb) return;
    if (state == AppLifecycleState.resumed &&
        (ref.read(sessionProvider).asData?.value.isNotEmpty ?? false)) {
      ref.read(sessionProvider.notifier).revalidate();
      ref
          .read(pushServiceProvider)
          .syncSession(ref.read(sessionProvider).asData?.value ?? '');
    }
  }

  @override
  Widget build(BuildContext context) {
    // La composición observa la sesión: evita el ciclo sesión → push → sesión.
    ref.listen(sessionProvider, (_, next) {
      if (next.hasValue) {
        ref.read(pushServiceProvider).syncSession(next.value ?? '');
      }
    });
    final startup = ref.watch(startupProvider);
    if (startup.hasError) {
      return const MaterialApp(
        home: Scaffold(
          body: SafeArea(
            child: Center(
              child: Padding(
                padding: EdgeInsets.all(24),
                child: Text(
                  'No se puede iniciar: falta una dirección HTTPS válida del servicio. Contacta al administrador.',
                  textAlign: TextAlign.center,
                ),
              ),
            ),
          ),
        ),
      );
    }

    // routerProvider construye el GoRouter la primera vez y lo memoiza.
    // Al cambiar sessionProvider (login/logout), RouterNotifier notifica
    // al GoRouter para que re-evalúe la redirección.
    final router = ref.watch(routerProvider);
    ref.watch(pushServiceProvider).attach(router);

    return ScreenUtilInit(
      designSize: const Size(375, 812),
      minTextAdapt: true,
      splitScreenMode: true,
      enableScaleWH: () => !kIsWeb || ScreenUtil().screenWidth < 600,
      enableScaleText: () => !kIsWeb || ScreenUtil().screenWidth < 600,
      builder: (context, child) {
        final session = ref.watch(sessionProvider);
        final account = sessionAccountIdFromToken(session.asData?.value ?? '');
        return MaterialApp.router(
          key: ValueKey(account),
          scaffoldMessengerKey: pushMessengerKey,
          title: 'Bolsa de Trabajo UAM',
          theme: AppTheme.lightTheme,
          routerConfig: router,
          debugShowCheckedModeBanner: false,
        );
      },
    );
  }
}
