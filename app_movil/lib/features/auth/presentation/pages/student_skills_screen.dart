import 'package:bolsa_trabajo_uam/core/navigation_back.dart';
import 'package:bolsa_trabajo_uam/core/theme.dart';
import 'package:bolsa_trabajo_uam/core/utils/major_display.dart';
import 'package:bolsa_trabajo_uam/features/auth/presentation/providers/student_registration_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_preferences_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_profile_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_recommendations_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/utils/student_preference_options.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:go_router/go_router.dart';

import '../widgets/v2_public_welcome.dart';

class StudentSkillsScreen extends ConsumerStatefulWidget {
  const StudentSkillsScreen({super.key});

  @override
  ConsumerState<StudentSkillsScreen> createState() =>
      _StudentSkillsScreenState();
}

class _StudentSkillsScreenState extends ConsumerState<StudentSkillsScreen> {
  static const List<String> _modalities = studentModalityOptions;

  final TextEditingController _searchController = TextEditingController();
  final TextEditingController _customSkillController = TextEditingController();
  String _selectedGroup = 'Tecnologia';
  String _search = '';
  bool _savingSkills = false;
  String? _webError;
  final Map<String, List<String>> _customSkillsByGroup =
      <String, List<String>>{};

  static const Map<String, List<String>> _skillGroups = <String, List<String>>{
    'Tecnologia': <String>[
      'Flutter',
      'Dart',
      'React',
      'Node.js',
      'Java',
      'Python',
      'SQL',
      'Git',
      'APIs REST',
      'Soporte tecnico',
      'QA',
      'Figma',
    ],
    'Datos': <String>[
      'Excel',
      'Power BI',
      'SQL',
      'Analitica',
      'Investigacion',
      'Dashboards',
      'Estadistica',
      'Limpieza de datos',
    ],
    'Negocio': <String>[
      'Atencion al cliente',
      'Ventas',
      'Marketing',
      'Redaccion',
      'Presentaciones',
      'Gestion de proyectos',
      'Negociacion',
    ],
    'Soft skills': <String>[
      'Comunicacion',
      'Trabajo en equipo',
      'Liderazgo',
      'Proactividad',
      'Resolucion de problemas',
      'Organizacion',
      'Pensamiento critico',
    ],
  };

  @override
  void dispose() {
    _searchController.dispose();
    _customSkillController.dispose();
    super.dispose();
  }

  List<String> get _visibleSkills {
    final List<String> customSkills =
        _customSkillsByGroup[_selectedGroup] ?? <String>[];
    final List<String> baseSkills = _skillGroups[_selectedGroup] ?? <String>[];
    final int baseSlots = (baseSkills.length - customSkills.length)
        .clamp(0, baseSkills.length)
        .toInt();
    final List<String> source = <String>[
      ...customSkills,
      ...baseSkills.take(baseSlots),
    ];
    if (_search.isEmpty) {
      return source;
    }

    return source
        .where(
          (String skill) =>
              skill.toLowerCase().contains(_search.toLowerCase().trim()),
        )
        .toList();
  }

