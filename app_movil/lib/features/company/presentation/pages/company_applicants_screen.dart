import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart' show kIsWeb, listEquals;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../../core/theme.dart';
import '../../../../core/navigation_back.dart';
import '../../../../core/providers/session_provider.dart';
import '../../../../core/utils/participant_photo.dart';
import '../../../../core/widgets/institutional_surface.dart';
import '../../../../core/widgets/content_skeleton.dart';
import '../../data/company_job_model.dart';
import '../../data/company_applicant_model.dart';
import '../../providers/company_applicants_provider.dart';
import '../../providers/company_profile_provider.dart';
import '../../providers/candidate_workspace.dart';
import 'company_applicant_detail_screen.dart';
import 'company_candidate_compare_screen.dart';
import '../widgets/company_workspace_content.dart';
import '../widgets/company_candidate_table.dart';

class CompanyApplicantsFallbackScreen extends StatelessWidget {
  const CompanyApplicantsFallbackScreen({super.key});
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: const Text('Postulantes'),
      leading: BackButton(
        onPressed: () => context.popOrGo('/company-dashboard'),
      ),
    ),
    body: Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(
              Icons.work_outline_rounded,
              size: 42,
              color: AppColors.primary,
            ),
            const SizedBox(height: 16),
            const Text(
              'Abre una vacante para consultar sus postulantes.',
              textAlign: TextAlign.center,
            ),
            TextButton(
              onPressed: () => context.go('/company-vacancies'),
              child: const Text('Ir a Vacantes'),
            ),
          ],
        ),
      ),
    ),
  );
}

class CompanyApplicantsScreen extends ConsumerStatefulWidget {
  const CompanyApplicantsScreen({super.key, required this.job});
  final CompanyJob job;
  @override
  ConsumerState<CompanyApplicantsScreen> createState() =>
      _CompanyApplicantsScreenState();
}

