library;

import '../../../../core/services/push_notifications.dart';

import 'package:bolsa_trabajo_uam/core/widgets/institutional_surface.dart';
import 'package:bolsa_trabajo_uam/core/navigation_back.dart';
import '../../providers/company_insights_provider.dart';
import '../widgets/company_workspace_content.dart';

import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart' show kDebugMode, kIsWeb;
import 'package:bolsa_trabajo_uam/core/theme.dart';
import 'package:bolsa_trabajo_uam/core/widgets/dev_connection_sheet.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:go_router/go_router.dart';

import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/features/company/providers/company_profile_provider.dart';

class CompanySettingsScreen extends ConsumerStatefulWidget {
  const CompanySettingsScreen({super.key, this.initialCompanyName});

  final String? initialCompanyName;

  @override
  ConsumerState<CompanySettingsScreen> createState() =>
      _CompanySettingsScreenState();
}

class _CompanySettingsScreenState extends ConsumerState<CompanySettingsScreen> {
  bool _showNotifIconPop = false;
  bool _savingPreference = false;
  bool _loggingOut = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      setState(() => _showNotifIconPop = true);
    });
  }

  Future<void> _savePreference(String key, bool value) async {
    if (_savingPreference) return;
    final owner = ref.read(sessionProvider).asData?.value;
    setState(() => _savingPreference = true);
    try {
      await ref
          .read(companyNotificationPreferencesProvider.notifier)
          .saveSelection(key, value);
      if (mounted && ref.read(sessionProvider).asData?.value == owner) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              value
                  ? 'Recibirás estos avisos en tu buzón.'
                  : 'Estos avisos ya no aparecerán; los anteriores se conservan.',
            ),
          ),
        );
      }
    } catch (e) {
      if (mounted && ref.read(sessionProvider).asData?.value == owner) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'No se pudo guardar. Se conserva la preferencia anterior.',
            ),
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _savingPreference = false);
    }
  }

  Future<void> _logout() async {
    if (_loggingOut) return;
    final owner = ref.read(sessionProvider).asData?.value ?? '';
    setState(() => _loggingOut = true);
    try {
      final confirmed = await _showLogoutDialog();
      if (!confirmed || !mounted) return;
      final session = ref.read(sessionProvider.notifier);
      if (kIsWeb) {
        if (owner.isEmpty || !await session.logoutIfToken(owner)) return;
        if (!mounted || ref.read(sessionProvider).asData?.value != '') return;
      } else {
        if (owner.isEmpty || !await session.logoutIfToken(owner, revoke: true)) {
          return;
        }
      }
      if (mounted) context.go('/company-login');
    } on SessionUnavailable {
      if (mounted && !kIsWeb) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('No se pudo cerrar sesión. Intenta nuevamente.'),
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _loggingOut = false);
    }
  }

  Future<bool> _showLogoutDialog() async {
    return await showDialog<bool>(
          context: context,
          builder: (ctx) => AlertDialog(
            backgroundColor: Colors.white,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(18.r),
            ),
            title: Text(
              'Cerrar sesion?',
              style: AppTextStyles.poppins(
                size: 18.sp,
                weight: FontWeight.w700,
              ),
            ),
            content: Text(
              'Se cerrara tu sesion activa y deberas iniciar sesion nuevamente.',
              style: AppTextStyles.poppins(
                size: 13.sp,
                color: AppColors.textSecondary,
              ),
            ),
            actions: [
              TextButton(
                onPressed: () => Navigator.of(ctx).pop(false),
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
                onPressed: () => Navigator.of(ctx).pop(true),
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppColors.error,
                  foregroundColor: Colors.white,
                  elevation: 0,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(10.r),
                  ),
                ),
                child: Text(
                  'Cerrar sesion',
                  style: AppTextStyles.poppins(
                    size: 13.sp,
                    weight: FontWeight.w600,
                    color: Colors.white,
                  ),
                ),
              ),
            ],
          ),
        ) ??
        false;
  }

  void _showComingSoon() {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          'Proximamente disponible.',
          style: AppTextStyles.poppins(
            size: 13.sp,
            weight: FontWeight.w500,
            color: Colors.white,
          ),
        ),
        backgroundColor: AppColors.primary,
      ),
    );
  }

  Widget _buildSectionHeader(
    IconData icon,
    String title, {
    bool isNotification = false,
  }) {
    final defaultIcon = Icon(icon, color: const Color(0xFF0C7B84), size: 15.sp);

    final notifPopIcon = AnimatedScale(
      scale: _showNotifIconPop ? 1 : 0.72,
      duration: const Duration(milliseconds: 380),
      curve: Curves.easeOutBack,
      child: AnimatedOpacity(
        opacity: _showNotifIconPop ? 1 : 0,
        duration: const Duration(milliseconds: 280),
        child: Container(
          width: 26.w,
          height: 26.w,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            color: const Color(0xFFD2EFF2),
          ),
          child: Icon(icon, color: const Color(0xFF0A7F88), size: 15.sp),
        ),
      ),
    );

    return Row(
      children: [
        isNotification ? notifPopIcon : defaultIcon,
        SizedBox(width: 7.w),
        Text(
          title.toUpperCase(),
          style: AppTextStyles.poppins(
            size: 11.5.sp,
            weight: FontWeight.w700,
            color: AppColors.textSecondary,
            height: 1,
          ),
        ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    final profileAsync = ref.watch(companyProfileProvider);

    final resolvedCompanyName = profileAsync.maybeWhen(
      data: (profile) => profile.companyName.trim().isNotEmpty
          ? profile.companyName.trim()
          : (widget.initialCompanyName ?? 'Tu empresa'),
      orElse: () => widget.initialCompanyName ?? 'Tu empresa',
    );

    final resolvedRecruiterName = profileAsync.maybeWhen(
      data: (profile) => profile.contactName.trim().isNotEmpty
          ? profile.contactName.trim()
          : resolvedCompanyName,
      orElse: () => resolvedCompanyName,
    );

    final profilePictureUrl = profileAsync.maybeWhen(
      data: (profile) => profile.profilePictureUrl,
      orElse: () => null,
    );

    final isVerified = profileAsync.maybeWhen(
      data: (profile) => profile.approvalStatus.toUpperCase() == 'APPROVED',
      orElse: () => false,
    );

    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        toolbarHeight: (MediaQuery.textScalerOf(context).scale(32) * 2.2 + 12)
            .clamp(84.0, 164.0),
        flexibleSpace: SectionBackdrop(
          figure: SectionFigure.settings,
          child: const SizedBox.expand(),
        ),
        backgroundColor: AppColors.background,
        elevation: 0,
        scrolledUnderElevation: 0,
        titleSpacing: 8.w,
        leading: IconButton(
          onPressed: () => context.popOrGo('/company-dashboard'),
          icon: Icon(
            Icons.arrow_back_rounded,
            color: AppColors.primaryDark,
            size: 22.sp,
          ),
        ),
        title: Text('Configuración', style: AppTextStyles.pageTitle),
      ),
      body: SectionBackdrop(
        figure: SectionFigure.subtle,
        child: CompanyWorkspaceContent(
          maxWidth: 760,
          child: ListView(
            physics: const BouncingScrollPhysics(
              parent: AlwaysScrollableScrollPhysics(),
            ),
            padding: EdgeInsets.fromLTRB(10.w, 16.h, 10.w, 24.h),
            children: [
              if (!kIsWeb) const PushSettingsTile(),
              _TopCard(
                profilePictureUrl: profilePictureUrl,
                recruiterName: resolvedRecruiterName,
                roleLabel: 'Reclutador de "$resolvedCompanyName"',
                verified: isVerified,
              ).animate().fadeIn(duration: 260.ms).slideY(begin: 0.05, end: 0),
              SizedBox(height: 22.h),
              _buildSectionHeader(
                Icons.notifications_rounded,
                'Preferencias de notificaciones',
                isNotification: true,
              ).animate().fadeIn(delay: 70.ms, duration: 220.ms),
              SizedBox(height: 10.h),
              ref
                  .watch(companyNotificationPreferencesProvider)
                  .when(
                    loading: () =>
                        const Center(child: CircularProgressIndicator()),
                    error: (e, _) => TextButton(
                      onPressed: () => ref.invalidate(
                        companyNotificationPreferencesProvider,
                      ),
                      child: const Text(
                        'No se pudieron cargar los avisos. Reintentar',
                      ),
                    ),
                    data: (prefs) => _SettingsCard(
                      children: [
                        _SwitchRow(
                          title: 'Nuevos postulantes',
                          subtitle:
                              'Avisos dentro de la app cuando alguien se postula.',
                          value: prefs['newApplicants']!,
                          onChanged: _savingPreference
                              ? null
                              : (v) => _savePreference('newApplicants', v),
                        ),
                        _SwitchRow(
                          title: 'Aprobación de vacantes',
                          subtitle:
                              'Avisos dentro de la app al aprobar y publicar.',
                          value: prefs['jobApproval']!,
                          onChanged: _savingPreference
                              ? null
                              : (v) => _savePreference('jobApproval', v),
                        ),
                      ],
                    ),
                  ),
              SizedBox(height: 18.h),
              _buildSectionHeader(
                Icons.lock_rounded,
                'Seguridad',
              ).animate().fadeIn(delay: 150.ms, duration: 220.ms),
              SizedBox(height: 10.h),
              _SettingsCard(
                    children: [
                      _ActionRow(
                        icon: Icons.more_horiz_rounded,
                        title: 'Cambiar Contrasena',
                        iconBackgroundColor: const Color(0xFFD2EFF2),
                        iconColor: const Color(0xFF0A7F88),
                        onTap: () => context.push('/company-security-verify'),
                      ),
                    ],
                  )
                  .animate()
                  .fadeIn(delay: 180.ms, duration: 240.ms)
                  .slideX(begin: 0.04, end: 0),
              SizedBox(height: 18.h),
              _buildSectionHeader(
                Icons.info_rounded,
                'Informacion',
              ).animate().fadeIn(delay: 220.ms, duration: 220.ms),
              SizedBox(height: 10.h),
              _SettingsCard(
                    children: [
                      _ActionRow(
                        icon: Icons.description_outlined,
                        title: 'Terminos y Condiciones',
                        iconBackgroundColor: const Color(0xFFE7ECEA),
                        iconColor: const Color(0xFF58636B),
                        trailing: Icon(
                          Icons.open_in_new_rounded,
                          color: const Color(0xFFB8C1C8),
                          size: 18.sp,
                        ),
                        onTap: _showComingSoon,
                      ),
                      _ActionRow(
                        icon: Icons.privacy_tip_outlined,
                        title: 'Politica de Privacidad',
                        iconBackgroundColor: const Color(0xFFE7ECEA),
                        iconColor: const Color(0xFF58636B),
                        trailing: Icon(
                          Icons.open_in_new_rounded,
                          color: const Color(0xFFB8C1C8),
                          size: 18.sp,
                        ),
                        onTap: _showComingSoon,
                      ),
                      _ActionRow(
                        icon: Icons.help_outline_rounded,
                        title: 'Soporte',
                        iconBackgroundColor: const Color(0xFFE7ECEA),
                        iconColor: const Color(0xFF58636B),
                        onTap: _showComingSoon,
                      ),
                    ],
                  )
                  .animate()
                  .fadeIn(delay: 260.ms, duration: 240.ms)
                  .slideX(begin: 0.04, end: 0),
              if (kDebugMode) ...[
                SizedBox(height: 18.h),
                _buildSectionHeader(Icons.lan_outlined, 'Desarrollo'),
                SizedBox(height: 10.h),
                _SettingsCard(
                  children: [
                    _ActionRow(
                      icon: Icons.settings_ethernet_rounded,
                      title: 'Conexión de desarrollo',
                      iconBackgroundColor: const Color(0xFFD2EFF2),
                      iconColor: const Color(0xFF0A7F88),
                      onTap: () async {
                        await showDevConnectionSheet(context);
                        if (mounted) setState(() {});
                      },
                    ),
                  ],
                ),
              ],
              SizedBox(height: 20.h),
              SizedBox(
                    width: double.infinity,
                    height: 58.h,
                    child: ElevatedButton.icon(
                      onPressed: _loggingOut ? null : _logout,
                      style: ElevatedButton.styleFrom(
                        backgroundColor: const Color(0xFFF5D9D9),
                        elevation: 0,
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(14.r),
                        ),
                      ),
                      icon: Icon(
                        Icons.logout_rounded,
                        color: AppColors.error,
                        size: 18.sp,
                      ),
                      label: Text(
                        'Cerrar sesion',
                        style: AppTextStyles.poppins(
                          size: 15.sp,
                          weight: FontWeight.w700,
                          color: AppColors.error,
                        ),
                      ),
                    ),
                  )
                  .animate()
                  .fadeIn(delay: 310.ms, duration: 260.ms)
                  .slideY(begin: 0.05, end: 0),
              SizedBox(height: 20.h),
              Center(
                child: Text(
                  'UAM CONNECT V2.4.0 - FOR BUSINESS',
                  textAlign: TextAlign.center,
                  style: AppTextStyles.poppins(
                    size: 10.5.sp,
                    weight: FontWeight.w600,
                    color: const Color(0xFF9CA3AF),
                    height: 1,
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

class _TopCard extends StatelessWidget {
  const _TopCard({
    required this.profilePictureUrl,
    required this.recruiterName,
    required this.roleLabel,
    required this.verified,
  });

  final String? profilePictureUrl;
  final String recruiterName;
  final String roleLabel;
  final bool verified;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: EdgeInsets.all(18.r),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16.r),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.04),
            blurRadius: 16,
            offset: const Offset(0, 5),
          ),
        ],
      ),
      child: Row(
        children: [
          Container(
            width: 66.w,
            height: 66.w,
            padding: EdgeInsets.all(2.r),
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              border: Border.all(color: AppColors.primaryDark, width: 1.8),
            ),
            child: CircleAvatar(
              backgroundColor: AppColors.primaryDark.withValues(alpha: 0.14),
              backgroundImage:
                  (profilePictureUrl != null && profilePictureUrl!.isNotEmpty)
                  ? NetworkImage(profilePictureUrl!)
                  : null,
              child: (profilePictureUrl == null || profilePictureUrl!.isEmpty)
                  ? Icon(
                      Icons.business_rounded,
                      color: AppColors.primaryDark,
                      size: 26.sp,
                    )
                  : null,
            ),
          ),
          SizedBox(width: 14.w),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  recruiterName,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: AppTextStyles.poppins(
                    size: 17.sp,
                    weight: FontWeight.w700,
                  ),
                ),
                SizedBox(height: 1.h),
                Text(
                  roleLabel,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: AppTextStyles.poppins(
                    size: 12.sp,
                    color: AppColors.textSecondary,
                  ),
                ),
                SizedBox(height: 10.h),
                Container(
                  padding: EdgeInsets.symmetric(
                    horizontal: 10.w,
                    vertical: 5.h,
                  ),
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(999),
                    color: verified
                        ? const Color(0xFFD7F2F4)
                        : const Color(0xFFFFEDD5),
                  ),
                  child: Text(
                    verified ? 'EMPRESA VERIFICADA' : 'EMPRESA EN REVISION',
                    style: AppTextStyles.poppins(
                      size: 9.5.sp,
                      weight: FontWeight.w700,
                      color: verified
                          ? const Color(0xFF0D7F89)
                          : const Color(0xFF9A5800),
                      height: 1,
                    ),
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

class _SettingsCard extends StatelessWidget {
  const _SettingsCard({required this.children});

  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14.r),
      ),
      child: Column(
        children: [
          for (int i = 0; i < children.length; i++) ...[
            children[i],
            if (i != children.length - 1)
              Divider(
                height: 1,
                thickness: 1,
                color: AppColors.textDisabled
                    .withValues(alpha: 0.3)
                    .withValues(alpha: 0.8),
              ),
          ],
        ],
      ),
    );
  }
}

class _SwitchRow extends StatelessWidget {
  const _SwitchRow({
    required this.title,
    required this.subtitle,
    required this.value,
    required this.onChanged,
  });

  final String title;
  final String subtitle;
  final bool value;
  final ValueChanged<bool>? onChanged;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.fromLTRB(14.w, 14.h, 14.w, 14.h),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  title,
                  style: AppTextStyles.poppins(
                    size: 15.sp,
                    weight: FontWeight.w700,
                  ),
                ),
                SizedBox(height: 4.h),
                Text(
                  subtitle,
                  style: AppTextStyles.poppins(
                    size: 12.3.sp,
                    color: AppColors.textSecondary,
                  ),
                ),
              ],
            ),
          ),
          Switch.adaptive(
            value: value,
            activeThumbColor: AppColors.primaryDark,
            activeTrackColor: AppColors.primaryDark.withValues(alpha: 0.35),
            inactiveTrackColor: const Color(0xFFE5E7EB),
            onChanged: onChanged,
          ),
        ],
      ),
    );
  }
}

class _ActionRow extends StatelessWidget {
  const _ActionRow({
    required this.icon,
    required this.title,
    required this.onTap,
    this.iconBackgroundColor = const Color(0xFFD2EFF2),
    this.iconColor = AppColors.primaryDark,
    this.trailing,
  });

  final IconData icon;
  final String title;
  final VoidCallback onTap;
  final Color iconBackgroundColor;
  final Color iconColor;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      child: Padding(
        padding: EdgeInsets.fromLTRB(14.w, 16.h, 14.w, 16.h),
        child: Row(
          children: [
            Container(
              width: 36.w,
              height: 36.w,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: iconBackgroundColor,
              ),
              child: Icon(icon, color: iconColor, size: 17.sp),
            ),
            SizedBox(width: 12.w),
            Expanded(
              child: Text(
                title,
                style: AppTextStyles.poppins(
                  size: 15.5.sp,
                  weight: FontWeight.w600,
                ),
              ),
            ),
            trailing ??
                Icon(
                  Icons.chevron_right_rounded,
                  color: const Color(0xFFB8C1C8),
                  size: 19.sp,
                ),
          ],
        ),
      ),
    );
  }
}
