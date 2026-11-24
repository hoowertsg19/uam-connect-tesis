import 'package:flutter_web_plugins/url_strategy.dart';
import 'package:go_router/go_router.dart';
import 'package:web/web.dart' as web;
import 'web_route_policy.dart';

void configureWebNavigation() {
  GoRouter.optionURLReflectsImperativeAPIs = true;
  if (const bool.fromEnvironment('UAM_PATH_URLS') &&
      Uri.tryParse(web.document.baseURI)?.path == '/app/') {
    final hash = web.window.location.hash;
    if (web.window.location.pathname == '/app/' && hash.startsWith('#/')) {
      final legacy = safeReturnLocation(hash.substring(1));
      if (legacy != null) {
        web.window.history.replaceState(null, '', '/app$legacy');
      }
    }
    usePathUrlStrategy();
  }
}
