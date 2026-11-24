import 'package:flutter/material.dart';
import '../../../../core/theme.dart';
import '../../../../core/theme/app_adaptive_tokens.dart';
import '../../../../core/widgets/app_adaptive_controls.dart';
import '../../data/company_applicant_model.dart';

/// La misma página de candidatos, con columnas cuando hay espacio suficiente.
/// Selección, favoritos y apertura siguen perteneciendo al workspace existente.
class CompanyCandidateTable extends StatelessWidget {
  const CompanyCandidateTable({
    super.key,
    required this.candidates,
    required this.selected,
    required this.favorites,
    required this.onSelect,
    required this.onFavorite,
    required this.onOpen,
    this.favoritesEnabled = true,
  });
  final List<CompanyApplicant> candidates;
  final Set<String> selected, favorites;
  final ValueChanged<String> onSelect, onFavorite;
  final ValueChanged<CompanyApplicant> onOpen;
  final bool favoritesEnabled;

  @override
  Widget build(BuildContext context) => AppSurface(
    child: Table(
      // La identidad de las filas cambia al filtrar/ordenar. Evita reutilizar
      // las celdas semánticas de otra página en RenderTable (SDK 3.44).
      key: ValueKey(candidates.map((a) => a.id).join('|')),
      columnWidths: const {
        0: FixedColumnWidth(52),
        1: FlexColumnWidth(3),
        2: FlexColumnWidth(3),
        3: FlexColumnWidth(2),
        4: FixedColumnWidth(124),
      },
      defaultVerticalAlignment: TableCellVerticalAlignment.middle,
      children: [
        TableRow(
          decoration: const BoxDecoration(color: AppColors.primarySurface),
          children: [
            for (final label in [
              '',
              'Candidato',
              'Formación',
              'Estado',
              'Acciones',
            ])
              Padding(
                padding: const EdgeInsets.symmetric(
                  horizontal: 8,
                  vertical: 14,
                ),
                child: Semantics(
                  header: label.isNotEmpty,
                  container: true,
                  child: Text(
                    label,
                    style: Theme.of(context).textTheme.labelLarge,
                  ),
                ),
              ),
          ],
        ),
        for (final a in candidates)
          TableRow(
            key: ValueKey('candidate-${a.id}'),
            decoration: BoxDecoration(
              color: selected.contains(a.id)
                  ? AppColors.primarySurface.withValues(alpha: .4)
                  : Colors.white,
              border: const Border(bottom: BorderSide(color: AppColors.border)),
            ),
            children: [
              Checkbox(
                value: selected.contains(a.id),
                semanticLabel: 'Comparar a ${a.fullName}',
                onChanged: (_) => onSelect(a.id),
              ),
              Padding(
                padding: const EdgeInsets.symmetric(
                  vertical: 12,
                  horizontal: 8,
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    TextButton(
                      onPressed: () => onOpen(a),
                      style: TextButton.styleFrom(
                        alignment: Alignment.centerLeft,
                        padding: const EdgeInsets.symmetric(
                          horizontal: 4,
                          vertical: 10,
                        ),
                      ),
                      child: Text(
                        a.fullName,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                    Text(
                      a.appliedAt == null
                          ? 'Sin fecha'
                          : '${a.appliedAt!.day}/${a.appliedAt!.month}/${a.appliedAt!.year}',
                      style: Theme.of(context).textTheme.bodySmall,
                    ),
                  ],
                ),
              ),
              Padding(
                padding: const EdgeInsets.all(8),
                child: Text(
                  a.major ?? 'Formación no indicada',
                  maxLines: 3,
                  overflow: TextOverflow.ellipsis,
                ),
              ),
              Padding(
                padding: const EdgeInsets.all(8),
                child: Text(
                  a.statusLabel,
                  style: const TextStyle(
                    color: AppAdaptiveTokens.focus,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
              Wrap(
                alignment: WrapAlignment.end,
                children: [
                  IconButton(
                    tooltip: favorites.contains(a.id)
                        ? 'Quitar a ${a.fullName} de favoritos'
                        : 'Marcar a ${a.fullName} favorito',
                    onPressed: favoritesEnabled ? () => onFavorite(a.id) : null,
                    icon: Icon(
                      favorites.contains(a.id)
                          ? Icons.star_rounded
                          : Icons.star_border_rounded,
                    ),
                  ),
                  IconButton(
                    tooltip: 'Evaluar a ${a.fullName}',
                    onPressed: () => onOpen(a),
                    icon: const Icon(Icons.arrow_forward_rounded),
                  ),
                ],
              ),
            ],
          ),
      ],
    ),
  );
}
