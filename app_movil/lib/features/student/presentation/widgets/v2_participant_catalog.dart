import 'package:bolsa_trabajo_uam/core/constants/institutional_careers.dart';
import 'package:bolsa_trabajo_uam/core/layout/app_breakpoints.dart';
import 'package:bolsa_trabajo_uam/core/motion.dart';
import 'package:bolsa_trabajo_uam/core/theme/app_adaptive_tokens.dart';
import 'package:bolsa_trabajo_uam/core/theme/app_colors.dart';
import 'package:bolsa_trabajo_uam/core/theme/app_text_styles.dart';
import 'package:bolsa_trabajo_uam/core/widgets/department_location_field.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_recommendation_model.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/widgets/public_company_link.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/widgets/v2_participant_shell.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/job_catalog_provider.dart';
import 'package:flutter/material.dart';

/// Catálogo V2 de vacantes del participante (`PAR-02` Explorar y `PAR-03` Recomendadas / Guardadas).
/// Mantiene todos los contratos reales de consulta, guardado, paginación y comparación.
class V2ParticipantCatalogView extends StatelessWidget {
  const V2ParticipantCatalogView({
    super.key,
    required this.view,
    required this.page,
    required this.searchController,
    required this.scrollController,
    required this.sorts,
    required this.currentSort,
    required this.selectedForCompare,
    required this.savingIds,
    required this.comparing,
    required this.filterLabelBuilder,
    required this.dateLabelBuilder,
    required this.onChangeView,
    required this.onSearchChanged,
    required this.onSearchSubmitted,
    required this.onUpdateQuery,
    required this.onResetAllFilters,
    required this.onOpenFilterSheet,
    required this.onOpenJob,
    required this.onToggleSave,
    required this.onToggleCompare,
    required this.onClearCompare,
    required this.onRunCompare,
    required this.onLoadMore,
    required this.onRetry,
    required this.onRefresh,
    required this.onEditProfile,
  });

  final String view;
  final CatalogPage page;
  final TextEditingController searchController;
  final ScrollController scrollController;
  final Map<String, String> sorts;
  final String currentSort;
  final Map<String, StudentRecommendedJob> selectedForCompare;
  final Set<String> savingIds;
  final bool comparing;
  final String Function(String key, String value) filterLabelBuilder;
  final String Function(DateTime? date) dateLabelBuilder;
  final ValueChanged<String> onChangeView;
  final ValueChanged<String> onSearchChanged;
  final ValueChanged<String> onSearchSubmitted;
  final ValueChanged<Map<String, String>> onUpdateQuery;
  final VoidCallback onResetAllFilters;
  final VoidCallback onOpenFilterSheet;
  final ValueChanged<StudentRecommendedJob> onOpenJob;
  final ValueChanged<StudentRecommendedJob> onToggleSave;
  final ValueChanged<StudentRecommendedJob> onToggleCompare;
  final VoidCallback onClearCompare;
  final VoidCallback onRunCompare;
  final VoidCallback onLoadMore;
  final VoidCallback onRetry;
  final Future<void> Function() onRefresh;
  final VoidCallback onEditProfile;

