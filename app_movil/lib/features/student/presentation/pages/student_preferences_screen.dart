import '../widgets/student_detail_content.dart';
import 'package:bolsa_trabajo_uam/core/widgets/institutional_surface.dart';
import 'package:bolsa_trabajo_uam/core/theme.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../../core/providers/session_provider.dart';
import '../../../../core/widgets/content_skeleton.dart';
import '../../../../core/widgets/department_location_field.dart';
import '../../data/student_profile_model.dart';
import '../../providers/student_profile_provider.dart';
import '../../providers/student_preferences_provider.dart';
import '../../providers/student_recommendations_provider.dart';
import '../../providers/job_catalog_provider.dart';
import '../../utils/student_preference_options.dart';

class StudentPreferencesScreen extends ConsumerStatefulWidget {
  const StudentPreferencesScreen({super.key});
  @override
  ConsumerState<StudentPreferencesScreen> createState() =>
      _StudentPreferencesScreenState();
}

class _StudentPreferencesScreenState
    extends ConsumerState<StudentPreferencesScreen> {
  StudentProfileData? _original;
  String? _ownerToken;
  Set<String> _tracks = {}, _modalities = {};
  String _department = '', _availability = '';
  bool _busy = false, _allowExit = false, _confirming = false;

  void _seed(StudentProfileData profile) {
    final token = ref.read(sessionProvider).asData?.value;
    if (_original?.userId == profile.userId && _ownerToken == token) return;
    _original = profile;
    _ownerToken = token;
    _tracks = profile.preferredTracks.toSet();
    _modalities = profile.preferredModalities.toSet();
    _department = profile.preferredCity ?? '';
    _availability = profile.availability ?? '';
    _allowExit = false;
  }

  bool _same(Set<String> a, List<String> b) => setEquals(a, b.toSet());
  bool get _dirty =>
      _original != null &&
      (!_same(_tracks, _original!.preferredTracks) ||
          !_same(_modalities, _original!.preferredModalities) ||
          _department != (_original!.preferredCity ?? '') ||
          _availability != (_original!.availability ?? ''));

  Future<void> _leave() async {
    if (_busy || _confirming) return;
    _confirming = true;
    final discard =
        !_dirty ||
        await showDialog<bool>(
              context: context,
              builder: (dialog) => AlertDialog(
                title: const Text('¿Descartar cambios?'),
                content: const Text(
                  'Tus preferencias todavía no se han guardado.',
                ),
                actions: [
                  TextButton(
                    onPressed: () => Navigator.pop(dialog, false),
                    child: const Text('Seguir editando'),
                  ),
                  FilledButton(
                    onPressed: () => Navigator.pop(dialog, true),
                    child: const Text('Descartar'),
                  ),
                ],
              ),
            ) ==
            true;
    _confirming = false;
    if (!discard || !mounted) return;
    setState(() => _allowExit = true);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      if (context.canPop()) {
        context.pop();
      } else {
        context.go('/student-settings');
      }
    });
  }

  Future<void> _save() async {
    if (_busy || !_dirty) return;
    final token = ref.read(sessionProvider).asData?.value;
    if (token == null || token.isEmpty || token != _ownerToken) return;
    setState(() => _busy = true);
    try {
      final updated = await ref
          .read(studentProfileProvider.notifier)
          .updateProfile(
            preferredTracks: _tracks.toList(),
            preferredModalities: _modalities.toList(),
            preferredCity: _department,
            availability: _availability,
          );
      if (!mounted || ref.read(sessionProvider).asData?.value != token) return;
      ref.read(studentPreferencesProvider.notifier).syncFromProfile(updated);
      ref.invalidate(studentRecommendationsProvider);
      ref.invalidate(jobCatalogProvider);
      setState(() => _original = updated);
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(const SnackBar(content: Text('Preferencias guardadas.')));
    } catch (_) {
      if (mounted && ref.read(sessionProvider).asData?.value == token) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'No se pudo guardar. Conservamos tus cambios para que reintentes.',
            ),
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Widget _choices(String label, List<String> options, Set<String> selected) =>
      Card(
        margin: const EdgeInsets.only(bottom: 14),
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(18),
          side: BorderSide(color: AppColors.border),
        ),
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Icon(
                    label == 'Modalidades'
                        ? Icons.laptop_outlined
                        : Icons.interests_outlined,
                    color: AppColors.primary,
                  ),
                  const SizedBox(width: 10),
                  Expanded(child: Text(label, style: AppTextStyles.title)),
                ],
              ),
              const SizedBox(height: 14),
              Wrap(
                spacing: 8,
                runSpacing: 7,
                children: [
                  for (final option in {...options, ...selected})
                    FilterChip(
                      label: Text(option),
                      labelStyle: AppTextStyles.body,
                      selectedColor: AppColors.primarySurface,
                      checkmarkColor: AppColors.primary,
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(11),
                      ),
                      selected: selected.contains(option),
                      onSelected: _busy
                          ? null
                          : (value) => setState(() {
                              if (value) {
                                selected.add(option);
                              } else {
                                selected.remove(option);
                              }
                            }),
                    ),
                ],
              ),
            ],
          ),
        ),
      );

  @override
  Widget build(BuildContext context) {
    final profile = ref.watch(studentProfileProvider);
    if (profile.asData?.value case final StudentProfileData p) _seed(p);
    return PopScope(
      canPop: _allowExit || (!_dirty && !_busy),
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) _leave();
      },
      child: Scaffold(
        appBar: AppBar(
          toolbarHeight: (MediaQuery.textScalerOf(context).scale(32) * 2.2 + 12)
              .clamp(84.0, 164.0),
          flexibleSpace: SectionBackdrop(
            figure: SectionFigure.settings,
            child: const SizedBox.expand(),
          ),
          title: Text(
            'Preferencias',
            softWrap: true,
            style: AppTextStyles.pageTitle,
          ),
          leading: BackButton(onPressed: _leave),
        ),
        body: StudentDetailContent(
          maxWidth: 800,
          child: SectionBackdrop(
            figure: SectionFigure.subtle,
            child: SafeArea(
              child: profile.when(
                loading: () =>
                    const ContentSkeleton(layout: SkeletonLayout.form),
                error: (_, _) => Center(
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const Text('No se pudieron cargar tus preferencias.'),
                      TextButton(
                        onPressed: () => ref.invalidate(studentProfileProvider),
                        child: const Text('Reintentar'),
                      ),
                    ],
                  ),
                ),
                data: (_) => ListView(
                  padding: const EdgeInsets.all(20),
                  children: [
                    const Text(
                      'Elige lo que te interesa. Puedes dejar opciones sin seleccionar para ampliar tus oportunidades.',
                    ),
                    const SizedBox(height: 24),
                    _choices('Áreas de interés', studentTrackOptions, _tracks),
                    _choices(
                      'Modalidades',
                      studentModalityOptions,
                      _modalities,
                    ),
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      title: const Text('Departamento'),
                      subtitle: Text(
                        _department.isEmpty ? 'Sin preferencia' : _department,
                      ),
                      trailing: const Icon(Icons.expand_more),
                      onTap: _busy
                          ? null
                          : () async {
                              final owner = _ownerToken;
                              final value = await DepartmentLocationField.pick(
                                context,
                              );
                              if (mounted &&
                                  value != null &&
                                  ref.read(sessionProvider).asData?.value ==
                                      owner) {
                                setState(() => _department = value);
                              }
                            },
                    ),
                    if (_department.isNotEmpty)
                      TextButton(
                        onPressed: _busy
                            ? null
                            : () => setState(() => _department = ''),
                        child: const Text('Quitar preferencia de departamento'),
                      ),
                    const SizedBox(height: 16),
                    DropdownButtonFormField<String>(
                      key: ValueKey('${_ownerToken.hashCode}:$_availability'),
                      initialValue: _availability,
                      isExpanded: true,
                      decoration: const InputDecoration(
                        labelText: 'Disponibilidad',
                      ),
                      items: [
                        for (final value in {
                          '',
                          ...studentAvailabilityOptions,
                          if (_availability.isNotEmpty) _availability,
                        })
                          DropdownMenuItem(
                            value: value,
                            child: Text(
                              value.isEmpty ? 'Sin especificar' : value,
                            ),
                          ),
                      ],
                      onChanged: _busy
                          ? null
                          : (value) =>
                                setState(() => _availability = value ?? ''),
                    ),
                    const SizedBox(height: 24),
                    FilledButton(
                      onPressed: _busy || !_dirty ? null : _save,
                      child: Text(
                        _busy ? 'Guardando…' : 'Guardar preferencias',
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
