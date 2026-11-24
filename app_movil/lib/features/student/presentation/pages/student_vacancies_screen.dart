import '../widgets/public_company_link.dart';
import '../widgets/v2_participant_catalog.dart';
import '../../../../core/layout/adaptive_content.dart';
import '../../../../core/theme/app_adaptive_tokens.dart';
import 'package:bolsa_trabajo_uam/core/theme.dart';
import 'package:bolsa_trabajo_uam/core/motion.dart';
import 'package:bolsa_trabajo_uam/core/widgets/fluid_segmented_nav.dart';
import 'package:bolsa_trabajo_uam/core/widgets/institutional_surface.dart';
import 'package:bolsa_trabajo_uam/core/widgets/department_location_field.dart';
import '../../../../core/services/auth_error_handler.dart';
import '../../../../core/constants/institutional_careers.dart';
import 'dart:async';
import 'package:flutter/material.dart';
import 'package:bolsa_trabajo_uam/core/widgets/content_skeleton.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../../core/providers/session_provider.dart';
import '../../providers/job_catalog_provider.dart';
import '../../providers/student_saved_jobs_provider.dart';
import '../../providers/student_recommendations_provider.dart';
import '../../data/student_recommendation_model.dart';
import 'student_job_compare_screen.dart';
import 'package:flutter/foundation.dart' show kIsWeb, mapEquals;
import '../../../../core/web_route_policy.dart';

const _teal = Color(0xFF0099A8);
String catalogSalary(StudentRecommendedJob job) => job.compensationDisplay;

String catalogDate(DateTime? date) => date == null
    ? 'Cierre no especificado'
    : 'Cierra ${date.day}/${date.month}/${date.year}';

class StudentVacanciesScreen extends ConsumerStatefulWidget {
  const StudentVacanciesScreen({
    super.key,
    this.initialView = 'explore',
    this.onViewChanged,
    this.initialQuery,
    this.onShareableQuery,
    this.useWebV2,
  });
  final String initialView;
  final ValueChanged<String>? onViewChanged;
  final Map<String, String>? initialQuery;
  final bool Function(String, Map<String, String>)? onShareableQuery;
  final bool? useWebV2;
  @override
  ConsumerState<StudentVacanciesScreen> createState() =>
      _StudentVacanciesScreenState();
}