class _CompanyApplicantsScreenState
    extends ConsumerState<CompanyApplicantsScreen> {
  final _search = TextEditingController();
  final _searchFocus = FocusNode(debugLabel: 'Buscar candidatos');
  final _clearFocus = FocusNode(debugLabel: 'Limpiar búsqueda');
  final _query = ValueNotifier('');
  final _webEditorGeneration = ValueNotifier(0);
  void _syncQuery() {
    if (_query.value == _search.text) return;
    _page = 1;
    _query.value = _search.text;
  }

  void _clearWebSearch() {
    _search.clear();
    // El input semántico de Web puede conservar su foco DOM después de perder
    // la conexión de edición. Reinícialo al borrar, sin remontarlo al escribir.
    _searchFocus.unfocus();
    _webEditorGeneration.value++;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted &&
          _searchFocus.context != null &&
          ModalRoute.isCurrentOf(context) != false &&
          _query.value.isEmpty) {
        _searchFocus.requestFocus();
      }
    });
  }

  late final Widget _webSearch = Row(
    children: [
      Expanded(
        child: ValueListenableBuilder<int>(
          valueListenable: _webEditorGeneration,
          builder: (context, generation, child) =>
              KeyedSubtree(key: ValueKey(generation), child: child!),
          child: _searchField,
        ),
      ),
      const SizedBox(width: 4),
      ListenableBuilder(
        listenable: Listenable.merge([_query, _clearFocus]),
        builder: (context, _) {
          final enabled = _query.value.isNotEmpty;
          return Semantics(
            container: true,
            label: 'Limpiar búsqueda',
            button: true,
            enabled: enabled,
            focusable: enabled,
            focused: enabled && _clearFocus.hasPrimaryFocus,
            onFocus: enabled ? _clearFocus.requestFocus : null,
            onTap: enabled ? _clearWebSearch : null,
            child: ExcludeSemantics(
              child: IconButton(
                tooltip: 'Limpiar búsqueda',
                focusNode: _clearFocus,
                onPressed: enabled ? _clearWebSearch : null,
                icon: const Icon(Icons.close_rounded),
              ),
            ),
          );
        },
      ),
    ],
  );
  // El editor conserva su instancia al reconstruir los resultados filtrados.
  // El botón escucha el controlador sin reconstruir la entrada semántica web.
  late final Widget _searchField = TextField(
    key: const ValueKey('candidate-search'),
    focusNode: _searchFocus,
    controller: _search,
    onChanged: kIsWeb ? null : (_) => _searchChanged(),
    decoration: InputDecoration(
      labelText: 'Buscar candidatos',
      hintText: 'Nombre, carrera o habilidad',
      prefixIcon: const Icon(Icons.search_rounded),
      suffixIcon: kIsWeb
          ? null
          : ValueListenableBuilder<TextEditingValue>(
              valueListenable: _search,
              builder: (context, value, _) => IconButton(
                tooltip: 'Limpiar búsqueda',
                onPressed: value.text.isEmpty
                    ? null
                    : () {
                        _search.clear();
                        _searchChanged();
                      },
                icon: const Icon(Icons.close_rounded),
              ),
            ),
    ),
  );
  final _scroll = ScrollController();
  CandidateWorkspace _workspace = const CandidateWorkspace();
  final _selected = <String>{};
  int _page = 1;
  void _searchChanged() {
    setState(() => _page = 1);
  }

  static const _pageSize = 8;
  bool _onlyFavorites = false, _loadingPreferences = true, _comparing = false;
  String? _companyId, _owner, _preferencesError;
  Future<void> _writes = Future.value();
  int _preferenceRequest = 0;
  int _writeRequest = 0;
  bool _failedSave = false, _savingWorkspace = false;
  @override
  void initState() {
    super.initState();
    if (kIsWeb) _search.addListener(_syncQuery);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) _loadPreferences();
    });
  }

  @override
  void dispose() {
    _search.dispose();
    _searchFocus.dispose();
    _clearFocus.dispose();
    _query.dispose();
    _webEditorGeneration.dispose();
    _scroll.dispose();
    super.dispose();
  }

  Future<void> _loadPreferences() async {
    final request = ++_preferenceRequest;
    if (mounted) {
      setState(() {
        _loadingPreferences = true;
        _preferencesError = null;
        _failedSave = false;
      });
    }
    String? owner;
    try {
      owner = await ref.read(sessionProvider.future);
      final company = await ref.read(companyProfileProvider.future);
      if (company.id.isEmpty) {
        throw StateError('Perfil de empresa no disponible.');
      }
      if (!mounted ||
          ref.read(sessionProvider).asData?.value != owner ||
          request != _preferenceRequest) {
        return;
      }
      _companyId = company.id;
      _owner = owner;
      final saved = await ref
          .read(candidateWorkspaceRepositoryProvider)
          .read(company.id, widget.job.id);
      if (mounted &&
          ref.read(sessionProvider).asData?.value == owner &&
          request == _preferenceRequest) {
        setState(() {
          _workspace = saved;
          _onlyFavorites = saved.favoritesOnly;
        });
      }
    } catch (_) {
      if (mounted &&
          (owner == null || ref.read(sessionProvider).asData?.value == owner) &&
          request == _preferenceRequest) {
        setState(
          () => _preferencesError =
              'No pudimos recuperar tus filtros y favoritos de este dispositivo.',
        );
      }
    } finally {
      if (mounted &&
          request == _preferenceRequest &&
          (owner == null || ref.read(sessionProvider).asData?.value == owner)) {
        setState(() => _loadingPreferences = false);
      }
    }
  }

  void _persist() {
    final company = _companyId, owner = _owner;
    if (company == null || owner == null) return;
    final generation = ++_writeRequest;
    final value = CandidateWorkspace(
      status: _workspace.status,
      sort: _workspace.sort,
      favorites: _workspace.favorites,
      favoritesOnly: _onlyFavorites,
    );
    final repo = ref.read(candidateWorkspaceRepositoryProvider);
    final jobId = widget.job.id;
    setState(() => _savingWorkspace = true);
    bool current() =>
        mounted &&
        ref.read(sessionProvider).asData?.value == owner &&
        generation == _writeRequest;
    _writes = _writes
        .then((_) async {
          await repo.save(company, jobId, value);
          if (current() && _failedSave) {
            setState(() {
              _failedSave = false;
              _preferencesError = null;
            });
          }
        })
        .catchError((Object error) {
          if (current()) {
            setState(() {
              _failedSave = true;
              _preferencesError =
                  'No se guardó esta selección en el dispositivo. Puedes seguir revisando y reintentar.';
            });
          }
        })
        .whenComplete(() {
          if (current()) setState(() => _savingWorkspace = false);
        });
  }

  void _change({String? status, String? sort}) {
    setState(() {
      _workspace = CandidateWorkspace(
        status: status ?? _workspace.status,
        sort: sort ?? _workspace.sort,
        favorites: _workspace.favorites,
      );
      _page = 1;
    });
    _persist();
  }

  void _favorite(String id) {
    final values = {..._workspace.favorites};
    if (!values.add(id)) values.remove(id);
    setState(
      () => _workspace = CandidateWorkspace(
        status: _workspace.status,
        sort: _workspace.sort,
        favorites: values,
      ),
    );
    _persist();
  }

  void _select(String id) {
    if (_selected.contains(id)) {
      setState(() => _selected.remove(id));
      return;
    }
    if (_selected.length == 2) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text(
            'Quita un candidato de la comparación para elegir otro.',
          ),
        ),
      );
      return;
    }
    setState(() => _selected.add(id));
  }

  Future<void> _open(CompanyApplicant a) async {
    final owner = ref.read(sessionProvider).asData?.value;
    await context.push(
      kIsWeb
          ? '/company-vacancies/${widget.job.id}/applicants/${a.id}'
          : '/company-applicant-detail',
      extra: kIsWeb
          ? null
          : CompanyApplicantDetailArgs(job: widget.job, applicant: a),
    );
    if (mounted && ref.read(sessionProvider).asData?.value == owner) {
      await ref
          .read(companyApplicantsProvider(widget.job.id).notifier)
          .refresh(showLoading: !kIsWeb);
    }
  }

  Future<void> _compare() async {
    if (_selected.length != 2 || _comparing) return;
    final owner = ref.read(sessionProvider).asData?.value;
    setState(() => _comparing = true);
    try {
      await ref
          .read(companyApplicantsProvider(widget.job.id).notifier)
          .refresh();
      final rows = await ref.read(
        companyApplicantsProvider(widget.job.id).future,
      );
      if (!mounted || ref.read(sessionProvider).asData?.value != owner) return;
      final selected = rows.where((a) => _selected.contains(a.id)).toList();
      if (selected.length != 2) {
        setState(
          () => _selected.removeWhere((id) => !rows.any((a) => a.id == id)),
        );
        throw StateError('La lista cambió');
      }
      if (kIsWeb) {
        await context.push(
          Uri(
            path: '/company-vacancies/${widget.job.id}/compare',
            queryParameters: {'ids': selected.map((row) => row.id).join(',')},
          ).toString(),
        );
      } else {
        await Navigator.of(context).push(
          MaterialPageRoute<void>(
            builder: (_) => CompanyCandidateCompareScreen(
              ownerToken: owner ?? '',
              job: widget.job,
              candidates: selected,
            ),
          ),
        );
      }
      if (mounted && ref.read(sessionProvider).asData?.value == owner) {
        await ref
            .read(companyApplicantsProvider(widget.job.id).notifier)
            .refresh();
      }
    } catch (_) {
      if (mounted && ref.read(sessionProvider).asData?.value == owner) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'No pudimos actualizar los dos perfiles. Revisa la lista y vuelve a comparar.',
            ),
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _comparing = false);
    }
  }

  Widget _candidate(CompanyApplicant a) => Container(
    key: ValueKey('candidate-${a.id}'),
    margin: const EdgeInsets.only(bottom: 12),
    decoration: BoxDecoration(
      color: Colors.white,
      borderRadius: BorderRadius.circular(22),
      border: Border.all(
        color: _selected.contains(a.id) ? AppColors.primary : AppColors.border,
        width: _selected.contains(a.id) ? 1.5 : 1,
      ),
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 8, 0),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              CircleAvatar(
                backgroundColor: AppColors.primarySurface,
                foregroundImage: participantPhoto(
                  a.profilePictureUrl, ref.read(sessionProvider).asData?.value,
                  cache: false,
                ),
                child: const Icon(
                  Icons.person_outline,
                  color: AppColors.primary,
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: InkWell(
                  onTap: () => _open(a),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(a.fullName, style: AppTextStyles.title),
                      const SizedBox(height: 4),
                      Text(
                        a.major ?? 'Formación no indicada',
                        style: AppTextStyles.caption,
                      ),
                    ],
                  ),
                ),
              ),
              IconButton(
                tooltip: _workspace.favorites.contains(a.id)
                    ? 'Quitar candidato de favoritos'
                    : 'Marcar candidato favorito',
                onPressed: _loadingPreferences || _companyId == null
                    ? null
                    : () => _favorite(a.id),
                icon: Icon(
                  _workspace.favorites.contains(a.id)
                      ? Icons.star_rounded
                      : Icons.star_border_rounded,
                  color: AppColors.primary,
                ),
              ),
            ],
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
          child: Wrap(
            spacing: 6,
            runSpacing: 6,
            children: [
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 5),
                decoration: BoxDecoration(
                  color: AppColors.primarySurface,
                  borderRadius: BorderRadius.circular(9),
                ),
                child: Text(
                  a.statusLabel,
                  style: AppTextStyles.caption.copyWith(
                    color: AppColors.primaryDark,
                  ),
                ),
              ),
              for (final skill in a.skills.take(3))
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 9,
                    vertical: 5,
                  ),
                  decoration: BoxDecoration(
                    color: AppColors.background,
                    borderRadius: BorderRadius.circular(9),
                  ),
                  child: Text(skill, style: AppTextStyles.caption),
                ),
            ],
          ),
        ),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
          child: Wrap(
            alignment: WrapAlignment.spaceBetween,
            crossAxisAlignment: WrapCrossAlignment.center,
            spacing: 8,
            runSpacing: 6,
            children: [
              FilterChip(
                label: const Text('Comparar'),
                selected: _selected.contains(a.id),
                onSelected: (_) => _select(a.id),
                selectedColor: AppColors.primarySurface,
              ),
              TextButton.icon(
                onPressed: () => _open(a),
                icon: const Icon(Icons.arrow_forward_rounded, size: 18),
                label: const Text('Evaluar perfil'),
              ),
            ],
          ),
        ),
      ],
    ),
  );
  @override
  Widget build(BuildContext context) {
    ref.listen(sessionProvider, (previous, next) {
      if (previous?.asData?.value != next.asData?.value && _owner != null) {
        _selected.clear();
        _companyId = null;
        _owner = null;
        _workspace = const CandidateWorkspace();
        _search.clear();
        _page = 1;
        _onlyFavorites = false;
        WidgetsBinding.instance.addPostFrameCallback((_) {
          if (mounted) _loadPreferences();
        });
      }
    });
    final data = ref.watch(companyApplicantsProvider(widget.job.id));
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: kIsWeb
          ? null
          : AppBar(
              backgroundColor: Colors.transparent,
              title: const FittedBox(
                fit: BoxFit.scaleDown,
                child: Text('Postulantes'),
              ),
              leading: BackButton(
                onPressed: () => context.popOrGo('/company-vacancies'),
              ),
            ),
      body: SectionBackdrop(
        figure: SectionFigure.subtle,
        child: CompanyWorkspaceContent(
          child: data.when(
            loading: () => const ContentSkeleton(layout: SkeletonLayout.cards),
            error: (_, _) => Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      'No pudimos cargar los postulantes',
                      style: AppTextStyles.heading2,
                      textAlign: TextAlign.center,
                    ),
                    const SizedBox(height: 16),
                    FilledButton(
                      onPressed: () => ref.invalidate(
                        companyApplicantsProvider(widget.job.id),
                      ),
                      child: const Text('Reintentar'),
                    ),
                  ],
                ),
              ),
            ),
            data: (all) {
              int? lastCount, lastPage;
              List<CompanyApplicant>? lastVisible;
              List<Widget> lastWidgets = const [];
              List<Widget> resultWidgets() {
                final filtered = selectCandidates(
                  all,
                  workspace: _workspace,
                  search: _search.text,
                  favoritesOnly: _onlyFavorites,
                );
                final pages = ((filtered.length + _pageSize - 1) ~/ _pageSize)
                    .clamp(1, 1000000);
                final page = _page.clamp(1, pages);
                final visible = filtered
                    .skip((page - 1) * _pageSize)
                    .take(_pageSize)
                    .toList();
                // Una consulta distinta puede conservar la misma página.
                if (kIsWeb &&
                    lastCount == filtered.length &&
                    lastPage == page &&
                    listEquals(lastVisible, visible)) {
                  return lastWidgets;
                }
                final widgets = <Widget>[
                  Text(
                    '${filtered.length} ${filtered.length == 1 ? 'candidato' : 'candidatos'} en esta vista',
                    style: AppTextStyles.title,
                  ),
                  const SizedBox(height: 14),
                  if (visible.isEmpty)
                    Container(
                      padding: const EdgeInsets.all(24),
                      decoration: BoxDecoration(
                        color: Colors.white,
                        borderRadius: BorderRadius.circular(22),
                      ),
                      child: Column(
                        children: [
                          const Icon(
                            Icons.person_search_outlined,
                            size: 44,
                            color: AppColors.primary,
                          ),
                          const SizedBox(height: 14),
                          Text(
                            all.isEmpty
                                ? 'Tu próxima incorporación empieza aquí'
                                : 'No encontramos candidatos con estos filtros',
                            style: AppTextStyles.title,
                            textAlign: TextAlign.center,
                          ),
                          const SizedBox(height: 10),
                          Text(
                            all.isEmpty
                                ? 'Las postulaciones a esta oferta aparecerán en este espacio.'
                                : 'Prueba otra búsqueda o amplía los estados seleccionados.',
                            textAlign: TextAlign.center,
                          ),
                          if (all.isNotEmpty)
                            TextButton(
                              onPressed: () {
                                setState(() {
                                  _search.clear();
                                  _onlyFavorites = false;
                                });
                                _change(status: 'ALL');
                              },
                              child: const Text('Ver todos'),
                            ),
                        ],
                      ),
                    ),
                  if (visible.isNotEmpty)
                    LayoutBuilder(
                      builder: (context, constraints) {
                        if (kIsWeb &&
                            constraints.maxWidth >= 840 &&
                            MediaQuery.textScalerOf(context).scale(16) <= 24) {
                          return CompanyCandidateTable(
                            candidates: visible,
                            selected: _selected,
                            favorites: _workspace.favorites,
                            favoritesEnabled:
                                !_loadingPreferences && _companyId != null,
                            onSelect: _select,
                            onFavorite: _favorite,
                            onOpen: _open,
                          );
                        }
                        return Column(
                          children: [for (final a in visible) _candidate(a)],
                        );
                      },
                    ),
                  if (pages > 1)
                    Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        IconButton(
                          tooltip: 'Candidatos anteriores',
                          onPressed: page > 1
                              ? () => setState(() {
                                  _page = page - 1;
                                  _scroll.jumpTo(0);
                                })
                              : null,
                          icon: const Icon(Icons.chevron_left),
                        ),
                        Flexible(
                          child: Text(
                            'Página $page de $pages',
                            textAlign: TextAlign.center,
                          ),
                        ),
                        IconButton(
                          tooltip: 'Siguientes candidatos',
                          onPressed: page < pages
                              ? () => setState(() {
                                  _page = page + 1;
                                  _scroll.jumpTo(0);
                                })
                              : null,
                          icon: const Icon(Icons.chevron_right),
                        ),
                      ],
                    ),
                ];
                lastCount = filtered.length;
                lastPage = page;
                lastVisible = visible;
                return lastWidgets = widgets;
              }

              Widget results() {
                final content = RefreshIndicator(
                  onRefresh: () => ref
                      .read(companyApplicantsProvider(widget.job.id).notifier)
                      .refresh(),
                  child: ListView(
                    controller: _scroll,
                    physics: const AlwaysScrollableScrollPhysics(),
                    keyboardDismissBehavior:
                        ScrollViewKeyboardDismissBehavior.onDrag,
                    padding: const EdgeInsets.fromLTRB(18, 12, 18, 28),
                    children: [
                      if (!kIsWeb)
                        Container(
                          padding: const EdgeInsets.all(20),
                          decoration: BoxDecoration(
                            color: AppColors.primarySurface.withValues(
                              alpha: .75,
                            ),
                            borderRadius: BorderRadius.circular(24),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'TU PROCESO DE SELECCIÓN',
                                style: AppTextStyles.label.copyWith(
                                  color: AppColors.primary,
                                ),
                              ),
                              const SizedBox(height: 8),
                              Text(
                                widget.job.displayTitle,
                                style: AppTextStyles.title.copyWith(
                                  color: AppColors.primary,
                                ),
                              ),
                              const SizedBox(height: 10),
                              Text(
                                '${all.length} postulantes · ${all.where((a) => a.status == 'PENDING').length} por revisar',
                                style: AppTextStyles.body,
                              ),
                            ],
                          ),
                        ),
                      const SizedBox(height: 18),
                      if (!kIsWeb) _searchField,
                      const SizedBox(height: 12),
                      if (_loadingPreferences) const LinearProgressIndicator(),
                      if (_preferencesError != null)
                        Container(
                          padding: const EdgeInsets.all(14),
                          margin: const EdgeInsets.only(bottom: 12),
                          decoration: BoxDecoration(
                            color: AppColors.warningSoft,
                            borderRadius: BorderRadius.circular(16),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(_preferencesError!),
                              TextButton(
                                onPressed: _savingWorkspace
                                    ? null
                                    : _failedSave
                                    ? _persist
                                    : _loadPreferences,
                                child: const Text('Reintentar preferencias'),
                              ),
                            ],
                          ),
                        ),
                      Wrap(
                        spacing: 7,
                        runSpacing: 7,
                        children: [
                          for (final entry
                              in candidateStatusLabels.entries.where(
                                (e) => const {
                                  'ALL',
                                  'PENDING',
                                  'REVIEWING',
                                }.contains(e.key),
                              ))
                            ChoiceChip(
                              label: Text(entry.value),
                              selected: _workspace.status == entry.key,
                              onSelected: _loadingPreferences
                                  ? null
                                  : (_) => _change(status: entry.key),
                            ),
                        ],
                      ),
                      const SizedBox(height: 12),
                      Wrap(
                        spacing: 8,
                        runSpacing: 6,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        children: [
                          FilterChip(
                            avatar: const Icon(
                              Icons.star_outline_rounded,
                              size: 17,
                            ),
                            label: const Text('Favoritos'),
                            selected: _onlyFavorites,
                            onSelected: (_) {
                              setState(() {
                                _onlyFavorites = !_onlyFavorites;
                                _page = 1;
                              });
                              _persist();
                            },
                          ),
                          PopupMenuButton<String>(
                            tooltip: 'Otros estados',
                            onSelected: (value) => _change(status: value),
                            itemBuilder: (_) => [
                              for (final entry
                                  in candidateStatusLabels.entries.where(
                                    (e) => !const {
                                      'ALL',
                                      'PENDING',
                                      'REVIEWING',
                                    }.contains(e.key),
                                  ))
                                PopupMenuItem(
                                  value: entry.key,
                                  child: Text(entry.value),
                                ),
                            ],
                            child: Padding(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 7,
                                vertical: 10,
                              ),
                              child: Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  Flexible(
                                    child: Text(
                                      const {
                                            'ALL',
                                            'PENDING',
                                            'REVIEWING',
                                          }.contains(_workspace.status)
                                          ? 'Otros estados'
                                          : candidateStatusLabels[_workspace
                                                .status]!,
                                      style: AppTextStyles.caption,
                                    ),
                                  ),
                                  const SizedBox(width: 3),
                                  const Icon(
                                    Icons.expand_more,
                                    size: 16,
                                    color: AppColors.primary,
                                  ),
                                ],
                              ),
                            ),
                          ),
                          PopupMenuButton<String>(
                            tooltip: 'Ordenar candidatos',
                            onSelected: (v) => _change(sort: v),
                            itemBuilder: (_) => [
                              for (final e in candidateSortLabels.entries)
                                PopupMenuItem(
                                  value: e.key,
                                  child: Text(e.value),
                                ),
                            ],
                            child: Padding(
                              padding: const EdgeInsets.all(10),
                              child: Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  const Icon(
                                    Icons.swap_vert,
                                    size: 18,
                                    color: AppColors.primary,
                                  ),
                                  const SizedBox(width: 6),
                                  Text(
                                    candidateSortLabels[_workspace.sort]!,
                                    style: AppTextStyles.caption,
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ],
                      ),
                      Padding(
                        padding: const EdgeInsets.only(top: 4, bottom: 16),
                        child: Text(
                          'Favoritos y filtros guardados en este dispositivo.',
                          style: AppTextStyles.caption,
                        ),
                      ),
                      if (kIsWeb)
                        ValueListenableBuilder<String>(
                          valueListenable: _query,
                          builder: (context, _, _) => Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: resultWidgets(),
                          ),
                        )
                      else
                        ...resultWidgets(),
                    ],
                  ),
                );
                return content;
              }

              if (!kIsWeb) return results();
              return Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Padding(
                    padding: const EdgeInsets.fromLTRB(18, 16, 18, 4),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Wrap(
                          spacing: 8,
                          crossAxisAlignment: WrapCrossAlignment.center,
                          children: [
                            IconButton(
                              tooltip: 'Volver a vacantes',
                              onPressed: () =>
                                  context.popOrGo('/company-vacancies'),
                              icon: const Icon(Icons.arrow_back),
                            ),
                            Semantics(
                              header: true,
                              container: true,
                              child: Text(
                                'Candidatos',
                                style: AppTextStyles.pageTitle,
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        Text(
                          widget.job.displayTitle,
                          style: Theme.of(context).textTheme.titleMedium,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                        ),
                        const SizedBox(height: 4),
                        Text(
                          '${all.length} postulantes · ${all.where((a) => a.status == 'PENDING').length} por revisar',
                        ),
                        const SizedBox(height: 16),
                        _webSearch,
                      ],
                    ),
                  ),
                  Expanded(child: results()),
                ],
              );
            },
          ),
        ),
      ),
      bottomNavigationBar: _selected.isEmpty
          ? null
          : SafeArea(
              top: false,
              child: Container(
                color: Colors.white,
                padding: const EdgeInsets.symmetric(
                  horizontal: 18,
                  vertical: 10,
                ),
                child: Row(
                  children: [
                    Text('${_selected.length}/2', style: AppTextStyles.title),
                    IconButton(
                      tooltip: 'Limpiar comparación',
                      onPressed: () => setState(_selected.clear),
                      icon: const Icon(Icons.close),
                    ),
                    Expanded(
                      child: FilledButton(
                        onPressed: _selected.length == 2 && !_comparing
                            ? _compare
                            : null,
                        child: Text(
                          _comparing ? 'Actualizando…' : 'Comparar perfiles',
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
    );
  }
}
