// Entrada independiente para QA. No importada por la aplicación de producto.
import 'package:bolsa_trabajo_uam/core/layout/adaptive_content.dart';
import 'package:bolsa_trabajo_uam/core/layout/app_breakpoints.dart';
import 'package:bolsa_trabajo_uam/core/motion.dart';
import 'package:bolsa_trabajo_uam/core/theme.dart';
import 'package:bolsa_trabajo_uam/core/theme/app_adaptive_theme.dart';
import 'package:bolsa_trabajo_uam/core/theme/app_adaptive_tokens.dart';
import 'package:bolsa_trabajo_uam/core/widgets/app_adaptive_controls.dart';
import 'package:bolsa_trabajo_uam/core/widgets/app_feedback_panel.dart';
import 'package:bolsa_trabajo_uam/core/widgets/app_metric_card.dart';
import 'package:bolsa_trabajo_uam/core/widgets/app_section_navigation.dart';
import 'package:bolsa_trabajo_uam/core/widgets/app_status_badge.dart';
import 'package:bolsa_trabajo_uam/core/widgets/institutional_surface.dart';
import 'package:flutter/material.dart';
import 'package:flutter/semantics.dart';
import 'package:google_fonts/google_fonts.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  GoogleFonts.config.allowRuntimeFetching = false;
  // La vista interna se abre con la semántica disponible para QA.
  SemanticsBinding.instance.ensureSemantics();
  runApp(const S02Catalog());
}

class S02Catalog extends StatelessWidget {
  const S02Catalog({super.key});

  @override
  Widget build(BuildContext context) => const MaterialApp(
    title: 'UAM Connect · Catálogo S02',
    debugShowCheckedModeBanner: false,
    home: _Catalog(),
  );
}

class _Catalog extends StatefulWidget {
  const _Catalog();

  @override
  State<_Catalog> createState() => _CatalogState();
}

class _CatalogState extends State<_Catalog> {
  static const _destinations = [
    AppSectionDestination('Vista general', Icons.dashboard_outlined),
    AppSectionDestination('Formularios', Icons.edit_note_rounded),
    AppSectionDestination('Estados', Icons.inbox_outlined),
  ];
  final _headingFocus = FocusNode(skipTraversal: true);
  final _headingKey = GlobalKey();
  final _scroll = ScrollController();
  int _selected = 0;
  bool _largeText = false;
  AppFeedbackKind _feedback = AppFeedbackKind.empty;

  @override
  void dispose() {
    _headingFocus.dispose();
    _scroll.dispose();
    super.dispose();
  }

  void _select(int index) {
    if (index == _selected) return;
    setState(() => _selected = index);
    if (_scroll.hasClients) _scroll.jumpTo(0);
  }

  void _skip() {
    _headingFocus.requestFocus();
    final target = _headingKey.currentContext;
    if (target != null) Scrollable.ensureVisible(target);
  }

