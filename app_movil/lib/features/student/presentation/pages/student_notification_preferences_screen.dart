import '../widgets/student_detail_content.dart';
import '../../../../core/services/push_notifications.dart';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/config/api_config.dart';
import '../../../../core/providers/session_provider.dart';
import '../../../../core/theme.dart';
import '../../../../core/navigation_back.dart';
import '../../../../core/widgets/institutional_surface.dart';
import '../../../../core/widgets/content_skeleton.dart';
import '../../../../core/services/auth_error_handler.dart';

final participantPreferencesDioProvider = Provider<Dio>((ref) {
  final dio = ApiConfig.createDio(
    BaseOptions(
      baseUrl: ApiConfig.baseUrl,
      connectTimeout: const Duration(seconds: 12),
      receiveTimeout: const Duration(seconds: 20),
    ),
  );
  ref.onDispose(() => dio.close());
  return dio;
});

class ParticipantNotificationPreferences
    extends AsyncNotifier<Map<String, bool>> {
  @override
  Future<Map<String, bool>> build() async {
    final token = await ref.watch(sessionProvider.future);
    if (token.isEmpty) {
      throw StateError('Inicia sesión para elegir tus avisos.');
    }
    try {
      final response = await ref
          .watch(participantPreferencesDioProvider)
          .get(
            'notifications/preferences',
            options: Options(headers: {'Authorization': 'Bearer $token'}),
          );
      return Map<String, bool>.from(response.data['data'] as Map);
    } catch (error) {
      if (ref.mounted) await logoutOnUnauthorized(ref, error);
      rethrow;
    }
  }

  Future<void> save(String key, bool value) async {
    final previous = state.requireValue;
    final token = ref.read(sessionProvider).asData?.value ?? '';
    state = AsyncData({...previous, key: value});
    try {
      final response = await ref
          .read(participantPreferencesDioProvider)
          .patch(
            'notifications/preferences',
            data: {key: value},
            options: Options(headers: {'Authorization': 'Bearer $token'}),
          );
      if (ref.mounted && ref.read(sessionProvider).asData?.value == token) {
        state = AsyncData(Map<String, bool>.from(response.data['data'] as Map));
      }
    } catch (error) {
      if (ref.mounted && ref.read(sessionProvider).asData?.value == token) {
        state = AsyncData(previous);
        await logoutOnUnauthorized(ref, error);
      }
      rethrow;
    }
  }
}

final participantNotificationPreferencesProvider =
    AsyncNotifierProvider<
      ParticipantNotificationPreferences,
      Map<String, bool>
    >(ParticipantNotificationPreferences.new);

class StudentNotificationPreferencesScreen extends ConsumerStatefulWidget {
  const StudentNotificationPreferencesScreen({super.key});
  @override
  ConsumerState<StudentNotificationPreferencesScreen> createState() =>
      _StudentNotificationPreferencesScreenState();
}

class _StudentNotificationPreferencesScreenState
    extends ConsumerState<StudentNotificationPreferencesScreen> {
  bool _saving = false;
  Future<void> _save(String key, bool value) async {
    if (_saving) return;
    final owner = ref.read(sessionProvider).asData?.value;
    setState(() => _saving = true);
    try {
      await ref
          .read(participantNotificationPreferencesProvider.notifier)
          .save(key, value);
      if (mounted && ref.read(sessionProvider).asData?.value == owner) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              value
                  ? 'Recibirás este tipo de aviso a partir de ahora.'
                  : 'Dejarás de recibir este tipo de aviso. Tu historial se conserva.',
            ),
          ),
        );
      }
    } catch (_) {
      if (mounted && ref.read(sessionProvider).asData?.value == owner) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'No pudimos aplicar el cambio. Conservamos tu preferencia anterior.',
            ),
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: AppColors.background,
    appBar: AppBar(
      title: const FittedBox(fit: BoxFit.scaleDown, child: Text('Tus avisos')),
      leading: BackButton(
        onPressed: () => context.popOrGo('/student-settings'),
      ),
    ),
    body: StudentDetailContent(
      maxWidth: 800,
      child: SectionBackdrop(
        figure: SectionFigure.settings,
        child: ref
            .watch(participantNotificationPreferencesProvider)
            .when(
              loading: () => const ContentSkeleton(layout: SkeletonLayout.form),
              error: (_, _) => Center(
                child: TextButton(
                  onPressed: () => ref.invalidate(
                    participantNotificationPreferencesProvider,
                  ),
                  child: const Text('Reintentar cargar preferencias'),
                ),
              ),
              data: (prefs) => ListView(
                padding: const EdgeInsets.all(20),
                children: [
                  const PushSettingsTile(),
                  Text('Elige cómo enterarte', style: AppTextStyles.heading2),
                  const SizedBox(height: 8),
                  const Text(
                    'Estos cambios se aplican a los próximos avisos de tus postulaciones.',
                  ),
                  const SizedBox(height: 20),
                  Card(
                    elevation: 0,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(18),
                    ),
                    child: Column(
                      children: [
                        SwitchListTile.adaptive(
                          title: const Text('Avisos en la app'),
                          subtitle: const Text(
                            'Cambios de estado en tu buzón de notificaciones.',
                          ),
                          value: prefs['applicationUpdates'] ?? true,
                          onChanged: _saving
                              ? null
                              : (value) => _save('applicationUpdates', value),
                        ),
                        const Divider(height: 1),
                        SwitchListTile.adaptive(
                          title: const Text('Seguimiento por correo'),
                          subtitle: const Text(
                            'Recibir también los cambios de tus postulaciones por correo.',
                          ),
                          value: prefs['applicationEmail'] ?? true,
                          onChanged: _saving
                              ? null
                              : (value) => _save('applicationEmail', value),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 20),
                  const Text(
                    'Los mensajes de seguridad y recuperación de acceso permanecen activos para proteger tu cuenta.',
                  ),
                ],
              ),
            ),
      ),
    ),
  );
}