  @override
  Widget build(BuildContext context) {
    final activeFilters = page.query.entries
        .where((e) => e.key != 'search' && e.key != 'sort')
        .toList();

    return Column(
      children: [
        Expanded(
          child: RefreshIndicator(
            onRefresh: onRefresh,
            color: AppAdaptiveTokens.v2Brand,
            child: LayoutBuilder(
              builder: (context, constraints) {
                final width = constraints.maxWidth;
                final appWidth = AppWidth.fromWidth(width);
                final isCompact = appWidth == AppWidth.compact;
                final largeText =
                    MediaQuery.textScalerOf(context).scale(16) > 22;
                final showLeftRail = width >= 940 && !largeText;

                return SingleChildScrollView(
                  controller: scrollController,
                  physics: const AlwaysScrollableScrollPhysics(),
                  keyboardDismissBehavior:
                      ScrollViewKeyboardDismissBehavior.onDrag,
                  padding: EdgeInsets.fromLTRB(
                    appWidth.gutter,
                    isCompact ? 16 : 24,
                    appWidth.gutter,
                    28,
                  ),
                  child: Align(
                    alignment: Alignment.topCenter,
                    child: ConstrainedBox(
                      constraints: const BoxConstraints(
                        maxWidth: AppAdaptiveTokens.content,
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          if (!isCompact) ...[
                            const V2ParticipantMintBanner(
                              eyebrow: 'EXPLORA  /  OPORTUNIDADES',
                              title:
                                  'Encuentra oportunidades que conectan contigo.',
                            ),
                            const SizedBox(height: 24),
                          ],
                          Text(
                            isCompact
                                ? 'ENCUENTRA TU OPORTUNIDAD'
                                : 'DESCUBRE TU SIGUIENTE PASO',
                            style: AppTextStyles.poppins(
                              size: 11.5,
                              weight: FontWeight.w600,
                              color: AppAdaptiveTokens.v2Action,
                              letterSpacing: 0.6,
                            ),
                          ),
                          const SizedBox(height: 4),
                          Text(
                            switch (view) {
                              'recommended' => 'Recomendadas para ti',
                              'saved' => 'Tus vacantes guardadas',
                              _ =>
                                isCompact
                                    ? 'Conecta con tu próximo reto'
                                    : 'Oportunidades que conectan contigo',
                            },
                            style: AppTextStyles.poppins(
                              size: isCompact ? 24 : 30,
                              weight: FontWeight.w700,
                              color: AppAdaptiveTokens.v2Ink,
                              height: 1.25,
                            ),
                          ),
                          if (!isCompact) ...[
                            const SizedBox(height: 4),
                            Text(
                              'Explora, guarda y compara vacantes para encontrar tu lugar.',
                              style: AppTextStyles.poppins(
                                size: 14,
                                color: AppAdaptiveTokens.v2Muted,
                              ),
                            ),
                          ],
                          const SizedBox(height: 18),
                          _CatalogViewTabs(
                            currentView: view,
                            compact: isCompact,
                            onSelected: onChangeView,
                          ),
                          if (view == 'recommended' &&
                              !page.loading &&
                              !page.hasProfile) ...[
                            const SizedBox(height: 14),
                            _ProfileNudgeBanner(onEditProfile: onEditProfile),
                          ],
                          const SizedBox(height: 16),
                          _CatalogSearchBox(
                            controller: searchController,
                            compact: isCompact,
                            onChanged: onSearchChanged,
                            onSubmit: onSearchSubmitted,
                          ),
                          if (selectedForCompare.isNotEmpty) ...[
                            const SizedBox(height: 14),
                            _InlineCompareBanner(
                              selectedCount: selectedForCompare.length,
                              comparing: comparing,
                              onClear: onClearCompare,
                              onCompare: onRunCompare,
                            ),
                          ],
                          const SizedBox(height: 20),
                          if (showLeftRail)
                            Row(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                SizedBox(
                                  width: 248,
                                  child: _DesktopFilterRail(
                                    page: page,
                                    hasActiveFilters:
                                        activeFilters.isNotEmpty ||
                                        searchController.text.trim().isNotEmpty,
                                    onUpdateQuery: onUpdateQuery,
                                    onReset: onResetAllFilters,
                                  ),
                                ),
                                const SizedBox(width: 24),
                                Expanded(
                                  child: _CatalogResultsColumn(
                                    view: view,
                                    page: page,
                                    sorts: sorts,
                                    currentSort: currentSort,
                                    activeFilters: activeFilters,
                                    showCompactFilterButton: false,
                                    isCompactCard: false,
                                    selectedForCompare: selectedForCompare,
                                    savingIds: savingIds,
                                    filterLabelBuilder: filterLabelBuilder,
                                    dateLabelBuilder: dateLabelBuilder,
                                    onUpdateQuery: onUpdateQuery,
                                    onResetAllFilters: onResetAllFilters,
                                    onOpenFilterSheet: onOpenFilterSheet,
                                    onChangeView: onChangeView,
                                    onOpenJob: onOpenJob,
                                    onToggleSave: onToggleSave,
                                    onToggleCompare: onToggleCompare,
                                    onLoadMore: onLoadMore,
                                    onRetry: onRetry,
                                  ),
                                ),
                              ],
                            )
                          else
                            _CatalogResultsColumn(
                              view: view,
                              page: page,
                              sorts: sorts,
                              currentSort: currentSort,
                              activeFilters: activeFilters,
                              showCompactFilterButton: true,
                              isCompactCard: isCompact,
                              selectedForCompare: selectedForCompare,
                              savingIds: savingIds,
                              filterLabelBuilder: filterLabelBuilder,
                              dateLabelBuilder: dateLabelBuilder,
                              onUpdateQuery: onUpdateQuery,
                              onResetAllFilters: onResetAllFilters,
                              onOpenFilterSheet: onOpenFilterSheet,
                              onChangeView: onChangeView,
                              onOpenJob: onOpenJob,
                              onToggleSave: onToggleSave,
                              onToggleCompare: onToggleCompare,
                              onLoadMore: onLoadMore,
                              onRetry: onRetry,
                            ),
                          const SizedBox(height: 22),
                          const V2ParticipantPrivacyFooter(),
                        ],
                      ),
                    ),
                  ),
                );
              },
            ),
          ),
        ),
      ],
    );
  }
}

class _CatalogViewTabs extends StatelessWidget {
  const _CatalogViewTabs({
    required this.currentView,
    required this.compact,
    required this.onSelected,
  });

  final String currentView;
  final bool compact;
  final ValueChanged<String> onSelected;

  @override
  Widget build(BuildContext context) {
    final items = [
      ('explore', 'Explorar'),
      ('recommended', 'Recomendadas'),
      ('saved', 'Guardadas'),
    ];

    if (compact) {
      return Container(
        padding: const EdgeInsets.all(4),
        decoration: BoxDecoration(
          color: AppColors.surface,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: AppAdaptiveTokens.v2Line),
        ),
        child: Row(
          children: [
            for (final (key, label) in items)
              Expanded(
                child: _TabPillButton(
                  label: label,
                  selected: currentView == key,
                  compact: true,
                  onTap: () => onSelected(key),
                ),
              ),
          ],
        ),
      );
    }

    return Wrap(
      spacing: 12,
      runSpacing: 8,
      children: [
        for (final (key, label) in items)
          _TabPillButton(
            label: label,
            selected: currentView == key,
            compact: false,
            onTap: () => onSelected(key),
          ),
      ],
    );
  }
}

class _TabPillButton extends StatelessWidget {
  const _TabPillButton({
    required this.label,
    required this.selected,
    required this.compact,
    required this.onTap,
  });

