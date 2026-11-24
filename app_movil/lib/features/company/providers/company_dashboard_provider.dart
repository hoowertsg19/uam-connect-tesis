/// Datos del dashboard y paginación de candidatos por sesión.
library;

import 'package:bolsa_trabajo_uam/core/config/api_config.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/features/company/data/company_dashboard_model.dart';
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:http_parser/http_parser.dart';

export 'package:bolsa_trabajo_uam/core/providers/session_provider.dart'
    show sessionProvider, SessionNotifier;

final _dio = ApiConfig.createDio(
  BaseOptions(
    baseUrl: ApiConfig.baseUrl,
    connectTimeout: const Duration(seconds: 10),
    receiveTimeout: const Duration(seconds: 15),
  ),
);

final companyDashboardHttpProvider = Provider<Dio>((ref) => _dio);

class CompanyDashboardRateLimit implements Exception {
  const CompanyDashboardRateLimit(this.retryAt);

  final DateTime? retryAt;

  bool get waiting => retryAt?.isAfter(DateTime.now()) ?? false;

  @override
  String toString() =>
      'Hay demasiadas solicitudes. Espera un momento antes de reintentar.';
}

DateTime? _retryAt(String? header) {
  final value = header?.trim();
  if (value == null || value.isEmpty) return null;
  final seconds = int.tryParse(value);
  if (seconds != null) {
    if (seconds < 0 || seconds > 31536000) return null;
    return DateTime.now().add(Duration(seconds: seconds));
  }
  try {
    return parseHttpDate(value);
  } on FormatException {
    return null;
  }
}

class CompanyDashboardNotifier extends AsyncNotifier<CompanyDashboardData> {
  final _inFlight = <(String, int?, String?), Future<CompanyDashboardData>>{};
  ({String token, CompanyDashboardRateLimit error})? _rateLimit;
  int _generation = 0;

  @override
  Future<CompanyDashboardData> build() async {
    final token = await ref.watch(sessionProvider.future);
    return _fetchDashboard(token);
  }

  Future<void> refresh() async {
    final token = ref.read(sessionProvider).asData?.value ?? '';
    final limited = _rateLimit;
    if (limited?.token == token && limited?.error.waiting == true) return;
    final generation = ++_generation;
    state = const AsyncLoading();
    final result = await AsyncValue.guard(() => _fetchDashboard(token));
    if (_isCurrent(token, generation)) state = result;
  }

  Future<void> loadCandidatePage(int page, {String? status}) async {
    final token = ref.read(sessionProvider).asData?.value ?? '';
    final generation = ++_generation;
    final result = await _fetchDashboard(token, page: page, status: status);
    if (_isCurrent(token, generation)) state = AsyncData(result);
  }

  bool _isCurrent(String token, int generation) =>
      ref.mounted &&
      ref.read(sessionProvider).asData?.value == token &&
      generation == _generation;

  Future<CompanyDashboardData> _fetchDashboard(
    String token, {
    int? page,
    String? status,
  }) async {
    if (token.isEmpty) throw StateError('Inicia sesión para ver el dashboard.');
    final limited = _rateLimit;
    if (limited?.token == token && limited?.error.waiting == true) {
      throw limited!.error;
    }
    final key = (token, page ?? 1, status);
    return _inFlight.putIfAbsent(
      key,
      () => _request(token, page, status).whenComplete(() {
        _inFlight.remove(key);
      }),
    );
  }

  Future<CompanyDashboardData> _request(
    String token,
    int? page,
    String? status,
  ) async {
    try {
      final response = await ref
          .read(companyDashboardHttpProvider)
          .get(
            'company/dashboard',
            queryParameters: {
              'candidatesPage': ?page,
              'candidateStatus': ?status,
            },
            options: Options(headers: {'Authorization': 'Bearer $token'}),
          );
      if (response.data['success'] == true) {
        return CompanyDashboardData.fromJson(
          Map<String, dynamic>.from(response.data['data'] as Map),
        );
      }
      throw StateError('No pudimos cargar el dashboard.');
    } on DioException catch (error) {
      if (error.response?.statusCode == 429) {
        final limited = CompanyDashboardRateLimit(
          _retryAt(error.response?.headers.value('retry-after')),
        );
        if (ref.mounted && ref.read(sessionProvider).asData?.value == token) {
          _rateLimit = (token: token, error: limited);
        }
        throw limited;
      }
      throw StateError(
        'No pudimos cargar el dashboard. Comprueba tu conexión.',
      );
    }
  }
}

final companyDashboardProvider =
    AsyncNotifierProvider<CompanyDashboardNotifier, CompanyDashboardData>(
      CompanyDashboardNotifier.new,
      retry: (count, error) => error is CompanyDashboardRateLimit
          ? null
          : ProviderContainer.defaultRetry(count, error),
    );
