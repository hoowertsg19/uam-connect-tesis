import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:bolsa_trabajo_uam/core/config/api_config.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/core/services/auth_error_handler.dart';
import '../data/student_recommendation_model.dart';

class CatalogRepository {
  final Dio _dio = ApiConfig.createDio(
    BaseOptions(
      baseUrl: ApiConfig.baseUrl,
      connectTimeout: const Duration(seconds: 12),
      receiveTimeout: const Duration(seconds: 25),
    ),
  );
  Future<Map<String, dynamic>> fetch(
    String token,
    Map<String, String> query,
  ) async {
    final response = await _dio.get(
      'participants/jobs/catalog',
      queryParameters: query,
      options: Options(headers: {'Authorization': 'Bearer $token'}),
    );
    final body = Map<String, dynamic>.from(response.data as Map);
    if (body['success'] != true || body['data'] is! Map) {
      throw Exception('El servidor no devolvió un catálogo válido.');
    }
    return Map<String, dynamic>.from(body['data'] as Map);
  }

  Future<StudentRecommendedJob?> detail(String token, String id) async {
    try {
      final response = await _dio.get(
        'participants/jobs/$id',
        options: Options(headers: {'Authorization': 'Bearer $token'}),
      );
      return StudentRecommendedJob.fromJson(
        Map<String, dynamic>.from(response.data['data'] as Map),
      );
    } on DioException catch (e) {
      if (e.response?.statusCode == 404) return null;
      rethrow;
    }
  }
}

final catalogRepositoryProvider = Provider<CatalogRepository>(
  (ref) => CatalogRepository(),
);

class CatalogPage {
  const CatalogPage({
    this.query = const {},
    this.jobs = const [],
    this.total = 0,
    this.page = 0,
    this.totalPages = 0,
    this.loading = false,
    this.failedNextPage = false,
    this.error,
    this.sectors = const [],
    this.careers = const [],
    this.major = '',
    this.hasProfile = false,
    this.unavailable = const {},
  });
  final Map<String, String> query;
  final List<StudentRecommendedJob> jobs;
  final int total, page, totalPages;
  final bool loading, failedNextPage;
  final String? error;
  final List<String> sectors, careers;
  final String major;
  final bool hasProfile;
  final Set<String> unavailable;
  CatalogPage busy(Map<String, String> q, bool append) => CatalogPage(
    query: q,
    jobs: append ? jobs : const [],
    total: total,
    page: append ? page : 0,
    totalPages: totalPages,
    loading: true,
    sectors: sectors,
    careers: careers,
    major: major,
    hasProfile: hasProfile,
    unavailable: unavailable,
  );
  CatalogPage failed(String message, bool append) => CatalogPage(
    failedNextPage: append,
    query: query,
    jobs: jobs,
    total: total,
    page: page,
    totalPages: totalPages,
    error: message,
    sectors: sectors,
    careers: careers,
    major: major,
    hasProfile: hasProfile,
    unavailable: unavailable,
  );
}

class CatalogState {
  const CatalogState({this.views = const {}});
  final Map<String, CatalogPage> views;
}

class JobCatalogController extends Notifier<CatalogState> {
  final scrollOffsets = <String, double>{};
  int _epoch = 0;
  final _requests = <String, int>{};
  @override
  CatalogState build() {
    ref.watch(sessionProvider);
    _epoch++;
    _requests.clear();
    scrollOffsets.clear();
    return const CatalogState();
  }

  void _put(String view, CatalogPage page) {
    state = CatalogState(views: {...state.views, view: page});
  }

  Future<StudentRecommendedJob?> fetchDetail(String id) async {
    final epoch = _epoch;
    final token = ref.read(sessionProvider).asData?.value ?? '';
    try {
      final job = await ref.read(catalogRepositoryProvider).detail(token, id);
      if (!ref.mounted ||
          epoch != _epoch ||
          ref.read(sessionProvider).asData?.value != token) {
        throw StateError('La sesión cambió durante la consulta.');
      }
      return job;
    } catch (e) {
      if (ref.mounted && ref.read(sessionProvider).asData?.value == token) {
        await logoutOnUnauthorized(ref, e);
      }
      rethrow;
    }
  }

  Future<void> load(
    String view, {
    Map<String, String>? query,
    bool append = false,
    bool replaceQuery = false,
  }) async {
    final old = state.views[view] ?? const CatalogPage();
    if (append && (old.loading || old.page >= old.totalPages)) return;
    final token = ref.read(sessionProvider).asData?.value ?? '';
    if (token.isEmpty) return;
    final epoch = _epoch;
    final request = (_requests[view] ?? 0) + 1;
    _requests[view] = request;
    final q = {if (!replaceQuery) ...old.query, ...?query};
    q.removeWhere((k, v) => v.isEmpty);
    final refreshing = !append && query == null && old.jobs.isNotEmpty;
    final page = append
        ? old.page + 1
        : refreshing
        ? old.page
        : 1;
    _put(view, old.busy(q, append || refreshing));
    try {
      final responses = await Future.wait(
        List.generate(
          refreshing ? old.page : 1,
          (index) => ref.read(catalogRepositoryProvider).fetch(token, {
            'view': view,
            ...q,
            'page': '${refreshing ? index + 1 : page}',
            'limit': '20',
          }),
        ),
      );
      if (!ref.mounted || epoch != _epoch || _requests[view] != request) return;
      final data = responses.last;
      final rows = responses
          .expand(
            (data) => (data['jobs'] as List).map(
              (j) => Map<String, dynamic>.from(j as Map),
            ),
          )
          .toList();
      final parsed = rows.map(StudentRecommendedJob.fromJson).toList();
      final pagination = Map<String, dynamic>.from(data['pagination'] as Map);
      final filters = Map<String, dynamic>.from(data['filters'] as Map);
      final profile = Map<String, dynamic>.from(data['profile'] as Map? ?? {});
      final jobs = <String, StudentRecommendedJob>{
        if (append)
          for (final j in old.jobs) j.id: j,
        for (final j in parsed) j.id: j,
      };
      _put(
        view,
        CatalogPage(
          query: q,
          jobs: jobs.values.toList(),
          total: pagination['total'] as int,
          page: page,
          totalPages: pagination['totalPages'] as int,
          sectors: List<String>.from(filters['sectors'] as List),
          careers: List<String>.from(filters['careers'] as List),
          major: profile['major'] as String? ?? '',
          hasProfile: profile['hasRecommendationData'] == true,
          unavailable: {
            if (append) ...old.unavailable,
            for (final j in rows)
              if (j['unavailable'] == true) j['id'] as String,
          },
        ),
      );
    } catch (e) {
      if (!ref.mounted || epoch != _epoch || _requests[view] != request) return;
      await logoutOnUnauthorized(ref, e);
      if (ref.mounted && epoch == _epoch) {
        _put(
          view,
          state.views[view]!.failed(
            authAwareMessage(
              e,
              fallback: 'No se pudieron cargar las vacantes.',
            ),
            append,
          ),
        );
      }
    }
  }
}

final jobCatalogProvider = NotifierProvider<JobCatalogController, CatalogState>(
  JobCatalogController.new,
);