  final String label;
  final bool selected;
  final bool compact;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      selected: selected,
      child: Material(
        color: selected ? AppAdaptiveTokens.v2Tint : Colors.transparent,
        borderRadius: BorderRadius.circular(8),
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(8),
          child: Container(
            constraints: BoxConstraints(
              minWidth: compact ? 0 : 148,
              minHeight: 42,
            ),
            padding: EdgeInsets.symmetric(
              horizontal: compact ? 8 : 16,
              vertical: 10,
            ),
            alignment: Alignment.centerLeft,
            child: Center(
              widthFactor: compact ? null : 1,
              child: Text(
                label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: AppTextStyles.poppins(
                  size: compact ? 12.5 : 14,
                  weight: selected ? FontWeight.w600 : FontWeight.w500,
                  color: selected
                      ? AppAdaptiveTokens.v2Action
                      : AppAdaptiveTokens.v2Muted,
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _ProfileNudgeBanner extends StatelessWidget {
  const _ProfileNudgeBanner({required this.onEditProfile});

  final VoidCallback onEditProfile;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
      decoration: BoxDecoration(
        color: AppAdaptiveTokens.v2SurfaceSoft,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppAdaptiveTokens.v2SidebarBorder),
      ),
      child: Wrap(
        spacing: 12,
        runSpacing: 8,
        crossAxisAlignment: WrapCrossAlignment.center,
        alignment: WrapAlignment.spaceBetween,
        children: [
          Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(
                Icons.person_outline_rounded,
                size: 18,
                color: AppAdaptiveTokens.v2Action,
              ),
              const SizedBox(width: 8),
              Flexible(
                child: Text(
                  'Completa tu perfil para obtener motivos de afinidad',
                  style: AppTextStyles.poppins(
                    size: 12.5,
                    weight: FontWeight.w500,
                    color: AppAdaptiveTokens.v2Action,
                  ),
                ),
              ),
            ],
          ),
          OutlinedButton(
            onPressed: onEditProfile,
            style: OutlinedButton.styleFrom(
              foregroundColor: AppAdaptiveTokens.v2Action,
              side: const BorderSide(color: AppAdaptiveTokens.v2SidebarBorder),
              minimumSize: const Size(0, 38),
            ),
            child: const Text('Editar perfil'),
          ),
        ],
      ),
    );
  }
}

class _CatalogSearchBox extends StatelessWidget {
  const _CatalogSearchBox({
    required this.controller,
    required this.compact,
    required this.onChanged,
    required this.onSubmit,
  });

