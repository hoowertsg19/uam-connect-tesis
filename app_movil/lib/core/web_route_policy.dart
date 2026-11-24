import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'constants/company_sector_links.dart';
import 'constants/institutional_careers.dart';
import 'widgets/department_location_field.dart';

final _uuid = RegExp(r'^[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$');
bool isRouteId(String value) => _uuid.hasMatch(value);
bool isProjectRouteId(String value) =>
    RegExp(r'^c[a-z0-9]{24}$').hasMatch(value);

const _recoverableCompany = {
  '/company-dashboard',
  '/company-vacancies',
  '/company-profile',
  '/company-gallery',
  '/company-notifications',
  '/company-settings',
  '/company-security-verify',
  '/company-reports',
  '/create-vacancy',
};
const _recoverableParticipant = {
  '/student-dashboard',
  '/student-notifications',
  '/student-settings',
  '/student-preferences',
  '/student-notification-preferences',
  '/student-account',
  '/student-account-security',
  '/student-help',
  '/student-profile-edit',
  '/student-profile-completion',
  '/student-skills',
  '/student-profile-experience-projects',
  '/student-profile-experience-projects/new',
  '/student-job-compare',
};
const _participantDetail = {
  'student-job-detail',
  'student-company',
  'student-application-detail',
};

String? recoverableRole(String path) {
  if (_recoverableCompany.contains(path)) return 'COMPANY';
  if (_recoverableParticipant.contains(path)) return 'STUDENT';
  final s = Uri.tryParse(path)?.pathSegments ?? const <String>[];
  if (s.length == 2 && s[0] == 'company-notifications' && isRouteId(s[1])) {
    return 'COMPANY';
  }
  if (s.length == 2 && _participantDetail.contains(s[0]) && isRouteId(s[1])) {
    return 'STUDENT';
  }
  if (s.length == 3 &&
      s[0] == 'student-profile-experience-projects' &&
      isProjectRouteId(s[1]) &&
      s[2] == 'edit') {
    return 'STUDENT';
  }
  if (s.length >= 3 && s[0] == 'company-vacancies' && isRouteId(s[1])) {
    if (s.length == 3 &&
        const {'applicants', 'compare', 'edit', 'preview'}.contains(s[2])) {
      return 'COMPANY';
    }
    if (s.length == 4 && s[2] == 'applicants' && isRouteId(s[3])) {
      return 'COMPANY';
    }
  }
  return null;
}

bool routeRoleMatches(String requiredRole, String? actual) =>
    requiredRole == actual || requiredRole == 'STUDENT' && actual == 'ALUMNI';

List<String> comparisonIds(String? raw) {
  final ids = raw?.split(',') ?? const <String>[];
  return ids.length == 2 && ids[0] != ids[1] && ids.every(isRouteId)
      ? ids
      : const [];
}

const _views = {'explore', 'recommended', 'saved'};
const _urlToApi = {
  'type': 'opportunityType',
  'published': 'publishedWithinDays',
};

/// Solo clasificaciones públicas. La búsqueda libre permanece en memoria.
Map<String, String> shareableCatalogFilters(
  String view,
  Map<String, String> query,
) {
  final sorts = {
    'recent',
    'closing',
    if (view == 'recommended') 'relevance',
    if (view == 'saved') 'saved',
  };
  final defaults = view == 'recommended'
      ? 'relevance'
      : view == 'saved'
      ? 'saved'
      : 'recent';
  final allowed = <String, Iterable<String>>{
    'opportunityType': const {'VACANCY', 'INTERNSHIP'},
    'modality': const {'ON_SITE', 'REMOTE', 'HYBRID'},
    'location': nicaraguaDepartments,
    'career': institutionalFacultyMajors.values.expand((v) => v),
    'sector': companySectorLinkLabels,
    'publishedWithinDays': const {'1', '7', '30'},
    'acceptingOnly': {view == 'saved' ? 'true' : 'false'},
    'sort': sorts.where((value) => value != defaults),
  };
  return {
    for (final entry in allowed.entries)
      if (entry.value.contains(query[entry.key])) entry.key: query[entry.key]!,
  };
}

Uri participantLocation(
  int tab, {
  String view = 'explore',
  Map<String, String> filters = const {},
}) {
  final checkedView = _views.contains(view) ? view : 'explore';
  final query = switch (tab) {
    1 => <String, String>{
      'tab': 'vacancies',
      'view': checkedView,
      for (final e in shareableCatalogFilters(checkedView, filters).entries)
        (e.key == 'opportunityType'
                ? 'type'
                : e.key == 'publishedWithinDays'
                ? 'published'
                : e.key):
            e.value,
    },
    2 => {'tab': 'apps'},
    3 => {'tab': 'profile'},
    _ => <String, String>{},
  };
  return Uri(
    path: '/student-dashboard',
    queryParameters: query.isEmpty ? null : query,
  );
}