class _StudentVacanciesScreenState
    extends ConsumerState<StudentVacanciesScreen> {
  static const List<String> _viewOrder = ['explore', 'recommended', 'saved'];
  late String _view;
  int _tabDirection = 1;
  bool get _useWebV2 =>
      widget.useWebV2 ?? (kIsWeb || widget.initialQuery != null);
  final _search = TextEditingController();
  ScrollController? _scrollController;
  final _selected = <String, StudentRecommendedJob>{};
  final _saving = <String>{};
  Timer? _debounce;
  String? _searchForNextRoute;
  bool _comparing = false;
  String? _session;
  int _sessionRevision = 0;
  @override
  void initState() {
    super.initState();
    _view = widget.initialView;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) _ensureLoaded();
    });
  }

  @override
  void didUpdateWidget(StudentVacanciesScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.initialView != widget.initialView ||
        !mapEquals(oldWidget.initialQuery, widget.initialQuery)) {
      _debounce?.cancel();
      _updateDirection(_view, widget.initialView);
      _view = widget.initialView;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) _ensureLoaded();
      });
    }
  }

  void _updateDirection(String fromView, String toView) {
    final prev = _viewOrder.indexOf(fromView);
    final next = _viewOrder.indexOf(toView);
    if (prev != -1 && next != -1 && prev != next) {
      _tabDirection = next > prev ? 1 : -1;
    }
  }

  void _ensureLoaded() {
    final p = ref.read(jobCatalogProvider).views[_view];
    final restored = widget.initialQuery;
    final privateSearch = _searchForNextRoute ?? p?.query['search'];
    _searchForNextRoute = null;
    final query = restored == null
        ? null
        : {
            ...restored,
            if (privateSearch != null && privateSearch.isNotEmpty)
              'search': privateSearch,
          };
    if (query != null && !mapEquals(p?.query, query)) {
      _search.text = privateSearch ?? '';
      ref
          .read(jobCatalogProvider.notifier)
          .load(_view, query: query, replaceQuery: true);
      return;
    }
    _search.text = p?.query['search'] ?? '';
    if (p == null || (!kIsWeb && !p.loading)) {
      ref.read(jobCatalogProvider.notifier).load(_view);
    }
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _search.dispose();
    _scrollController?.dispose();
    super.dispose();
  }

  void _changeView(String view) {
    if (view == _view) return;
    _debounce?.cancel();
    if (widget.onShareableQuery != null) {
      widget.onViewChanged?.call(view);
      return;
    }
    final notifier = ref.read(jobCatalogProvider.notifier);
    if (_scrollController?.hasClients == true) {
      notifier.scrollOffsets[_view] = _scrollController!.offset;
    }
    setState(() {
      _updateDirection(_view, view);
      _view = view;
    });
    widget.onViewChanged?.call(view);
    _ensureLoaded();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted || _scrollController == null || !_scrollController!.hasClients) {
        return;
      }
      final saved = notifier.scrollOffsets[view] ?? 0.0;
      final max = _scrollController!.position.maxScrollExtent;
      _scrollController!.jumpTo(saved.clamp(0.0, max));
    });
  }

  ScrollController _scroll(String view) {
    if (_scrollController != null) return _scrollController!;
    final notifier = ref.read(jobCatalogProvider.notifier);
    final controller = ScrollController(
      initialScrollOffset: notifier.scrollOffsets[view] ?? 0,
    );
    controller.addListener(() {
      if (mounted) {
        ref.read(jobCatalogProvider.notifier).scrollOffsets[_view] =
            controller.offset;
      }
    });
    _scrollController = controller;
    return controller;
  }
  Future<void> _query(Map<String, String> q) {
    final current = ref.read(jobCatalogProvider).views[_view]?.query;
    if (q.entries.every((e) => (current?[e.key] ?? '') == e.value)) {
      return Future.value();
    }
    _debounce?.cancel();
    if (_scrollController?.hasClients == true) {
      _scrollController!.jumpTo(0);
    }
    final navigate = widget.onShareableQuery;
    if (navigate != null && q.keys.any((key) => key != 'search')) {
      _searchForNextRoute = q['search'] ?? _search.text;
      if (navigate(_view, {...?current, ...q})) return Future.value();
      _searchForNextRoute = null;
    }
    return ref.read(jobCatalogProvider.notifier).load(_view, query: q);
  }

  Future<void> _open(StudentRecommendedJob job) async {
    if (kIsWeb) {
      await context.push('/student-job-detail/${Uri.encodeComponent(job.id)}');
      return;
    }
    try {
      final fresh = await ref
          .read(jobCatalogProvider.notifier)
          .fetchDetail(job.id);
      if (!mounted) return;
      if (fresh == null) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Esta oportunidad ya no está disponible.'),
          ),
        );
        await ref.read(jobCatalogProvider.notifier).load(_view);
        return;
      }
      await context.push(
        '/student-job-detail/${Uri.encodeComponent(fresh.id)}',
        extra: fresh,
      );
      if (mounted) {
        await ref.read(jobCatalogProvider.notifier).load(_view);
        ref.invalidate(studentRecommendationsProvider);
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              authAwareMessage(
                e,
                fallback: 'No se pudo actualizar la oportunidad.',
              ),
            ),
          ),
        );
      }
    }
  }

  Future<void> _save(StudentRecommendedJob job) async {
    setState(() => _saving.add(job.id));
    try {
      await ref.read(studentSavedJobsProvider.notifier).toggleSaved(job.id);
      ref.invalidate(studentRecommendationsProvider);
      if (mounted) await ref.read(jobCatalogProvider.notifier).load(_view);
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(e.toString())));
      }
    } finally {
      if (mounted) setState(() => _saving.remove(job.id));
    }
  }

  void _select(StudentRecommendedJob job) {
    if (_selected.containsKey(job.id)) {
      setState(() => _selected.remove(job.id));
      return;
    }
    if (_selected.length == 2) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text(
            'Puedes comparar dos oportunidades. Quita una para elegir otra.',
          ),
        ),
      );
      return;
    }
    setState(() => _selected[job.id] = job);
  }

  Future<void> _compare() async {
    if (kIsWeb && _selected.length == 2 && _selected.keys.every(isRouteId)) {
      await context.push(
        Uri(
          path: '/student-job-compare',
          queryParameters: {'ids': _selected.keys.join(',')},
        ).toString(),
      );
      return;
    }
    setState(() => _comparing = true);
    try {
      final selected = _selected.values.toList();
      final fresh = await Future.wait(
        selected.map(
          (j) => ref.read(jobCatalogProvider.notifier).fetchDetail(j.id),
        ),
      );
      if (!mounted) return;
      await Navigator.of(context).push(
        MaterialPageRoute<void>(
          builder: (_) =>
              StudentJobCompareScreen(jobs: fresh, previous: selected),
        ),
      );
      if (mounted) await ref.read(jobCatalogProvider.notifier).load(_view);
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              authAwareMessage(
                e,
                fallback:
                    'No se pudo actualizar la comparación. Intenta de nuevo.',
              ),
            ),
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _comparing = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final token = ref.watch(sessionProvider).asData?.value;
    if (_session != token) {
      _session = token;
      _sessionRevision++;
      _selected.clear();
      _search.clear();
      _searchForNextRoute = null;
      _debounce?.cancel();
      _scrollController?.dispose();
      _scrollController = null;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) _ensureLoaded();
      });
    }
    final p = ref.watch(jobCatalogProvider).views[_view] ?? const CatalogPage();
    final activeFilters = p.query.entries
        .where((e) => e.key != 'search' && e.key != 'sort')
        .toList();
    final sorts = <String, String>{
      if (_view == 'recommended') 'relevance': 'Relevancia',
      if (_view == 'saved') 'saved': 'Guardadas recientes',
      'recent': 'Más recientes',
      'closing': 'Próximas a cerrar',
    };
    final sort =
        p.query['sort'] ??
        (_view == 'recommended'
            ? 'relevance'
            : _view == 'saved'
            ? 'saved'
            : 'recent');
    List<Widget> header({bool hasPanel = false}) => <Widget>[
      InstitutionalHeader(
        title: 'Vacantes',
        subtitle: switch (_view) {
          'saved' =>
            'Vuelve a las ofertas que elegiste. Tu siguiente paso empieza aquí.',
          'recommended' => 'Oportunidades con puntos en común con tu perfil.',
          _ => 'Encuentra una oportunidad para tu próximo paso.',
        },
        trailing: IconButton(
          tooltip: 'Notificaciones',
          onPressed: () => context.push('/student-notifications'),
          icon: const Icon(Icons.notifications_none_rounded, color: _teal),
        ),
      ),
      Padding(
        padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
        child: FluidSegmentedNav(
          items: const [
            FluidNavItem(label: 'Explorar', icon: Icons.search_rounded),
            FluidNavItem(
              label: 'Para mí',
              icon: Icons.auto_awesome_outlined,
            ),
            FluidNavItem(
              label: 'Guardadas',
              icon: Icons.bookmark_border_rounded,
            ),
          ],
          selectedIndex: _viewOrder.indexOf(_view).clamp(0, 2),
          pillColor: kIsWeb ? AppAdaptiveTokens.focus : _teal,
          inactiveColor: AppColors.textSecondary,
          onChanged: (index) => _changeView(_viewOrder[index]),
        ),
      ),
      Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16),
        child: TextField(
          controller: _search,
          decoration: InputDecoration(
            hintText: 'Cargo, empresa o palabra clave',
            filled: true,
            fillColor: Colors.white,
            prefixIcon: const Icon(Icons.search_rounded),
            suffixIcon: hasPanel
                ? null
                : IconButton.filled(
                    tooltip: 'Filtros',
                    icon: Badge(
                      isLabelVisible: activeFilters.isNotEmpty,
                      label: Text('${activeFilters.length}'),
                      child: const Icon(Icons.tune_rounded),
                    ),
                    onPressed: () => _filters(p),
                  ),
          ),
          onChanged: (text) {
            _debounce?.cancel();
            final view = _view;
            _debounce = Timer(const Duration(milliseconds: 350), () {
              if (mounted && view == _view) {
                _query({'search': text});
              }
            });
          },
          onSubmitted: (text) => _query({'search': text}),
        ),
      ),
      if (!hasPanel)
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 4),
          child: Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              _quickFilter(
                Icons.location_on_outlined,
                p.query['location'] ?? 'Ubicación',
                () async {
                  final city = await DepartmentLocationField.pick(context);
                  if (mounted && city != null) {
                    _query({'location': city});
                  }
                },
              ),
              _menuFilter(
                Icons.laptop_outlined,
                p.query['modality'] == null
                    ? 'Modalidad'
                    : _filterLabel('modality', p.query['modality']!),
                {
                  '': 'Todas',
                  'ON_SITE': 'Presencial',
                  'REMOTE': 'Remoto',
                  'HYBRID': 'Híbrido',
                },
                (v) => _query({'modality': v}),
              ),
              _menuFilter(
                Icons.work_outline_rounded,
                p.query['opportunityType'] == null
                    ? 'Tipo'
                    : _filterLabel(
                        'opportunityType',
                        p.query['opportunityType']!,
                      ),
                {'': 'Todos', 'INTERNSHIP': 'Pasantías', 'VACANCY': 'Empleos'},
                (v) => _query({'opportunityType': v}),
              ),
            ],
          ),
        ),
      AnimatedSize(
        duration: AppMotion.reduced(context)
            ? Duration.zero
            : const Duration(milliseconds: 220),
        curve: Curves.easeOutCubic,
        alignment: Alignment.topCenter,
        child: activeFilters.isEmpty
            ? const SizedBox(width: double.infinity)
            : Padding(
                padding: const EdgeInsets.fromLTRB(16, 7, 16, 0),
                child: Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: [
                    for (final e in activeFilters)
                      InputChip(
                        label: Text(_filterLabel(e.key, e.value)),
                        onDeleted: () => _query({e.key: ''}),
                      ),
                    TextButton(
                      onPressed: () => _query({
                        for (final key in p.query.keys)
                          if (key != 'search' && key != 'sort') key: '',
                      }),
                      child: const Text('Limpiar filtros'),
                    ),
                  ],
                ),
              ),
      ),
      Padding(
        padding: const EdgeInsets.fromLTRB(18, 16, 16, 6),
        child: Wrap(
          alignment: WrapAlignment.spaceBetween,
          crossAxisAlignment: WrapCrossAlignment.center,
          spacing: 12,
          runSpacing: 4,
          children: [
            AnimatedSwitcher(
              duration: AppMotion.reduced(context)
                  ? Duration.zero
                  : const Duration(milliseconds: 200),
              switchInCurve: Curves.easeOutCubic,
              switchOutCurve: Curves.easeInCubic,
              child: Text(
                p.loading && p.jobs.isEmpty
                    ? 'Buscando ofertas…'
                    : '${p.total} ${p.total == 1 ? 'oportunidad' : 'oportunidades'}',
                key: ValueKey(
                  p.loading && p.jobs.isEmpty ? 'loading' : 'total_${p.total}',
                ),
                style: AppTextStyles.title.copyWith(fontSize: 13),
              ),
            ),
            PopupMenuButton<String>(
              tooltip: 'Ordenar ofertas',
              onSelected: (v) => _query({'sort': v}),
              itemBuilder: (_) => [
                for (final e in sorts.entries)
                  PopupMenuItem(
                    value: e.key,
                    child: Row(
                      children: [
                        Icon(
                          e.key == sort
                              ? Icons.check_circle_rounded
                              : Icons.circle_outlined,
                          size: 17,
                          color: _teal,
                        ),
                        const SizedBox(width: 10),
                        Flexible(child: Text(e.value)),
                      ],
                    ),
                  ),
              ],
              child: Padding(
                padding: const EdgeInsets.symmetric(vertical: 10),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(Icons.swap_vert_rounded, size: 17, color: _teal),
                    const SizedBox(width: 4),
                    Text(
                      sorts[sort] ?? 'Más recientes',
                      style: AppTextStyles.caption.copyWith(color: _teal),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    ];
    final feedback = <Widget>[
      if (_view == 'recommended' && !p.loading && !p.hasProfile)
        TextButton.icon(
          onPressed: () => context.push('/student-profile-edit'),
          icon: const Icon(Icons.person_outline),
          label: const Text(
            'Completa tu perfil para obtener motivos de afinidad',
          ),
        ),
      if (p.error != null)
        Container(
          padding: const EdgeInsets.all(18),
          decoration: BoxDecoration(
            color: AppColors.error.withValues(alpha: .06),
            borderRadius: BorderRadius.circular(20),
          ),
          child: Column(
            children: [
              Text(p.error!, style: AppTextStyles.body),
              TextButton(
                onPressed: () => ref
                    .read(jobCatalogProvider.notifier)
                    .load(_view, append: p.failedNextPage),
                child: const Text('Reintentar'),
              ),
            ],
          ),
        ),
      if (p.loading && p.jobs.isEmpty)
        const ContentSkeleton(scrollable: false, padding: EdgeInsets.zero),
      if (!p.loading && p.error == null && p.jobs.isEmpty)
        Container(
          padding: const EdgeInsets.all(24),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(22),
          ),
          child: Column(
            children: [
              Icon(
                _view == 'saved'
                    ? Icons.bookmarks_outlined
                    : Icons.travel_explore_rounded,
                size: 44,
                color: _teal,
              ),
              const SizedBox(height: 14),
              Text(
                _view == 'saved'
                    ? 'Tu selección empieza aquí'
                    : 'Aún no encontramos esa oportunidad',
                style: AppTextStyles.title,
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 8),
              Text(
                _view == 'saved'
                    ? 'Toca el marcador de una oferta para volver a ella desde este espacio.'
                    : 'Prueba otra palabra o ajusta tus filtros para ampliar la búsqueda.',
                textAlign: TextAlign.center,
              ),
              TextButton(
                onPressed: _view == 'saved' && p.query.isEmpty
                    ? () => _changeView('explore')
                    : () => _query({for (final key in p.query.keys) key: ''}),
                child: Text(
                  _view == 'saved' && p.query.isEmpty
                      ? 'Explorar ofertas'
                      : 'Limpiar filtros',
                ),
              ),
            ],
          ),
        ),
    ];
    final footer = <Widget>[
      if (p.page < p.totalPages)
        Padding(
          padding: const EdgeInsets.only(top: 14),
          child: OutlinedButton(
            onPressed: p.loading
                ? null
                : () => ref
                      .read(jobCatalogProvider.notifier)
                      .load(_view, append: true),
            child: Text(p.loading ? 'Cargando…' : 'Cargar más'),
          ),
        ),
    ];
    if (_useWebV2) {
      return V2ParticipantCatalogView(
        view: _view,
        page: p,
        searchController: _search,
        scrollController: _scroll(_view),
        sorts: sorts,
        currentSort: sort,
        selectedForCompare: _selected,
        savingIds: _saving,
        comparing: _comparing,
        filterLabelBuilder: _filterLabel,
        dateLabelBuilder: catalogDate,
        onChangeView: _changeView,
        onSearchChanged: (text) {
          _debounce?.cancel();
          final view = _view;
          _debounce = Timer(const Duration(milliseconds: 350), () {
            if (mounted && view == _view) {
              _query({'search': text});
            }
          });
        },
        onSearchSubmitted: (text) {
          _debounce?.cancel();
          _query({'search': text});
        },
        onUpdateQuery: _query,
        onResetAllFilters: () {
          _debounce?.cancel();
          _search.clear();
          _query({for (final key in p.query.keys) key: ''});
        },
        onOpenFilterSheet: () => _filters(p),
        onOpenJob: _open,
        onToggleSave: _save,
        onToggleCompare: _select,
        onClearCompare: () => setState(_selected.clear),
        onRunCompare: _compare,
        onLoadMore: () =>
            ref.read(jobCatalogProvider.notifier).load(_view, append: true),
        onRetry: () => ref
            .read(jobCatalogProvider.notifier)
            .load(_view, append: p.failedNextPage),
        onRefresh: () => ref.read(jobCatalogProvider.notifier).load(_view),
        onEditProfile: () {
          if (GoRouter.maybeOf(context) != null) {
            context.push('/student-profile-edit');
          }
        },
      );
    }

    return SectionBackdrop(
      figure: SectionFigure.subtle,
      child: SafeArea(
        child: Column(
          children: [
            if (kIsWeb)
              Expanded(
                child: AdaptiveContent(
                  withGutter: false,
                  child: LayoutBuilder(
                    builder: (context, constraints) {
                      final largeText =
                          MediaQuery.textScalerOf(context).scale(16) > 24;
                      final hasPanel =
                          constraints.maxWidth >= 960 && !largeText;
                      final resultsWidth =
                          constraints.maxWidth - (hasPanel ? 288 : 0);
                      final columns = resultsWidth >= 670 && !largeText ? 2 : 1;
                      final results = RefreshIndicator(
                        onRefresh: () =>
                            ref.read(jobCatalogProvider.notifier).load(_view),
                        child: CustomScrollView(
                          key: ValueKey(_sessionRevision),
                          controller: _scroll(_view),
                          physics: const AlwaysScrollableScrollPhysics(),
                          keyboardDismissBehavior:
                              ScrollViewKeyboardDismissBehavior.onDrag,
                          slivers: [
                            SliverList.list(
                              children: header(hasPanel: hasPanel),
                            ),
                            SliverPadding(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 16,
                              ),
                              sliver: SliverList.builder(
                                itemCount:
                                    (p.jobs.length + columns - 1) ~/ columns +
                                    1,
                                itemBuilder: (context, row) {
                                  if (row == 0) {
                                    return Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.stretch,
                                      children: feedback,
                                    );
                                  }
                                  final start = (row - 1) * columns;
                                  Widget card(int index) {
                                    final job = p.jobs[index];
                                    return _card(
                                      job,
                                      p.unavailable.contains(job.id),
                                    );
                                  }

                                  if (columns == 1) return card(start);
                                  return Row(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Expanded(child: card(start)),
                                      const SizedBox(
                                        width: AppAdaptiveTokens.lg,
                                      ),
                                      Expanded(
                                        child: start + 1 < p.jobs.length
                                            ? card(start + 1)
                                            : const SizedBox.shrink(),
                                      ),
                                    ],
                                  );
                                },
                              ),
                            ),
                            SliverPadding(
                              padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
                              sliver: SliverList.list(children: footer),
                            ),
                          ],
                        ),
                      );
                      return Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          if (hasPanel)
                            SizedBox(
                              width: 288,
                              child: SingleChildScrollView(
                                primary: false,
                                padding: const EdgeInsets.fromLTRB(
                                  16,
                                  16,
                                  8,
                                  24,
                                ),
                                child: Card(
                                  margin: EdgeInsets.zero,
                                  child: SectionEntry(
                                    identity: 'catalog-filters',
                                    adaptive: true,
                                    child: _filterFields(
                                      p,
                                      close: () {},
                                      inline: true,
                                    ),
                                  ),
                                ),
                              ),
                            ),
                          Expanded(
                            key: const ValueKey('catalog-results'),
                            child: results,
                          ),
                        ],
                      );
                    },
                  ),
                ),
              )
            else
              Expanded(
                child: RefreshIndicator(
                  onRefresh: () =>
                      ref.read(jobCatalogProvider.notifier).load(_view),
                  child: ListView(
                    key: ValueKey(_sessionRevision),
                    controller: _scroll(_view),
                    physics: const AlwaysScrollableScrollPhysics(),
                    keyboardDismissBehavior:
                        ScrollViewKeyboardDismissBehavior.onDrag,
                    padding: const EdgeInsets.only(bottom: 24),
                    children: [
                      ...header(),
                      Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 16),
                        child: _buildMobileResultsSection(p, feedback, footer),
                      ),
                    ],
                  ),
                ),
              ),
            if (_selected.isNotEmpty)
              SafeArea(
                top: false,
                child: Container(
                  padding: const EdgeInsets.fromLTRB(18, 10, 18, 10),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    border: Border(top: BorderSide(color: AppColors.border)),
                  ),
                  child: Row(
                    children: [
                      Semantics(
                        label:
                            '${_selected.length} de 2 oportunidades seleccionadas',
                        child: Text(
                          '${_selected.length}/2',
                          style: AppTextStyles.title,
                        ),
                      ),
                      IconButton(
                        tooltip: 'Limpiar selección',
                        onPressed: () => setState(_selected.clear),
                        icon: const Icon(Icons.close_rounded),
                      ),
                      Expanded(
                        child: FilledButton(
                          onPressed: _selected.length == 2 && !_comparing
                              ? _compare
                              : null,
                          child: Text(
                            _comparing ? 'Actualizando…' : 'Comparar',
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }

  Widget _quickFilter(IconData icon, String label, VoidCallback onTap) =>
      OutlinedButton.icon(
        onPressed: onTap,
        style: OutlinedButton.styleFrom(
          backgroundColor: Colors.white.withValues(alpha: .7),
          side: BorderSide(color: AppColors.border),
          padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 10),
        ),
        icon: Icon(icon, size: 16),
        label: Text(
          label,
          style: AppTextStyles.caption.copyWith(color: AppColors.textPrimary),
        ),
      );
  Widget _menuFilter(
    IconData icon,
    String label,
    Map<String, String> values,
    ValueChanged<String> select,
  ) => PopupMenuButton<String>(
    tooltip: label,
    onSelected: select,
    itemBuilder: (_) => [
      for (final e in values.entries)
        PopupMenuItem(value: e.key, child: Text(e.value)),
    ],
    child: ExcludeSemantics(
      excluding: kIsWeb,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 12),
        decoration: BoxDecoration(
          color: Colors.white.withValues(alpha: .7),
          border: Border.all(color: AppColors.border),
          borderRadius: BorderRadius.circular(20),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 16, color: _teal),
            const SizedBox(width: 6),
            Flexible(child: Text(label, style: AppTextStyles.caption)),
            const SizedBox(width: 5),
            const Icon(Icons.expand_more, size: 15),
          ],
        ),
      ),
    ),
  );
  Widget _card(StudentRecommendedJob j, bool unavailable) => Container(
    key: ValueKey('catalog-job-${j.id}'),
    margin: const EdgeInsets.only(bottom: 12),
    padding: const EdgeInsets.fromLTRB(16, 16, 16, 10),
    decoration: BoxDecoration(
      color: Colors.white,
      borderRadius: BorderRadius.circular(22),
      border: Border.all(
        color: _selected.containsKey(j.id) ? _teal : AppColors.border,
        width: _selected.containsKey(j.id) ? 1.5 : 1,
      ),
      boxShadow: [
        BoxShadow(
          color: _teal.withValues(alpha: .035),
          blurRadius: 16,
          offset: const Offset(0, 5),
        ),
      ],
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            PublicCompanyLink(
              companyId: j.companyId,
              name: j.companyName,
              child: Padding(
                padding: const EdgeInsets.only(right: 10, bottom: 8),
                child: CircleAvatar(
                  radius: 24,
                  backgroundColor: AppColors.primarySurface,
                  foregroundImage: j.companyLogoUrl.isNotEmpty
                      ? NetworkImage(j.companyLogoUrl)
                      : null,
                  child: Text(
                    j.companyInitials,
                    style: AppTextStyles.title.copyWith(color: _teal),
                  ),
                ),
              ),
            ),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  PublicCompanyLink(
                    companyId: j.companyId,
                    name: j.companyName,
                    child: Padding(
                      padding: const EdgeInsets.only(bottom: 5, top: 3),
                      child: Text(
                        j.companyName,
                        style: AppTextStyles.caption.copyWith(
                          color: _teal,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                  ),
                  Text(j.location, style: AppTextStyles.caption),
                ],
              ),
            ),
            IconButton(
              tooltip: j.saved ? 'Quitar de guardadas' : 'Guardar oportunidad',
              onPressed: _saving.contains(j.id) ? null : () => _save(j),
              icon: Icon(
                j.saved
                    ? Icons.bookmark_rounded
                    : Icons.bookmark_border_rounded,
                color: _teal,
              ),
            ),
          ],
        ),
        const SizedBox(height: 7),
        Text(
          j.title,
          style: AppTextStyles.poppins(
            size: 17,
            weight: FontWeight.w700,
            height: 1.3,
          ),
        ),
        const SizedBox(height: 11),
        Wrap(
          spacing: 7,
          runSpacing: 6,
          children: [
            _tag(j.opportunityTypeLabel, AppColors.primarySurface, _teal),
            _tag(j.modality, const Color(0xFFF1F4FA), AppColors.textSecondary),
            if (j.hasApplied)
              _tag('Ya postulada', AppColors.successSoft, AppColors.success),
          ],
        ),
        if (!unavailable) ...[
          const SizedBox(height: 14),
          Wrap(
            spacing: 14,
            runSpacing: 7,
            children: [
              _fact(Icons.event_outlined, catalogDate(j.applicationDeadline)),
              _fact(
                Icons.people_outline_rounded,
                j.isAcceptingApplications
                    ? '${j.availableSlots} ${j.availableSlots == 1 ? 'cupo disponible' : 'cupos disponibles'}'
                    : 'Sin nuevas postulaciones',
              ),
            ],
          ),
          if (_view == 'recommended' && j.matchReasons.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(top: 10),
              child: Text(
                j.matchReasons.first,
                style: AppTextStyles.caption.copyWith(color: _teal),
              ),
            ),
          const Divider(height: 25),
          Wrap(
            alignment: WrapAlignment.spaceBetween,
            crossAxisAlignment: WrapCrossAlignment.center,
            spacing: 8,
            runSpacing: 6,
            children: [
              FilterChip(
                backgroundColor: kIsWeb ? AppColors.primarySurface : _teal,
                selectedColor: kIsWeb ? AppAdaptiveTokens.focus : _teal,
                checkmarkColor: Colors.white,
                labelStyle: AppTextStyles.poppins(
                  size: 12,
                  color: kIsWeb && !_selected.containsKey(j.id)
                      ? AppAdaptiveTokens.focus
                      : Colors.white,
                  weight: FontWeight.w600,
                ),
                label: const Text('Comparar'),
                selected: _selected.containsKey(j.id),
                onSelected: (_) => _select(j),
              ),
              TextButton.icon(
                onPressed: () => _open(j),
                label: const Text('Ver detalles'),
                icon: const Icon(Icons.arrow_forward_rounded, size: 17),
              ),
            ],
          ),
        ] else
          const Padding(
            padding: EdgeInsets.only(top: 12, bottom: 8),
            child: Text(
              'Esta publicación ya no está disponible. Puedes quitarla de Guardadas.',
            ),
          ),
      ],
    ),
  );
  Widget _fact(IconData icon, String text) => Row(
    mainAxisSize: MainAxisSize.min,
    children: [
      Icon(icon, size: 15, color: AppColors.textSecondary),
      const SizedBox(width: 5),
      Flexible(child: Text(text, style: AppTextStyles.caption)),
    ],
  );
  Widget _tag(String label, Color bg, Color fg) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 5),
    decoration: BoxDecoration(
      color: bg,
      borderRadius: BorderRadius.circular(9),
    ),
    child: Text(
      label,
      style: AppTextStyles.poppins(
        size: 11,
        color: fg,
        weight: FontWeight.w500,
      ),
    ),
  );
  String _filterLabel(String key, String value) => switch (key) {
    'modality' =>
      {
            'REMOTE': 'Remoto',
            'HYBRID': 'Híbrido',
            'ON_SITE': 'Presencial',
          }[value] ??
          value,
    'opportunityType' => value == 'INTERNSHIP' ? 'Pasantías' : 'Empleos',
    'publishedWithinDays' => 'Últimos $value días',
    'acceptingOnly' =>
      value == 'true' ? 'Reciben postulaciones' : 'Incluir no disponibles',
    _ => value,
  };
  /// Construye la sección de resultados móvil con transición direccional
  /// suave entre filtros y crossfade de esqueleto a resultados.
  Widget _buildMobileResultsSection(
    CatalogPage p,
    List<Widget> feedback,
    List<Widget> footer,
  ) {
    final reduced = AppMotion.reduced(context);
    final sectionKey = ValueKey((_sessionRevision, _view));
    final loadingSkeletonOnly = p.loading && p.jobs.isEmpty;

    return AnimatedSwitcher(
      duration: reduced ? Duration.zero : const Duration(milliseconds: 280),
      switchInCurve: Curves.easeOutCubic,
      switchOutCurve: Curves.easeInCubic,
      layoutBuilder: (currentChild, previousChildren) => Stack(
        alignment: Alignment.topCenter,
        children: [
          ...previousChildren,
          ?currentChild,
        ],
      ),
      transitionBuilder: (child, animation) {
        if (reduced) return child;
        final isIncoming = child.key == sectionKey;
        final offset = Offset((isIncoming ? 0.06 : -0.04) * _tabDirection, 0);
        return FadeTransition(
          opacity: animation,
          child: SlideTransition(
            position: Tween<Offset>(
              begin: offset,
              end: Offset.zero,
            ).animate(
              CurvedAnimation(parent: animation, curve: Curves.easeOutCubic),
            ),
            child: child,
          ),
        );
      },
      child: KeyedSubtree(
        key: sectionKey,
        child: AnimatedSwitcher(
          duration: reduced
              ? Duration.zero
              : const Duration(milliseconds: 220),
          switchInCurve: Curves.easeOutCubic,
          switchOutCurve: Curves.easeInCubic,
          layoutBuilder: (currentChild, previousChildren) => Stack(
            alignment: Alignment.topCenter,
            children: [
              ...previousChildren,
              ?currentChild,
            ],
          ),
          child: Column(
            key: ValueKey(loadingSkeletonOnly),
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              ...feedback,
              for (final job in p.jobs)
                _card(job, p.unavailable.contains(job.id)),
              ...footer,
            ],
          ),
        ),
      ),
    );
  }

  Future<void> _filters(CatalogPage p) async {
    FocusScope.of(context).unfocus();
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      showDragHandle: true,
      backgroundColor: AppColors.background,
      sheetAnimationStyle: const AnimationStyle(
        duration: Duration(milliseconds: 340),
        reverseDuration: Duration(milliseconds: 260),
      ),
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      builder: (ctx) => _filterFields(p, close: () => Navigator.pop(ctx)),
    );
  }

  Widget _filterFields(
    CatalogPage p, {
    required VoidCallback close,
    bool inline = false,
  }) => _JobFilterDraft(
    key: ValueKey((
      _sessionRevision,
      _view,
      Uri(
        queryParameters: {
          for (final entry in p.query.entries)
            if (entry.key != 'search') entry.key: entry.value,
        },
      ).query,
    )),
    initial: p.query,
    builder: (draft, setModal) =>
        _buildFilterFields(p, draft, setModal, close, inline),
  );

  Widget _buildFilterFields(
    CatalogPage p,
    Map<String, String> draft,
    StateSetter setModal,
    VoidCallback close,
    bool inline,
  ) {
    Widget select(String key, String label, Map<String, String> values) {
      final current = draft[key] ?? '';
      return Padding(
        padding: const EdgeInsets.only(bottom: 22),
        child: DropdownButtonFormField<String>(
          key: ValueKey('$key:$current'),
          initialValue: values.containsKey(current) ? current : '',
          isExpanded: true,
          itemHeight: null,
          decoration: InputDecoration(
            labelText: label,
            floatingLabelBehavior: FloatingLabelBehavior.always,
            filled: true,
            fillColor: Colors.white,
            contentPadding: const EdgeInsets.symmetric(
              horizontal: 18,
              vertical: 19,
            ),
          ),
          items: values.entries
              .map(
                (e) => DropdownMenuItem(
                  value: e.key,
                  child: Text(e.value, softWrap: true),
                ),
              )
              .toList(),
          onChanged: (v) => setModal(() => draft[key] = v ?? ''),
        ),
      );
    }

    final fields = Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          'Filtrar oportunidades',
          style: Theme.of(context).textTheme.titleLarge,
        ),
        const SizedBox(height: 8),
        const Text('Elige lo que buscas. Puedes combinar varios campos.'),
        const SizedBox(height: 26),
        select('opportunityType', 'Tipo', {
          '': 'Todos',
          'INTERNSHIP': 'Pasantías',
          'VACANCY': 'Empleos',
        }),
        select('modality', 'Modalidad', {
          '': 'Todas',
          'ON_SITE': 'Presencial',
          'HYBRID': 'Híbrida',
          'REMOTE': 'Remota',
        }),
        Padding(
          padding: const EdgeInsets.only(bottom: 22),
          child: _CityFilterField(
            initialValue: draft['location'] ?? '',
            onChanged: (value) => draft['location'] = value,
          ),
        ),
        select('career', 'Carrera', {
          '': 'Todas',
          for (final c in institutionalCareers) c: c,
          if (p.major.isNotEmpty) p.major: p.major,
        }),
        TextButton(
          onPressed: p.major.isEmpty
              ? null
              : () => setModal(() => draft['career'] = p.major),
          child: Text(
            p.major.isEmpty
                ? 'Mi carrera no está disponible en el perfil'
                : 'Usar mi carrera',
          ),
        ),
        const SizedBox(height: 12),
        select('sector', 'Sector', {
          '': 'Todos',
          for (final s in p.sectors) s: s,
        }),
        select('publishedWithinDays', 'Publicación', {
          '': 'Cualquier fecha',
          '1': 'Últimas 24 horas',
          '7': 'Últimos 7 días',
          '30': 'Últimos 30 días',
        }),
        SwitchListTile(
          contentPadding: const EdgeInsets.symmetric(
            horizontal: 12,
            vertical: 10,
          ),
          tileColor: AppColors.primarySurface,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(18),
          ),
          title: const Text('Sólo reciben postulaciones'),
          value:
              (draft['acceptingOnly'] ??
                  (_view == 'saved' ? 'false' : 'true')) ==
              'true',
          onChanged: (v) => setModal(() => draft['acceptingOnly'] = '$v'),
        ),
        const SizedBox(height: 24),
        Wrap(
          runSpacing: 12,
          spacing: 12,
          children: [
            TextButton(
              onPressed: () {
                close();
                _query({for (final key in p.query.keys) key: ''});
              },
              child: const Text('Restablecer'),
            ),
            FilledButton(
              onPressed: () {
                close();
                _query({...draft}..remove('search'));
              },
              child: const Text('Aplicar filtros'),
            ),
          ],
        ),
      ],
    );
    return Padding(
      padding: EdgeInsets.fromLTRB(
        20,
        16,
        20,
        inline ? 16 : MediaQuery.viewInsetsOf(context).bottom + 16,
      ),
      child: inline ? fields : SingleChildScrollView(child: fields),
    );
  }
}