  @override
  Widget build(BuildContext context) {
    final media = MediaQuery.of(context);
    return MediaQuery(
      data: _largeText
          ? media.copyWith(textScaler: TextScaler.linear(2))
          : media,
      child: LayoutBuilder(
        builder: (context, constraints) {
          final width = AppWidth.fromWidth(constraints.maxWidth);
          final reduced = AppMotion.reduced(context);
          final inlineNav = width.index < AppWidth.expanded.index;
          final nav = Semantics(
            container: true,
            explicitChildNodes: true,
            label: 'Navegación del catálogo',
            child: FocusTraversalGroup(
              child: AppSectionNavigation(
                width: width,
                destinations: _destinations,
                selected: _selected,
                onSelected: _select,
              ),
            ),
          );
          return Theme(
            data: AppAdaptiveTheme.data(width, reducedMotion: reduced),
            child: Scaffold(
              body: SafeArea(
                child: FocusTraversalGroup(
                  child: SingleChildScrollView(
                    controller: _scroll,
                    child: AdaptiveContent(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          _BrandBar(
                            largeText: _largeText,
                            onText: () =>
                                setState(() => _largeText = !_largeText),
                            onSkip: _skip,
                          ),
                          const Divider(height: 1),
                          const SizedBox(height: AppAdaptiveTokens.xl),
                          if (inlineNav) ...[
                            Align(alignment: Alignment.centerLeft, child: nav),
                            const SizedBox(height: AppAdaptiveTokens.xl),
                          ],
                          Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              if (!inlineNav) ...[
                                nav,
                                const SizedBox(width: AppAdaptiveTokens.xl),
                              ],
                              Expanded(
                                child: Builder(
                                  builder: (context) =>
                                      _body(context, width, reduced),
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: AppAdaptiveTokens.section),
                          const Divider(height: 1),
                          const SizedBox(height: AppAdaptiveTokens.lg),
                          const Text(
                            'UAM Connect · Entorno interno de muestra',
                          ),
                          const SizedBox(height: AppAdaptiveTokens.xl),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            ),
          );
        },
      ),
    );
  }

  Widget _body(BuildContext context, AppWidth width, bool reduced) {
    final heading = switch (_selected) {
      1 => 'Formularios',
      2 => 'Estados de interfaz',
      _ => 'Sistema de diseño',
    };
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SectionEntry(
          identity: _selected,
          adaptive: true,
          child: _Hero(
            title: heading,
            width: width,
            reduced: reduced,
            headingKey: _headingKey,
            focusNode: _headingFocus,
          ),
        ),
        const SizedBox(height: AppAdaptiveTokens.xl),
        SectionEntry(
          identity: _selected,
          order: 1,
          adaptive: true,
          child: switch (_selected) {
            1 => const AdaptiveContent(
              maxWidth: AppAdaptiveTokens.form,
              withGutter: false,
              child: _FormSample(),
            ),
            2 => _StateSample(
              kind: _feedback,
              onChanged: (value) => setState(() => _feedback = value),
            ),
            _ => const AdaptiveColumns(
              primary: _FormSample(),
              secondary: _OverviewSample(),
            ),
          },
        ),
      ],
    );
  }
}

class _BrandBar extends StatelessWidget {
  const _BrandBar({
    required this.largeText,
    required this.onText,
    required this.onSkip,
  });

  final bool largeText;
  final VoidCallback onText;
  final VoidCallback onSkip;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: AppAdaptiveTokens.lg),
    child: Wrap(
      spacing: AppAdaptiveTokens.xl,
      runSpacing: AppAdaptiveTokens.sm,
      alignment: WrapAlignment.spaceBetween,
      crossAxisAlignment: WrapCrossAlignment.center,
      children: [
        Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Image.asset(
              'assets/logos/logoapp.png',
              width: 38,
              height: 38,
              cacheWidth: 96,
              excludeFromSemantics: true,
            ),
            const SizedBox(width: AppAdaptiveTokens.md),
            Text('UAM Connect', style: Theme.of(context).textTheme.titleMedium),
          ],
        ),
        Wrap(
          spacing: AppAdaptiveTokens.sm,
          runSpacing: AppAdaptiveTokens.sm,
          children: [
            TextButton(
              onPressed: onSkip,
              child: const Text('Saltar al contenido'),
            ),
            OutlinedButton(
              onPressed: onText,
              child: Text(largeText ? 'Texto 100 %' : 'Texto 200 %'),
            ),
          ],
        ),
      ],
    ),
  );
}

class _Hero extends StatelessWidget {
  const _Hero({
    required this.title,
    required this.width,
    required this.reduced,
    required this.headingKey,
    required this.focusNode,
  });