Map<String, String> catalogFiltersFromUri(Uri uri) {
  final q = _singleValues(uri);
  return shareableCatalogFilters(q['view'] ?? 'explore', {
    for (final e in q.entries) (_urlToApi[e.key] ?? e.key): e.value,
  });
}

Map<String, String> _singleValues(Uri uri) => {
  for (final e in uri.queryParametersAll.entries)
    if (e.value.length == 1) e.key: e.value.single,
};

/// Quita consultas no admitidas antes de restaurar destinos o filtros.
int reportPageFromUri(Uri uri) {
  final raw = _singleValues(uri)['page'] ?? '1';
  if (!RegExp(r'^\d{1,7}$').hasMatch(raw)) return 1;
  final page = int.tryParse(raw) ?? 1;
  return page >= 1 && page <= 1000000 ? page : 1;
}

Uri canonicalWebLocation(Uri uri) {
  final path = uri.path;
  if (!RegExp(r'^/[a-zA-Z0-9_/-]*$').hasMatch(path) || path.startsWith('//')) {
    return Uri(path: '/route-not-found');
  }
  final q = _singleValues(uri);
  if (path == '/company-reports') {
    final page = reportPageFromUri(uri);
    return Uri(
      path: path,
      queryParameters: page > 1 ? {'page': '$page'} : null,
    );
  }
  if (path == '/student-dashboard') {
    return participantLocation(
      switch (q['tab']) {
        'vacancies' => 1,
        'apps' => 2,
        'profile' => 3,
        _ => 0,
      },
      view: q['view'] ?? 'explore',
      filters: catalogFiltersFromUri(uri),
    );
  }
  if (path == '/student-job-compare' ||
      path.endsWith('/compare') && recoverableRole(path) == 'COMPANY') {
    final ids = comparisonIds(q['ids']);
    return Uri(
      path: path,
      queryParameters: ids.isEmpty ? null : {'ids': ids.join(',')},
    );
  }
  return Uri(path: path);
}

Uri? safeReturnLocation(String raw) {
  if (raw.length > 1200 ||
      !raw.startsWith('/') ||
      raw.startsWith('//') ||
      raw.contains(r'\') ||
      raw.contains('#') ||
      RegExp(r'%2f|%5c|%25|%00', caseSensitive: false).hasMatch(raw)) {
    return null;
  }
  try {
    final uri = Uri.parse(raw);
    if (uri.hasAuthority ||
        uri.hasScheme ||
        uri.pathSegments.any((s) => s == '.' || s == '..')) {
      return null;
    }
    final canonical = canonicalWebLocation(uri);
    if (recoverableRole(canonical.path) == null) return null;
    // El destino se conserva solo si toda su consulta es permitida.
    return canonical.queryParameters.length == uri.queryParametersAll.length &&
            uri.queryParametersAll.entries.every(
              (e) =>
                  e.value.length == 1 &&
                  canonical.queryParameters[e.key] == e.value.single,
            )
        ? canonical
        : null;
  } on FormatException {
    return null;
  }
}

/// El destino se consume una vez y nunca sale a URL, almacenamiento o history.
class WebReturnTarget {
  Uri? _target;
  Uri? get target => _target;

  void remember(Uri uri) => _target = safeReturnLocation(uri.toString());
  void clear() => _target = null;
  String? take(String? role) {
    final value = _target;
    clear();
    if (value == null ||
        !routeRoleMatches(recoverableRole(value.path)!, role)) {
      return null;
    }
    return value.toString();
  }
}

final webReturnTargetProvider = Provider<WebReturnTarget>(
  (ref) => WebReturnTarget(),
);

/// GoRouter sigue entregando extra en el documento activo. La copia persistida
/// por el navegador omite todo el objeto, incluso mapas serializables.
class VolatileRouteExtraCodec extends Codec<Object?, Object?> {
  const VolatileRouteExtraCodec();
  @override
  Converter<Object?, Object?> get encoder => const _DiscardExtra();
  @override
  Converter<Object?, Object?> get decoder => const _DiscardExtra();
}

class _DiscardExtra extends Converter<Object?, Object?> {
  const _DiscardExtra();
  @override
  Object? convert(Object? input) => null;
}