  final TextEditingController controller;
  final bool compact;
  final ValueChanged<String> onChanged;
  final ValueChanged<String> onSubmit;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: EdgeInsets.symmetric(
        horizontal: compact ? 12 : 16,
        vertical: compact ? 6 : 10,
      ),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppAdaptiveTokens.v2Line),
      ),
      child: Row(
        children: [
          const Icon(
            Icons.search_rounded,
            size: 20,
            color: AppAdaptiveTokens.v2Muted,
          ),
          const SizedBox(width: 10),
          Expanded(
            child: TextField(
              controller: controller,
              onChanged: onChanged,
              onSubmitted: onSubmit,
              style: AppTextStyles.poppins(
                size: 14,
                color: AppAdaptiveTokens.v2Ink,
              ),
              decoration: InputDecoration(
                hintText: compact
                    ? 'Puesto o empresa'
                    : 'Busca por puesto o empresa',
                hintStyle: AppTextStyles.poppins(
                  size: 14,
                  color: AppAdaptiveTokens.v2Muted,
                ),
                border: InputBorder.none,
                enabledBorder: InputBorder.none,
                focusedBorder: InputBorder.none,
                filled: false,
                isDense: true,
                contentPadding: const EdgeInsets.symmetric(vertical: 10),
              ),
            ),
          ),
          ValueListenableBuilder<TextEditingValue>(
            valueListenable: controller,
            builder: (context, value, _) {
              if (value.text.isEmpty) return const SizedBox.shrink();
              return IconButton(
                tooltip: 'Limpiar búsqueda',
                onPressed: () {
                  controller.clear();
                  onSubmit('');
                },
                icon: const Icon(
                  Icons.close_rounded,
                  size: 18,
                  color: AppAdaptiveTokens.v2Muted,
                ),
              );
            },
          ),
          if (!compact) ...[
            const SizedBox(width: 8),
            FilledButton(
              onPressed: () => onSubmit(controller.text),
              style: FilledButton.styleFrom(
                backgroundColor: AppAdaptiveTokens.v2Action,
                foregroundColor: AppColors.surface,
                minimumSize: const Size(0, 42),
                padding: const EdgeInsets.symmetric(
                  horizontal: 20,
                  vertical: 10,
                ),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(8),
                ),
              ),
              child: Text(
                'Buscar',
                style: AppTextStyles.poppins(
                  size: 13.5,
                  weight: FontWeight.w500,
                  color: AppColors.surface,
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class _DesktopFilterRail extends StatelessWidget {
  const _DesktopFilterRail({
    required this.page,
    required this.hasActiveFilters,
    required this.onUpdateQuery,
    required this.onReset,
  });

  final CatalogPage page;
  final bool hasActiveFilters;
  final ValueChanged<Map<String, String>> onUpdateQuery;
  final VoidCallback onReset;

  @override
  Widget build(BuildContext context) {
    final modality = page.query['modality'] ?? '';
    final oppType = page.query['opportunityType'] ?? '';
    final career = page.query['career'] ?? '';
    final sector = page.query['sector'] ?? '';
    final publishedWithin = page.query['publishedWithinDays'] ?? '';
    final location = page.query['location'] ?? '';

    void toggleField(String key, String value) {
      final current = page.query[key] ?? '';
      onUpdateQuery({key: current == value ? '' : value});
    }

    return Container(
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppAdaptiveTokens.v2Line),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              const Icon(
                Icons.filter_list_rounded,
                size: 20,
                color: AppAdaptiveTokens.v2Ink,
              ),
              const SizedBox(width: 8),
              Text(
                'Filtrar',
                style: AppTextStyles.poppins(
                  size: 17,
                  weight: FontWeight.w600,
                  color: AppAdaptiveTokens.v2Ink,
                ),
              ),
            ],
          ),
          const SizedBox(height: 18),
          _FilterSectionTitle('Modalidad'),
          const SizedBox(height: 6),
          for (final (code, label) in const [
            ('ON_SITE', 'Presencial'),
            ('HYBRID', 'Híbrido'),
            ('REMOTE', 'Remoto'),
          ])
            _FilterCheckRow(
              label: label,
              checked: modality == code,
              onTap: () => toggleField('modality', code),
            ),
          const SizedBox(height: 16),
          _FilterSectionTitle('Tipo de oportunidad'),
          const SizedBox(height: 6),
          for (final (code, label) in const [
            ('INTERNSHIP', 'Pasantía'),
            ('VACANCY', 'Empleo'),
          ])
            _FilterCheckRow(
              label: label,
              checked: oppType == code,
              onTap: () => toggleField('opportunityType', code),
            ),
          const SizedBox(height: 16),
          _FilterSectionTitle('Departamento'),
          const SizedBox(height: 6),
          OutlinedButton.icon(
            onPressed: () async {
              final picked = await DepartmentLocationField.pick(context);
              if (picked != null) {
                onUpdateQuery({'location': picked.split(',').first.trim()});
              }
            },
            style: OutlinedButton.styleFrom(
              alignment: Alignment.centerLeft,
              minimumSize: const Size(0, 40),
              padding: const EdgeInsets.symmetric(horizontal: 12),
              side: const BorderSide(color: AppAdaptiveTokens.v2Line),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(8),
              ),
            ),
            icon: const Icon(
              Icons.location_on_outlined,
              size: 16,
              color: AppAdaptiveTokens.v2Action,
            ),
            label: Text(
              location.isEmpty ? 'Todos' : location,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: AppTextStyles.poppins(
                size: 13,
                color: AppAdaptiveTokens.v2Ink,
              ),
            ),
          ),
          const SizedBox(height: 16),
          _FilterSectionTitle('Carrera'),
          const SizedBox(height: 6),
          _CompactDropdownFilter(
            value: career,
            values: {
              '': 'Todas',
              for (final c in institutionalCareers) c: c,
              if (page.major.isNotEmpty) page.major: page.major,
            },
            onChanged: (v) => onUpdateQuery({'career': v}),
          ),
          if (page.major.isNotEmpty)
            Align(
              alignment: Alignment.centerLeft,
              child: TextButton(
                onPressed: () => onUpdateQuery({'career': page.major}),
                style: TextButton.styleFrom(
                  padding: const EdgeInsets.symmetric(vertical: 2),
                ),
                child: Text(
                  'Usar mi carrera',
                  style: AppTextStyles.poppins(
                    size: 12,
                    weight: FontWeight.w500,
                    color: AppAdaptiveTokens.v2Action,
                  ),
                ),
              ),
            ),
          if (page.sectors.isNotEmpty) ...[
            const SizedBox(height: 12),
            _FilterSectionTitle('Sector'),
            const SizedBox(height: 6),
            _CompactDropdownFilter(
              value: sector,
              values: {
                '': 'Todos',
                for (final s in page.sectors) s: s,
              },
              onChanged: (v) => onUpdateQuery({'sector': v}),
            ),
          ],
          const SizedBox(height: 14),
          _FilterSectionTitle('Publicación'),
          const SizedBox(height: 6),
          _CompactDropdownFilter(
            value: publishedWithin,
            values: const {
              '': 'Cualquier fecha',
              '1': 'Últimas 24 horas',
              '7': 'Últimos 7 días',
              '30': 'Últimos 30 días',
            },
            onChanged: (v) => onUpdateQuery({'publishedWithinDays': v}),
          ),
          const SizedBox(height: 14),
          InkWell(
            onTap: hasActiveFilters ? onReset : null,
            borderRadius: BorderRadius.circular(8),
            child: Padding(
              padding: const EdgeInsets.symmetric(vertical: 6),
              child: Text(
                'Limpiar filtros',
                style: AppTextStyles.poppins(
                  size: 13.5,
                  weight: FontWeight.w500,
                  color: hasActiveFilters
                      ? AppAdaptiveTokens.v2Action
                      : AppAdaptiveTokens.v2Muted,
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _FilterSectionTitle extends StatelessWidget {
  const _FilterSectionTitle(this.text);

  final String text;

  @override
  Widget build(BuildContext context) {
    return Text(
      text,
      style: AppTextStyles.poppins(
        size: 13.5,
        weight: FontWeight.w600,
        color: AppAdaptiveTokens.v2Ink,
      ),
    );
  }
}

class _FilterCheckRow extends StatelessWidget {
  const _FilterCheckRow({
    required this.label,
    required this.checked,
    required this.onTap,
  });

  final String label;
  final bool checked;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      checked: checked,
      button: true,
      label: label,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(6),
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 6),
          child: Row(
            children: [
              Container(
                width: 19,
                height: 19,
                decoration: BoxDecoration(
                  color: checked
                      ? AppAdaptiveTokens.v2Action
                      : AppColors.surface,
                  borderRadius: BorderRadius.circular(4),
                  border: Border.all(
                    color: checked
                        ? AppAdaptiveTokens.v2Action
                        : AppAdaptiveTokens.v2Muted,
                    width: 1.3,
                  ),
                ),
                child: checked
                    ? const Icon(
                        Icons.check_rounded,
                        size: 14,
                        color: AppColors.surface,
                      )
                    : null,
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  label,
                  style: AppTextStyles.poppins(
                    size: 13.5,
                    color: AppAdaptiveTokens.v2Ink,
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

class _CompactDropdownFilter extends StatelessWidget {
  const _CompactDropdownFilter({
    required this.value,
    required this.values,
    required this.onChanged,
  });

  final String value;
  final Map<String, String> values;
  final ValueChanged<String> onChanged;

  @override
  Widget build(BuildContext context) {
    return DropdownButtonFormField<String>(
      key: ValueKey('rail-$value-${values.length}'),
      initialValue: values.containsKey(value) ? value : '',
      isExpanded: true,
      decoration: InputDecoration(
        isDense: true,
        filled: true,
        fillColor: AppColors.surface,
        contentPadding: const EdgeInsets.symmetric(
          horizontal: 12,
          vertical: 10,
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(8),
          borderSide: const BorderSide(color: AppAdaptiveTokens.v2Line),
        ),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(8),
          borderSide: const BorderSide(color: AppAdaptiveTokens.v2Line),
        ),
      ),
      items: values.entries
          .map(
            (e) => DropdownMenuItem(
              value: e.key,
              child: Text(
                e.value,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: AppTextStyles.poppins(size: 13),
              ),
            ),
          )
          .toList(),
      onChanged: (v) => onChanged(v ?? ''),
    );
  }
}

class _InlineCompareBanner extends StatelessWidget {
  const _InlineCompareBanner({
    required this.selectedCount,
    required this.comparing,
    required this.onClear,
    required this.onCompare,
  });

  final int selectedCount;
  final bool comparing;
  final VoidCallback onClear;
  final VoidCallback onCompare;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
      decoration: BoxDecoration(
        color: AppAdaptiveTokens.v2Tint,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppAdaptiveTokens.v2ParticipantCardBorder),
      ),
      child: Wrap(
        spacing: 12,
        runSpacing: 8,
        alignment: WrapAlignment.spaceBetween,
        crossAxisAlignment: WrapCrossAlignment.center,
        children: [
          Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                '$selectedCount/2 seleccionadas para comparar',
                style: AppTextStyles.poppins(
                  size: 13,
                  weight: FontWeight.w600,
                  color: AppAdaptiveTokens.v2Ink,
                ),
              ),
              const SizedBox(width: 6),
              IconButton(
                tooltip: 'Limpiar selección',
                onPressed: onClear,
                icon: const Icon(Icons.close_rounded, size: 18),
              ),
            ],
          ),
          FilledButton(
            onPressed: selectedCount == 2 && !comparing ? onCompare : null,
            style: FilledButton.styleFrom(
              backgroundColor: AppAdaptiveTokens.v2Action,
              foregroundColor: AppColors.surface,
              minimumSize: const Size(0, 40),
            ),
            child: Text(comparing ? 'Actualizando…' : 'Comparar'),
          ),
        ],
      ),
    );
  }
}

class _CatalogResultsColumn extends StatelessWidget {
  const _CatalogResultsColumn({
    required this.view,
    required this.page,
    required this.sorts,
    required this.currentSort,
    required this.activeFilters,
    required this.showCompactFilterButton,
    required this.isCompactCard,
    required this.selectedForCompare,
    required this.savingIds,
    required this.filterLabelBuilder,
    required this.dateLabelBuilder,
    required this.onUpdateQuery,
    required this.onResetAllFilters,
    required this.onOpenFilterSheet,
    required this.onChangeView,
    required this.onOpenJob,
    required this.onToggleSave,
    required this.onToggleCompare,
    required this.onLoadMore,
    required this.onRetry,
  });

  final String view;
  final CatalogPage page;
  final Map<String, String> sorts;
  final String currentSort;
  final List<MapEntry<String, String>> activeFilters;
  final bool showCompactFilterButton;
  final bool isCompactCard;
  final Map<String, StudentRecommendedJob> selectedForCompare;
  final Set<String> savingIds;
  final String Function(String key, String value) filterLabelBuilder;
  final String Function(DateTime? date) dateLabelBuilder;
  final ValueChanged<Map<String, String>> onUpdateQuery;
  final VoidCallback onResetAllFilters;
  final VoidCallback onOpenFilterSheet;
  final ValueChanged<String> onChangeView;
  final ValueChanged<StudentRecommendedJob> onOpenJob;
  final ValueChanged<StudentRecommendedJob> onToggleSave;
  final ValueChanged<StudentRecommendedJob> onToggleCompare;
  final VoidCallback onLoadMore;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    final totalLabel = page.loading && page.jobs.isEmpty
        ? 'Buscando ofertas…'
        : '${page.total} ${page.total == 1 ? 'oportunidad' : 'oportunidades'}';

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Wrap(
          alignment: WrapAlignment.spaceBetween,
          crossAxisAlignment: WrapCrossAlignment.center,
          spacing: 12,
          runSpacing: 8,
          children: [
            Text(
              totalLabel,
              style: AppTextStyles.poppins(
                size: isCompactCard ? 14 : 18,
                weight: FontWeight.w600,
                color: AppAdaptiveTokens.v2Ink,
              ),
            ),
            Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                if (showCompactFilterButton) ...[
                  OutlinedButton.icon(
                    onPressed: onOpenFilterSheet,
                    style: OutlinedButton.styleFrom(
                      backgroundColor: AppColors.surface,
                      side: const BorderSide(color: AppAdaptiveTokens.v2Line),
                      minimumSize: const Size(0, 40),
                    ),
                    icon: Badge(
                      isLabelVisible: activeFilters.isNotEmpty,
                      label: Text('${activeFilters.length}'),
                      child: const Icon(
                        Icons.tune_rounded,
                        size: 16,
                        color: AppAdaptiveTokens.v2Ink,
                      ),
                    ),
                    label: Text(
                      'Filtrar',
                      style: AppTextStyles.poppins(
                        size: 13,
                        weight: FontWeight.w500,
                        color: AppAdaptiveTokens.v2Ink,
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                ],
                PopupMenuButton<String>(
                  tooltip: 'Ordenar ofertas',
                  onSelected: (v) => onUpdateQuery({'sort': v}),
                  itemBuilder: (_) => [
                    for (final e in sorts.entries)
                      PopupMenuItem(
                        value: e.key,
                        child: Row(
                          children: [
                            Icon(
                              e.key == currentSort
                                  ? Icons.check_circle_rounded
                                  : Icons.circle_outlined,
                              size: 17,
                              color: AppAdaptiveTokens.v2Action,
                            ),
                            const SizedBox(width: 10),
                            Flexible(child: Text(e.value)),
                          ],
                        ),
                      ),
                  ],
                  child: Padding(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 6,
                      vertical: 8,
                    ),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(
                          sorts[currentSort] ?? 'Más recientes',
                          style: AppTextStyles.poppins(
                            size: 13.5,
                            weight: FontWeight.w500,
                            color: AppAdaptiveTokens.v2Muted,
                          ),
                        ),
                        const SizedBox(width: 4),
                        const Icon(
                          Icons.south_rounded,
                          size: 15,
                          color: AppAdaptiveTokens.v2Muted,
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ],
        ),
        if (showCompactFilterButton && activeFilters.isNotEmpty) ...[
          const SizedBox(height: 10),
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: [
              for (final e in activeFilters)
                InputChip(
                  label: Text(filterLabelBuilder(e.key, e.value)),
                  onDeleted: () => onUpdateQuery({e.key: ''}),
                ),
              TextButton(
                onPressed: onResetAllFilters,
                child: const Text('Limpiar filtros'),
              ),
            ],
          ),
        ],
        const SizedBox(height: 14),
        if (page.error != null) ...[
          Container(
            padding: const EdgeInsets.all(20),
            decoration: BoxDecoration(
              color: AppColors.error.withValues(alpha: 0.06),
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: AppColors.error.withValues(alpha: 0.2)),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(page.error!, style: AppTextStyles.body),
                const SizedBox(height: 10),
                OutlinedButton(
                  onPressed: onRetry,
                  child: const Text('Reintentar'),
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
        ],
        if (page.loading && page.jobs.isEmpty)
          const _CatalogSkeletonList()
        else if (page.error == null && page.jobs.isEmpty)
          _CatalogEmptyState(
            isSavedView: view == 'saved',
            hasEmptyQuery: page.query.isEmpty,
            onExplore: () => onChangeView('explore'),
            onClearFilters: onResetAllFilters,
          )
        else ...[
          for (final job in page.jobs) ...[
            _V2CatalogJobCard(
              job: job,
              view: view,
              compact: isCompactCard,
              unavailable: page.unavailable.contains(job.id),
              saving: savingIds.contains(job.id),
              selectedForCompare: selectedForCompare.containsKey(job.id),
              dateLabel: dateLabelBuilder(job.applicationDeadline),
              onOpen: () => onOpenJob(job),
              onToggleSave: () => onToggleSave(job),
              onToggleCompare: () => onToggleCompare(job),
            ),
            const SizedBox(height: 14),
          ],
          if (page.jobs.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(top: 6),
              child: Wrap(
                alignment: WrapAlignment.spaceBetween,
                crossAxisAlignment: WrapCrossAlignment.center,
                spacing: 12,
                runSpacing: 10,
                children: [
                  Text(
                    'Mostrando 1–${page.jobs.length} de ${page.total}',
                    style: AppTextStyles.poppins(
                      size: 12,
                      color: AppAdaptiveTokens.v2Muted,
                    ),
                  ),
                  if (page.page < page.totalPages)
                    isCompactCard
                        ? SizedBox(
                            width: double.infinity,
                            child: FilledButton(
                              onPressed: page.loading ? null : onLoadMore,
                              style: FilledButton.styleFrom(
                                backgroundColor: AppAdaptiveTokens.v2Action,
                                foregroundColor: AppColors.surface,
                                minimumSize: const Size(0, 44),
                              ),
                              child: Text(
                                page.loading
                                    ? 'Cargando…'
                                    : 'Siguiente página',
                              ),
                            ),
                          )
                        : TextButton(
                            onPressed: page.loading ? null : onLoadMore,
                            child: Text(
                              page.loading
                                  ? 'Cargando…'
                                  : 'Cargar más resultados  →',
                              style: AppTextStyles.poppins(
                                size: 13.5,
                                weight: FontWeight.w500,
                                color: AppAdaptiveTokens.v2Action,
                              ),
                            ),
                          ),
                ],
              ),
            ),
        ],
      ],
    );
  }
}

class _V2CatalogJobCard extends StatelessWidget {
  const _V2CatalogJobCard({
    required this.job,
    required this.view,
    required this.compact,
    required this.unavailable,
    required this.saving,
    required this.selectedForCompare,
    required this.dateLabel,
    required this.onOpen,
    required this.onToggleSave,
    required this.onToggleCompare,
  });

  final StudentRecommendedJob job;
  final String view;
  final bool compact;
  final bool unavailable;
  final bool saving;
  final bool selectedForCompare;
  final String dateLabel;
  final VoidCallback onOpen;
  final VoidCallback onToggleSave;
  final VoidCallback onToggleCompare;

  @override
  Widget build(BuildContext context) {
    final slotsText = job.isAcceptingApplications
        ? '${job.availableSlots} ${job.availableSlots == 1 ? 'cupo disponible' : 'cupos disponibles'}'
        : 'Sin nuevas postulaciones';

    return Container(
      key: ValueKey('catalog-job-${job.id}'),
      padding: EdgeInsets.all(compact ? 16 : 22),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(
          color: selectedForCompare
              ? AppAdaptiveTokens.v2Brand
              : AppAdaptiveTokens.v2Line,
          width: selectedForCompare ? 1.5 : 1,
        ),
      ),
      child: compact
          ? _buildCompactCard(slotsText)
          : _buildDesktopCard(slotsText, context),
    );
  }

  Widget _buildDesktopCard(String slotsText, BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) {
        final stackActions =
            constraints.maxWidth < 540 ||
            MediaQuery.textScalerOf(context).scale(14) > 20;

        final infoBlock = Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            PublicCompanyLink(
              companyId: job.companyId,
              name: job.companyName,
              child: Container(
                width: 48,
                height: 48,
                decoration: BoxDecoration(
                  color: AppAdaptiveTokens.v2Tint,
                  borderRadius: BorderRadius.circular(12),
                ),
                alignment: Alignment.center,
                clipBehavior: Clip.antiAlias,
                child: job.companyLogoUrl.isNotEmpty
                    ? Image.network(
                        job.companyLogoUrl,
                        width: 48,
                        height: 48,
                        fit: BoxFit.cover,
                        errorBuilder: (_, _, _) => const Icon(
                          Icons.business_outlined,
                          color: AppAdaptiveTokens.v2Action,
                          size: 22,
                        ),
                      )
                    : const Icon(
                        Icons.business_outlined,
                        color: AppAdaptiveTokens.v2Action,
                        size: 22,
                      ),
              ),
            ),
            const SizedBox(width: 18),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    job.title,
                    style: AppTextStyles.poppins(
                      size: 17,
                      weight: FontWeight.w600,
                      color: AppAdaptiveTokens.v2Ink,
                      height: 1.35,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Wrap(
                    spacing: 6,
                    runSpacing: 4,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    children: [
                      PublicCompanyLink(
                        companyId: job.companyId,
                        name: job.companyName,
                        child: Text(
                          job.companyName,
                          style: AppTextStyles.poppins(
                            size: 13.5,
                            weight: FontWeight.w500,
                            color: AppAdaptiveTokens.v2Action,
                          ),
                        ),
                      ),
                      if (job.location.isNotEmpty)
                        Text(
                          '· ${job.location}',
                          style: AppTextStyles.poppins(
                            size: 13.5,
                            color: AppAdaptiveTokens.v2Muted,
                          ),
                        ),
                    ],
                  ),
                  const SizedBox(height: 4),
                  if (unavailable)
                    Text(
                      'Esta publicación ya no está disponible. Puedes quitarla de Guardadas.',
                      style: AppTextStyles.poppins(
                        size: 12.5,
                        color: AppAdaptiveTokens.v2Muted,
                      ),
                    )
                  else ...[
                    Text(
                      '${job.modality} · ${job.opportunityTypeLabel} · $slotsText · $dateLabel',
                      style: AppTextStyles.poppins(
                        size: 12,
                        color: AppAdaptiveTokens.v2Muted,
                      ),
                    ),
                    if (view == 'recommended' && job.matchReasons.isNotEmpty)
                      Padding(
                        padding: const EdgeInsets.only(top: 6),
                        child: Text(
                          job.matchReasons.first,
                          style: AppTextStyles.poppins(
                            size: 12,
                            weight: FontWeight.w500,
                            color: AppAdaptiveTokens.v2Action,
                          ),
                        ),
                      ),
                  ],
                  if (job.hasApplied || !unavailable) ...[
                    const SizedBox(height: 10),
                    Wrap(
                      spacing: 8,
                      runSpacing: 6,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      children: [
                        if (job.hasApplied)
                          Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 9,
                              vertical: 4,
                            ),
                            decoration: BoxDecoration(
                              color: AppColors.successSoft,
                              borderRadius: BorderRadius.circular(8),
                            ),
                            child: Text(
                              'Ya postulada',
                              style: AppTextStyles.poppins(
                                size: 11,
                                weight: FontWeight.w600,
                                color: AppAdaptiveTokens.successText,
                              ),
                            ),
                          ),
                        if (!unavailable)
                          FilterChip(
                            label: const Text('Comparar'),
                            selected: selectedForCompare,
                            backgroundColor: AppAdaptiveTokens.v2SurfaceSoft,
                            selectedColor: AppAdaptiveTokens.v2Action,
                            checkmarkColor: AppColors.surface,
                            labelStyle: AppTextStyles.poppins(
                              size: 12,
                              weight: FontWeight.w600,
                              color: selectedForCompare
                                  ? AppColors.surface
                                  : AppAdaptiveTokens.v2Action,
                            ),
                            onSelected: (_) => onToggleCompare(),
                          ),
                      ],
                    ),
                  ],
                ],
              ),
            ),
          ],
        );

        final actions = Column(
          crossAxisAlignment: stackActions
              ? CrossAxisAlignment.stretch
              : CrossAxisAlignment.end,
          children: [
            FilledButton(
              onPressed: onOpen,
              style: FilledButton.styleFrom(
                backgroundColor: AppAdaptiveTokens.v2Action,
                foregroundColor: AppColors.surface,
                minimumSize: const Size(148, 42),
                padding: const EdgeInsets.symmetric(
                  horizontal: 18,
                  vertical: 10,
                ),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(8),
                ),
              ),
              child: Text(
                'Ver vacante',
                style: AppTextStyles.poppins(
                  size: 13.5,
                  weight: FontWeight.w500,
                  color: AppColors.surface,
                ),
              ),
            ),
            const SizedBox(height: 6),
            TextButton.icon(
              onPressed: saving ? null : onToggleSave,
              style: TextButton.styleFrom(
                foregroundColor: AppAdaptiveTokens.v2Action,
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
              ),
              icon: Icon(
                job.saved
                    ? Icons.bookmark_rounded
                    : Icons.bookmark_border_rounded,
                size: 16,
              ),
              label: Text(
                job.saved ? 'Guardada' : 'Guardar para después',
                style: AppTextStyles.poppins(
                  size: 12,
                  weight: FontWeight.w500,
                  color: AppAdaptiveTokens.v2Action,
                ),
              ),
            ),
          ],
        );

        if (stackActions) {
          return Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [infoBlock, const SizedBox(height: 14), actions],
          );
        }

        return Row(
          crossAxisAlignment: CrossAxisAlignment.center,
          children: [
            Expanded(child: infoBlock),
            const SizedBox(width: 20),
            actions,
          ],
        );
      },
    );
  }

  Widget _buildCompactCard(String slotsText) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
              decoration: BoxDecoration(
                color: AppAdaptiveTokens.v2Tint,
                borderRadius: BorderRadius.circular(999),
              ),
              child: Text(
                job.opportunityTypeLabel,
                style: AppTextStyles.poppins(
                  size: 11,
                  weight: FontWeight.w600,
                  color: AppAdaptiveTokens.v2Action,
                ),
              ),
            ),
            const Spacer(),
            IconButton(
              tooltip: job.saved
                  ? 'Quitar de guardadas'
                  : 'Guardar oportunidad',
              onPressed: saving ? null : onToggleSave,
              icon: Icon(
                job.saved
                    ? Icons.bookmark_rounded
                    : Icons.bookmark_border_rounded,
                color: AppAdaptiveTokens.v2Action,
              ),
            ),
          ],
        ),
        const SizedBox(height: 6),
        Text(
          job.title,
          style: AppTextStyles.poppins(
            size: 16,
            weight: FontWeight.w600,
            color: AppAdaptiveTokens.v2Ink,
            height: 1.3,
          ),
        ),
        const SizedBox(height: 4),
        Wrap(
          spacing: 6,
          children: [
            PublicCompanyLink(
              companyId: job.companyId,
              name: job.companyName,
              child: Text(
                job.companyName,
                style: AppTextStyles.poppins(
                  size: 13,
                  weight: FontWeight.w500,
                  color: AppAdaptiveTokens.v2Action,
                ),
              ),
            ),
            if (job.location.isNotEmpty)
              Text(
                '· ${job.location}',
                style: AppTextStyles.poppins(
                  size: 13,
                  color: AppAdaptiveTokens.v2Muted,
                ),
              ),
          ],
        ),
        const SizedBox(height: 4),
        if (!unavailable)
          Text(
            '${job.modality} · ${job.opportunityTypeLabel} · $slotsText',
            style: AppTextStyles.poppins(
              size: 12,
              color: AppAdaptiveTokens.v2Muted,
            ),
          )
        else
          Text(
            'Esta publicación ya no está disponible. Puedes quitarla de Guardadas.',
            style: AppTextStyles.poppins(
              size: 12,
              color: AppAdaptiveTokens.v2Muted,
            ),
          ),
        if (!unavailable) ...[
          const SizedBox(height: 10),
          Align(
            alignment: Alignment.centerLeft,
            child: FilterChip(
              label: const Text('Comparar'),
              selected: selectedForCompare,
              backgroundColor: AppAdaptiveTokens.v2SurfaceSoft,
              selectedColor: AppAdaptiveTokens.v2Action,
              checkmarkColor: AppColors.surface,
              labelStyle: AppTextStyles.poppins(
                size: 12,
                weight: FontWeight.w600,
                color: selectedForCompare
                    ? AppColors.surface
                    : AppAdaptiveTokens.v2Action,
              ),
              onSelected: (_) => onToggleCompare(),
            ),
          ),
        ],
        const SizedBox(height: 12),
        FilledButton(
          onPressed: onOpen,
          style: FilledButton.styleFrom(
            backgroundColor: AppAdaptiveTokens.v2Action,
            foregroundColor: AppColors.surface,
            minimumSize: const Size(0, 44),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(8),
            ),
          ),
          child: const Text('Ver vacante'),
        ),
      ],
    );
  }
}