  Future<void> _showAddSkillDialog() async {
    _customSkillController.clear();

    await showDialog<void>(
      context: context,
      builder: (BuildContext dialogContext) {
        return AlertDialog(
          backgroundColor: AppColors.surface,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(24.r),
          ),
          title: Text(
            'Agregar skill',
            style: AppTextStyles.poppins(size: 19.sp, weight: FontWeight.w700),
          ),
          content: TextField(
            controller: _customSkillController,
            autofocus: true,
            textCapitalization: TextCapitalization.words,
            decoration: InputDecoration(
              hintText: 'Ej. UX Research',
              hintStyle: AppTextStyles.poppins(
                size: 13.sp,
                color: AppColors.textSecondary,
              ),
              filled: true,
              fillColor: AppColors.background,
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(16.r),
                borderSide: BorderSide(color: AppColors.border),
              ),
              enabledBorder: OutlineInputBorder(
                borderRadius: BorderRadius.circular(16.r),
                borderSide: BorderSide(color: AppColors.border),
              ),
              focusedBorder: OutlineInputBorder(
                borderRadius: BorderRadius.circular(16.r),
                borderSide: BorderSide(color: AppColors.primary, width: 1.4),
              ),
            ),
            onSubmitted: (_) => _addCustomSkill(dialogContext),
          ),
          actionsPadding: EdgeInsets.fromLTRB(18.w, 0, 18.w, 16.h),
          actions: <Widget>[
            TextButton(
              onPressed: dialogContext.pop,
              child: Text(
                'Cancelar',
                style: AppTextStyles.poppins(
                  size: 13.sp,
                  weight: FontWeight.w600,
                  color: AppColors.textSecondary,
                ),
              ),
            ),
            ElevatedButton(
              onPressed: () => _addCustomSkill(dialogContext),
              style: ElevatedButton.styleFrom(
                backgroundColor: AppColors.primary,
                foregroundColor: Colors.white,
                elevation: 0,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(14.r),
                ),
              ),
              child: Text(
                'Agregar',
                style: AppTextStyles.poppins(
                  size: 13.sp,
                  weight: FontWeight.w700,
                  color: Colors.white,
                ),
              ),
            ),
          ],
        );
      },
    );
  }

  void _addCustomSkill(BuildContext dialogContext) {
    final String skill = _customSkillController.text.trim();
    if (skill.length < 2) {
      return;
    }

    final List<String> existingSkills = <String>[
      ...(_skillGroups[_selectedGroup] ?? <String>[]),
      ...(_customSkillsByGroup[_selectedGroup] ?? <String>[]),
    ];
    final bool alreadyExists = existingSkills.any(
      (String item) => item.toLowerCase() == skill.toLowerCase(),
    );

    if (!alreadyExists) {
      setState(() {
        final List<String> nextCustomSkills = List<String>.from(
          _customSkillsByGroup[_selectedGroup] ?? <String>[],
        );
        nextCustomSkills.insert(0, skill);
        _customSkillsByGroup[_selectedGroup] = nextCustomSkills;
      });
    }

    final StudentPreferencesNotifier notifier = ref.read(
      studentPreferencesProvider.notifier,
    );
    if (!ref.read(studentPreferencesProvider).selectedSkills.contains(skill)) {
      notifier.toggleSkill(skill);
    }

    dialogContext.pop();
  }

  @override
  Widget build(BuildContext context) {
    final StudentRegistrationState registration = ref.watch(
      studentRegistrationProvider,
    );
    final StudentPreferencesState preferences = ref.watch(
      studentPreferencesProvider,
    );
    final String major = compactMajorName(registration.major);
    final bool canContinue = preferences.selectedSkills.length >= 3;

    if (kIsWeb) {
      return V2StudentSkillsView(
        major: major,
        groups: _skillGroups.keys.toList(),
        selectedGroup: _selectedGroup,
        onSelectGroup: (group) => setState(() => _selectedGroup = group),
        visibleSkills: _visibleSkills,
        selectedSkills: preferences.selectedSkills,
        onToggleSkill: (skill) =>
            ref.read(studentPreferencesProvider.notifier).toggleSkill(skill),
        modalities: _modalities,
        selectedModalities: preferences.preferredModalities,
        onToggleModality: (modality) => ref
            .read(studentPreferencesProvider.notifier)
            .toggleModality(modality),
        searchController: _searchController,
        onSearchChanged: (value) => setState(() => _search = value),
        onAddCustomSkill: _showAddSkillDialog,
        saving: _savingSkills,
        errorMessage: _webError,
        onBack: () => context.popOrGo('/student-dashboard'),
        onSave: () async {
          if (_savingSkills || !canContinue) return;
          setState(() {
            _savingSkills = true;
            _webError = null;
          });
          try {
            await ref
                .read(studentPreferencesProvider.notifier)
                .saveSkillsToProfile();
            ref.invalidate(studentProfileProvider);
            ref.invalidate(studentRecommendationsProvider);
            if (!context.mounted) return;
            context.go('/student-dashboard');
          } catch (_) {
            if (!mounted) return;
            setState(() {
              _savingSkills = false;
              _webError = 'No se pudo guardar tus skills en este momento.';
            });
          }
        },
      );
    }

    return Scaffold(
      backgroundColor: AppColors.background,
      body: Stack(
        children: <Widget>[
          Positioned(
            top: -70.h,
            right: -60.w,
            child: _GlowOrb(
              size: 180.r,
              color: AppColors.primary.withValues(alpha: 0.16),
            ),
          ),
          Positioned(
            bottom: -90.h,
            left: -40.w,
            child: _GlowOrb(
              size: 220.r,
              color: AppColors.info.withValues(alpha: 0.10),
            ),
          ),
          SafeArea(
            child: Column(
              children: <Widget>[
                Expanded(
                  child: CustomScrollView(
                    physics: const BouncingScrollPhysics(),
                    slivers: <Widget>[
                      SliverToBoxAdapter(
                        child: Padding(
                          padding: EdgeInsets.fromLTRB(20.w, 16.h, 20.w, 0),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: <Widget>[
                              Row(
                                children: <Widget>[
                                  _RoundIconButton(
                                    icon: Icons.arrow_back_rounded,
                                    onTap: () =>
                                        context.popOrGo('/student-dashboard'),
                                  ),
                                  const Spacer(),
                                  Container(
                                    padding: EdgeInsets.symmetric(
                                      horizontal: 12.w,
                                      vertical: 8.h,
                                    ),
                                    decoration: BoxDecoration(
                                      color: AppColors.surface,
                                      borderRadius: AppDecorations.pill,
                                      border: Border.all(
                                        color: AppColors.border,
                                      ),
                                    ),
                                    child: Text(
                                      '${preferences.selectedSkills.length} skills',
                                      style: AppTextStyles.poppins(
                                        size: 11.sp,
                                        weight: FontWeight.w700,
                                        color: AppColors.primaryDark,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                              SizedBox(height: 22.h),
                              Container(
                                    padding: EdgeInsets.all(20.w),
                                    decoration: BoxDecoration(
                                      gradient: AppDecorations.primaryGradient,
                                      borderRadius: BorderRadius.circular(28.r),
                                      boxShadow: AppDecorations.glowShadow,
                                    ),
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: <Widget>[
                                        Container(
                                          padding: EdgeInsets.symmetric(
                                            horizontal: 12.w,
                                            vertical: 8.h,
                                          ),
                                          decoration: BoxDecoration(
                                            color: Colors.white.withValues(
                                              alpha: 0.16,
                                            ),
                                            borderRadius: AppDecorations.pill,
                                          ),
                                          child: Row(
                                            mainAxisSize: MainAxisSize.min,
                                            children: <Widget>[
                                              Icon(
                                                Icons.auto_awesome_rounded,
                                                color: Colors.white,
                                                size: 14.sp,
                                              ),
                                              SizedBox(width: 8.w),
                                              Text(
                                                'Personaliza tu experiencia',
                                                style: AppTextStyles.poppins(
                                                  size: 11.sp,
                                                  weight: FontWeight.w700,
                                                  color: Colors.white,
                                                ),
                                              ),
                                            ],
                                          ),
                                        ),
                                        SizedBox(height: 18.h),
                                        Text(
                                          'Elige tus skills\nclave',
                                          style: AppTextStyles.poppins(
                                            size: 28.sp,
                                            weight: FontWeight.w700,
                                            color: Colors.white,
                                            height: 1.08,
                                          ),
                                        ),
                                        SizedBox(height: 10.h),
                                        Text(
                                          'Te recomendaremos vacantes con mejor match segun tu perfil academico, intereses y modalidad ideal.',
                                          style: AppTextStyles.poppins(
                                            size: 12.5.sp,
                                            color: Colors.white.withValues(
                                              alpha: 0.88,
                                            ),
                                          ),
                                        ),
                                        SizedBox(height: 18.h),
                                        Wrap(
                                          spacing: 10.w,
                                          runSpacing: 10.h,
                                          children: <Widget>[
                                            _InfoBadge(
                                              icon: Icons.school_rounded,
                                              label: major,
                                            ),
                                            const _InfoBadge(
                                              icon: Icons
                                                  .lightbulb_outline_rounded,
                                              label:
                                                  '5 a 15 skills recomendadas',
                                            ),
                                          ],
                                        ),
                                      ],
                                    ),
                                  )
                                  .animate()
                                  .fadeIn(duration: 300.ms)
                                  .slideY(begin: 0.06, end: 0),
                              SizedBox(height: 24.h),
                              Text(
                                'Explora por grupo',
                                style: AppTextStyles.poppins(
                                  size: 20.sp,
                                  weight: FontWeight.w700,
                                ),
                              ),
                              SizedBox(height: 12.h),
                              SizedBox(
                                height: 44.h,
                                child: ListView.separated(
                                  scrollDirection: Axis.horizontal,
                                  itemBuilder:
                                      (BuildContext context, int index) {
                                        final String group = _skillGroups.keys
                                            .elementAt(index);
                                        final bool isSelected =
                                            group == _selectedGroup;
                                        return GestureDetector(
                                          onTap: () {
                                            setState(() {
                                              _selectedGroup = group;
                                            });
                                          },
                                          child: AnimatedContainer(
                                            duration: const Duration(
                                              milliseconds: 220,
                                            ),
                                            padding: EdgeInsets.symmetric(
                                              horizontal: 16.w,
                                              vertical: 10.h,
                                            ),
                                            decoration: BoxDecoration(
                                              color: isSelected
                                                  ? AppColors.primary
                                                  : AppColors.surface,
                                              borderRadius: AppDecorations.pill,
                                              border: Border.all(
                                                color: isSelected
                                                    ? AppColors.primary
                                                    : AppColors.border,
                                              ),
                                            ),
                                            child: Text(
                                              group,
                                              style: AppTextStyles.poppins(
                                                size: 12.sp,
                                                weight: FontWeight.w600,
                                                color: isSelected
                                                    ? Colors.white
                                                    : AppColors.textSecondary,
                                              ),
                                            ),
                                          ),
                                        );
                                      },
                                  separatorBuilder: (_, ignoredIndex) =>
                                      SizedBox(width: 10.w),
                                  itemCount: _skillGroups.length,
                                ),
                              ),
                              SizedBox(height: 18.h),
                              Container(
                                padding: EdgeInsets.symmetric(horizontal: 16.w),
                                decoration: BoxDecoration(
                                  color: AppColors.surface,
                                  borderRadius: BorderRadius.circular(18.r),
                                  border: Border.all(color: AppColors.border),
                                ),
                                child: TextField(
                                  controller: _searchController,
                                  onChanged: (String value) {
                                    setState(() {
                                      _search = value;
                                    });
                                  },
                                  decoration: InputDecoration(
                                    border: InputBorder.none,
                                    icon: Icon(
                                      Icons.search_rounded,
                                      color: AppColors.textSecondary,
                                      size: 20.sp,
                                    ),
                                    hintText:
                                        'Buscar habilidad dentro de $_selectedGroup',
                                    hintStyle: AppTextStyles.poppins(
                                      size: 13.sp,
                                      color: AppColors.textSecondary,
                                    ),
                                  ),
                                ),
                              ),
                              SizedBox(height: 18.h),
                              _SectionCard(
                                title: 'Skills sugeridas',
                                subtitle:
                                    'Toca para construir un feed con mejor precision.',
                                action: _AddSkillButton(
                                  onTap: _showAddSkillDialog,
                                ),
                                child: Wrap(
                                  spacing: 10.w,
                                  runSpacing: 10.h,
                                  children: _visibleSkills
                                      .map(
                                        (String skill) => _SelectablePill(
                                          label: skill,
                                          selected: preferences.selectedSkills
                                              .contains(skill),
                                          onTap: () {
                                            ref
                                                .read(
                                                  studentPreferencesProvider
                                                      .notifier,
                                                )
                                                .toggleSkill(skill);
                                          },
                                        ),
                                      )
                                      .toList(),
                                ),
                              ),
                              SizedBox(height: 16.h),
                              _SectionCard(
                                title: 'Modalidad ideal',
                                subtitle:
                                    'Esto nos ayuda a ordenar mejor tus recomendaciones.',
                                child: Wrap(
                                  spacing: 10.w,
                                  runSpacing: 10.h,
                                  children: _modalities
                                      .map(
                                        (String modality) => _SelectablePill(
                                          label: modality,
                                          selected: preferences
                                              .preferredModalities
                                              .contains(modality),
                                          onTap: () {
                                            ref
                                                .read(
                                                  studentPreferencesProvider
                                                      .notifier,
                                                )
                                                .toggleModality(modality);
                                          },
                                        ),
                                      )
                                      .toList(),
                                ),
                              ),
                              SizedBox(height: 140.h),
                            ],
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
                Container(
                  padding: EdgeInsets.fromLTRB(20.w, 14.h, 20.w, 18.h),
                  decoration: BoxDecoration(
                    color: Colors.white.withValues(alpha: 0.98),
                    borderRadius: BorderRadius.vertical(
                      top: Radius.circular(28.r),
                    ),
                    boxShadow: <BoxShadow>[
                      BoxShadow(
                        color: Colors.black.withValues(alpha: 0.06),
                        blurRadius: 18.r,
                        offset: Offset(0, -6.h),
                      ),
                    ],
                  ),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: <Widget>[
                      Row(
                        children: <Widget>[
                          Expanded(
                            child: Text(
                              canContinue
                                  ? 'Tu perfil esta listo para recibir recomendaciones.'
                                  : 'Selecciona al menos 3 skills para continuar.',
                              style: AppTextStyles.poppins(
                                size: 12.sp,
                                color: AppColors.textSecondary,
                              ),
                            ),
                          ),
                        ],
                      ),
                      SizedBox(height: 12.h),
                      SizedBox(
                        width: double.infinity,
                        height: 54.h,
                        child: ElevatedButton(
                          onPressed: canContinue
                              ? () async {
                                  try {
                                    await ref
                                        .read(
                                          studentPreferencesProvider.notifier,
                                        )
                                        .saveSkillsToProfile();
                                    ref.invalidate(studentProfileProvider);
                                    ref.invalidate(
                                      studentRecommendationsProvider,
                                    );
                                    if (!context.mounted) return;
                                    context.go('/student-dashboard');
                                  } catch (_) {
                                    if (!context.mounted) return;
                                    ScaffoldMessenger.of(context).showSnackBar(
                                      SnackBar(
                                        content: Text(
                                          'No se pudo guardar tus skills en este momento.',
                                          style: AppTextStyles.poppins(
                                            size: 12.sp,
                                          ),
                                        ),
                                      ),
                                    );
                                  }
                                }
                              : null,
                          style: ElevatedButton.styleFrom(
                            backgroundColor: AppColors.primary,
                            foregroundColor: Colors.white,
                            disabledBackgroundColor: AppColors.buttonGrey
                                .withValues(alpha: 0.9),
                            elevation: 0,
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(18.r),
                            ),
                          ),
                          child: Text(
                            'Ver recomendaciones',
                            style: AppTextStyles.poppins(
                              size: 15.sp,
                              weight: FontWeight.w700,
                              color: Colors.white,
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _SectionCard extends StatelessWidget {
  const _SectionCard({
    required this.title,
    required this.subtitle,
    required this.child,
    this.action,
  });

  final String title;
  final String subtitle;
  final Widget child;
  final Widget? action;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: EdgeInsets.all(18.w),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(24.r),
        border: Border.all(color: AppColors.border.withValues(alpha: 0.8)),
        boxShadow: AppDecorations.cardShadow,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            children: <Widget>[
              Expanded(
                child: Text(
                  title,
                  style: AppTextStyles.poppins(
                    size: 17.sp,
                    weight: FontWeight.w700,
                  ),
                ),
              ),
              ?action,
            ],
          ),
          SizedBox(height: 6.h),
          Text(
            subtitle,
            style: AppTextStyles.poppins(
              size: 12.sp,
              color: AppColors.textSecondary,
            ),
          ),
          SizedBox(height: 16.h),
          child,
        ],
      ),
    );
  }
}

class _SelectablePill extends StatelessWidget {
  const _SelectablePill({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 180),
        padding: EdgeInsets.symmetric(horizontal: 14.w, vertical: 11.h),
        decoration: BoxDecoration(
          color: selected ? AppColors.primaryDark : AppColors.primarySurface,
          borderRadius: AppDecorations.pill,
          border: Border.all(
            color: selected ? AppColors.primaryDark : AppColors.primaryLight,
          ),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            if (selected) ...<Widget>[
              Icon(Icons.check_rounded, color: Colors.white, size: 16.sp),
              SizedBox(width: 6.w),
            ],
            Text(
              label,
              style: AppTextStyles.poppins(
                size: 12.sp,
                weight: FontWeight.w600,
                color: selected ? Colors.white : AppColors.primaryDark,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _AddSkillButton extends StatelessWidget {
  const _AddSkillButton({required this.onTap});

  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.transparent,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(999.r),
        child: Container(
          width: 34.w,
          height: 34.w,
          decoration: BoxDecoration(
            color: AppColors.primarySurface,
            shape: BoxShape.circle,
            border: Border.all(color: AppColors.primaryLight),
          ),
          child: Icon(
            Icons.add_rounded,
            color: AppColors.primaryDark,
            size: 20.sp,
          ),
        ),
      ),
    );
  }
}

class _InfoBadge extends StatelessWidget {
  const _InfoBadge({required this.icon, required this.label});

  final IconData icon;
  final String label;

  @override
  Widget build(BuildContext context) {
    final double maxWidth = MediaQuery.sizeOf(context).width - 88.w;

    return Container(
      constraints: BoxConstraints(maxWidth: maxWidth),
      padding: EdgeInsets.symmetric(horizontal: 12.w, vertical: 8.h),
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.14),
        borderRadius: AppDecorations.pill,
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: <Widget>[
          Icon(icon, color: Colors.white, size: 14.sp),
          SizedBox(width: 8.w),
          Flexible(
            child: Text(
              label,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: AppTextStyles.poppins(
                size: 11.sp,
                weight: FontWeight.w600,
                color: Colors.white,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _RoundIconButton extends StatelessWidget {
  const _RoundIconButton({required this.icon, required this.onTap});

  final IconData icon;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.transparent,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(999.r),
        child: Container(
          width: 42.w,
          height: 42.w,
          decoration: BoxDecoration(
            color: AppColors.surface,
            shape: BoxShape.circle,
            border: Border.all(color: AppColors.border),
          ),
          child: Icon(icon, size: 20.sp, color: AppColors.textPrimary),
        ),
      ),
    );
  }
}

class _GlowOrb extends StatelessWidget {
  const _GlowOrb({required this.size, required this.color});

  final double size;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return IgnorePointer(
      child: Container(
        width: size,
        height: size,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          gradient: RadialGradient(colors: <Color>[color, Colors.transparent]),
        ),
      ),
    );
  }
}