class _JobFilterDraft extends StatefulWidget {
  const _JobFilterDraft({
    super.key,
    required this.initial,
    required this.builder,
  });

  final Map<String, String> initial;
  final Widget Function(Map<String, String>, StateSetter) builder;

  @override
  State<_JobFilterDraft> createState() => _JobFilterDraftState();
}

class _JobFilterDraftState extends State<_JobFilterDraft> {
  late final draft = Map<String, String>.of(widget.initial);

  @override
  Widget build(BuildContext context) => widget.builder(draft, setState);
}

class _CityFilterField extends StatefulWidget {
  const _CityFilterField({required this.initialValue, required this.onChanged});
  final String initialValue;
  final ValueChanged<String> onChanged;
  @override
  State<_CityFilterField> createState() => _CityFilterFieldState();
}

class _CityFilterFieldState extends State<_CityFilterField> {
  late final TextEditingController controller;
  @override
  void initState() {
    super.initState();
    controller = TextEditingController(text: widget.initialValue);
  }

  @override
  void dispose() {
    controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => DepartmentLocationField(
    controller: controller,
    builder: (context, field, focus) => TextField(
      controller: field,
      focusNode: focus,
      decoration: const InputDecoration(labelText: 'Departamento o región'),
      onChanged: (value) => widget.onChanged(value.split(',').first.trim()),
    ),
    itemBuilder: (context, label) => ListTile(title: Text(label)),
    onSelected: (value) {
      controller.text = value;
      widget.onChanged(value.split(',').first.trim());
      FocusScope.of(context).unfocus();
    },
  );
}