class _CatalogSkeletonList extends StatelessWidget {
  const _CatalogSkeletonList();

  @override
  Widget build(BuildContext context) {
    final reduced = AppMotion.reduced(context);
    return AnimatedOpacity(
      duration: reduced ? Duration.zero : AppMotion.interaction,
      opacity: 0.75,
      child: Column(
        children: List.generate(3, (index) {
          return Container(
            margin: const EdgeInsets.only(bottom: 14),
            padding: const EdgeInsets.all(22),
            decoration: BoxDecoration(
              color: AppColors.surface,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: AppAdaptiveTokens.v2Line),
            ),
            child: Row(
              children: [
                Container(
                  width: 48,
                  height: 48,
                  decoration: BoxDecoration(
                    color: AppAdaptiveTokens.v2Tint,
                    borderRadius: BorderRadius.circular(12),
                  ),
                ),
                const SizedBox(width: 16),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Container(
                        height: 15,
                        width: 240,
                        decoration: BoxDecoration(
                          color: AppAdaptiveTokens.v2Canvas,
                          borderRadius: BorderRadius.circular(6),
                        ),
                      ),
                      const SizedBox(height: 8),
                      Container(
                        height: 12,
                        width: 170,
                        decoration: BoxDecoration(
                          color: AppAdaptiveTokens.v2Canvas,
                          borderRadius: BorderRadius.circular(6),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          );
        }),
      ),
    );
  }
}

class _CatalogEmptyState extends StatelessWidget {
  const _CatalogEmptyState({
    required this.isSavedView,
    required this.hasEmptyQuery,
    required this.onExplore,
    required this.onClearFilters,
  });

  final bool isSavedView;
  final bool hasEmptyQuery;
  final VoidCallback onExplore;
  final VoidCallback onClearFilters;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(28),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppAdaptiveTokens.v2Line),
      ),
      child: Column(
        children: [
          Container(
            width: 52,
            height: 52,
            decoration: BoxDecoration(
              color: AppAdaptiveTokens.v2Tint,
              borderRadius: BorderRadius.circular(14),
            ),
            child: Icon(
              isSavedView
                  ? Icons.bookmarks_outlined
                  : Icons.travel_explore_rounded,
              size: 28,
              color: AppAdaptiveTokens.v2Action,
            ),
          ),
          const SizedBox(height: 14),
          Text(
            isSavedView
                ? 'Tu selección empieza aquí'
                : 'Aún no encontramos esa oportunidad',
            style: AppTextStyles.poppins(
              size: 16,
              weight: FontWeight.w600,
              color: AppAdaptiveTokens.v2Ink,
            ),
            textAlign: TextAlign.center,
          ),
          const SizedBox(height: 6),
          Text(
            isSavedView
                ? 'Toca el marcador de una oferta para volver a ella desde este espacio.'
                : 'Prueba otra palabra o ajusta tus filtros para ampliar la búsqueda.',
            style: AppTextStyles.poppins(
              size: 13,
              color: AppAdaptiveTokens.v2Muted,
            ),
            textAlign: TextAlign.center,
          ),
          const SizedBox(height: 16),
          OutlinedButton(
            onPressed: isSavedView && hasEmptyQuery ? onExplore : onClearFilters,
            style: OutlinedButton.styleFrom(
              foregroundColor: AppAdaptiveTokens.v2Action,
              side: const BorderSide(color: AppAdaptiveTokens.v2SidebarBorder),
              minimumSize: const Size(0, 42),
            ),
            child: Text(
              isSavedView && hasEmptyQuery
                  ? 'Explorar ofertas'
                  : 'Limpiar filtros',
            ),
          ),
        ],
      ),
    );
  }
}