  final String title;
  final AppWidth width;
  final bool reduced;
  final GlobalKey headingKey;
  final FocusNode focusNode;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final size = switch (width) {
      AppWidth.compact => 'Compacto',
      AppWidth.medium => 'Medio',
      AppWidth.expanded => 'Expandido',
      AppWidth.wide => 'Amplio',
    };
    return DecoratedBox(
      decoration: BoxDecoration(
        color: AppColors.primarySurface,
        border: Border.all(color: const Color(0xFFC8E2E5)),
        borderRadius: BorderRadius.circular(AppAdaptiveTokens.heroRadius),
      ),
      child: Padding(
        padding: const EdgeInsets.all(AppAdaptiveTokens.xl),
        child: AdaptiveColumns(
          primaryMin: 360,
          secondaryMin: 230,
          primary: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'LABORATORIO VISUAL  /  02',
                style: text.labelMedium?.copyWith(
                  color: AppAdaptiveTokens.focus,
                  letterSpacing: 1.4,
                ),
              ),
              const SizedBox(height: AppAdaptiveTokens.md),
              Focus(
                key: headingKey,
                focusNode: focusNode,
                child: Semantics(
                  header: true,
                  child: Text(title, style: AppTextStyles.pageTitle),
                ),
              ),
              const SizedBox(height: AppAdaptiveTokens.md),
              AdaptiveContent(
                maxWidth: AppAdaptiveTokens.reading,
                withGutter: false,
                child: Text(
                  'Piezas reutilizables para conectar talento y oportunidades en la UAM.',
                  style: text.bodyLarge?.copyWith(
                    color: AppAdaptiveTokens.mutedText,
                  ),
                ),
              ),
            ],
          ),
          secondary: DecoratedBox(
            decoration: BoxDecoration(
              color: AppAdaptiveTokens.focus,
              borderRadius: BorderRadius.circular(
                AppAdaptiveTokens.panelRadius,
              ),
            ),
            child: Padding(
              padding: const EdgeInsets.all(AppAdaptiveTokens.lg),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Icon(
                    Icons.space_dashboard_outlined,
                    color: AppColors.primaryLight,
                  ),
                  const SizedBox(height: AppAdaptiveTokens.sm),
                  Text(
                    size,
                    style: text.titleLarge?.copyWith(color: Colors.white),
                  ),
                  const SizedBox(height: AppAdaptiveTokens.xs),
                  Text(
                    reduced
                        ? 'Movimiento reducido'
                        : 'Composición por espacio disponible',
                    style: text.bodySmall?.copyWith(
                      color: const Color(0xFFD6F0F2),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _FormSample extends StatefulWidget {
  const _FormSample();

  @override
  State<_FormSample> createState() => _FormSampleState();
}

class _FormSampleState extends State<_FormSample> {
  final _form = GlobalKey<FormState>();
  final _name = FocusNode();
  final _field = TextEditingController();
  bool _loading = false;
  bool _saved = false;

  @override
  void dispose() {
    _name.dispose();
    _field.dispose();
    super.dispose();
  }

  void _submit() {
    if (_loading) return;
    if (!_form.currentState!.validate()) {
      _name.requestFocus();
      return;
    }
    setState(() {
      _loading = true;
      _saved = false;
    });
  }

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    return AppSurface(
      raised: true,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Semantics(
            header: true,
            child: Text('Nueva oportunidad', style: text.headlineSmall),
          ),
          const SizedBox(height: AppAdaptiveTokens.sm),
          Text(
            'Muestra de formulario con etiqueta, ayuda y validación.',
            style: text.bodyMedium,
          ),
          const SizedBox(height: AppAdaptiveTokens.xl),
          AdaptiveContent(
            maxWidth: AppAdaptiveTokens.fields,
            withGutter: false,
            alignment: Alignment.topLeft,
            child: Form(
              key: _form,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  AppFormField(
                    label: 'Nombre de la oportunidad',
                    hint: 'Ej. Asistente de proyectos',
                    help: 'Usa un título fácil de reconocer.',
                    controller: _field,
                    focusNode: _name,
                    enabled: !_loading,
                    validator: (value) => value == null || value.trim().isEmpty
                        ? 'Escribe el nombre de la oportunidad.'
                        : null,
                    textInputAction: TextInputAction.done,
                    onSubmitted: (_) => _submit(),
                  ),
                  const SizedBox(height: AppAdaptiveTokens.lg),
                  Wrap(
                    spacing: AppAdaptiveTokens.sm,
                    runSpacing: AppAdaptiveTokens.sm,
                    children: [
                      AppActionButton(
                        label: 'Guardar muestra',
                        onPressed: _submit,
                        loading: _loading,
                      ),
                      AppActionButton(
                        label: _loading ? 'Completar muestra' : 'Vista previa',
                        secondary: true,
                        onPressed: _loading
                            ? () => setState(() {
                                _loading = false;
                                _saved = true;
                              })
                            : null,
                      ),
                    ],
                  ),
                  if (_saved) ...[
                    const SizedBox(height: AppAdaptiveTokens.md),
                    Semantics(
                      liveRegion: true,
                      child: const Text('Muestra completada.'),
                    ),
                  ],
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _OverviewSample extends StatelessWidget {
  const _OverviewSample();

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      const AppMetricCard(
        title: 'Oportunidades de muestra',
        value: '24',
        icon: Icons.work_outline,
        adaptive: true,
      ),
      const SizedBox(height: AppAdaptiveTokens.lg),
      AppSurface(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Estados de publicación',
              style: Theme.of(context).textTheme.titleLarge,
            ),
            const SizedBox(height: AppAdaptiveTokens.md),
            const Wrap(
              spacing: AppAdaptiveTokens.sm,
              runSpacing: AppAdaptiveTokens.sm,
              children: [
                AppStatusBadge(status: 'ACTIVE', adaptive: true),
                AppStatusBadge(status: 'PENDING', adaptive: true),
                AppStatusBadge(status: 'DRAFT', adaptive: true),
                AppStatusBadge(status: 'CLOSED', adaptive: true),
                AppStatusBadge(status: 'REJECTED', adaptive: true),
              ],
            ),
          ],
        ),
      ),
    ],
  );
}

class _StateSample extends StatelessWidget {
  const _StateSample({required this.kind, required this.onChanged});

  final AppFeedbackKind kind;
  final ValueChanged<AppFeedbackKind> onChanged;

  static const labels = {
    AppFeedbackKind.loading: 'Carga',
    AppFeedbackKind.empty: 'Vacío',
    AppFeedbackKind.noResults: 'Sin resultados',
    AppFeedbackKind.denied: 'Sin permiso',
    AppFeedbackKind.error: 'Error',
    AppFeedbackKind.removed: 'Eliminado',
  };

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      Wrap(
        spacing: AppAdaptiveTokens.sm,
        runSpacing: AppAdaptiveTokens.sm,
        children: [
          for (final entry in labels.entries)
            Semantics(
              selected: kind == entry.key,
              child: OutlinedButton(
                onPressed: () => onChanged(entry.key),
                style: kind == entry.key
                    ? const ButtonStyle(
                        backgroundColor: WidgetStatePropertyAll(
                          AppAdaptiveTokens.pressedSurface,
                        ),
                      )
                    : null,
                child: Text(entry.value),
              ),
            ),
        ],
      ),
      const SizedBox(height: AppAdaptiveTokens.lg),
      AppFeedbackPanel(
        kind: kind,
        actionLabel: kind == AppFeedbackKind.error
            ? 'Reintentar muestra'
            : null,
        onAction: () => onChanged(AppFeedbackKind.empty),
      ),
    ],
  );
}
