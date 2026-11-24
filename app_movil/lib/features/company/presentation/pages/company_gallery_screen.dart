import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart' show kIsWeb;
import '../widgets/company_workspace_content.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';
import '../../../../core/theme.dart';
import '../../../../core/models/company_photo.dart';
import '../../../../core/providers/session_provider.dart';
import '../../../../core/navigation_back.dart';
import '../../../../core/services/auth_error_handler.dart';
import '../../../../core/widgets/institutional_surface.dart';
import '../../../../core/widgets/content_skeleton.dart';
import '../../../../core/widgets/company_photo_gallery.dart';
import '../../providers/company_gallery_provider.dart';
import '../../providers/company_profile_provider.dart';

class CompanyGalleryScreen extends ConsumerStatefulWidget {
  const CompanyGalleryScreen({super.key});
  @override
  ConsumerState<CompanyGalleryScreen> createState() =>
      _CompanyGalleryScreenState();
}

class _CompanyGalleryScreenState extends ConsumerState<CompanyGalleryScreen> {
  bool _busy = false;
  final _addPhotoFocus = FocusNode();
  final _removeFocus = <String, FocusNode>{};

  @override
  void dispose() {
    _addPhotoFocus.dispose();
    for (final focus in _removeFocus.values) {
      focus.dispose();
    }
    super.dispose();
  }

  void _restoreFocus(FocusNode? node, String? owner) {
    if (!kIsWeb || node == null) return;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted &&
          !_busy &&
          ref.read(sessionProvider).asData?.value == owner &&
          ModalRoute.of(context)?.isCurrent == true &&
          node.context != null &&
          node.canRequestFocus) {
        node.requestFocus();
      }
    });
  }

  void _feedback(String text) =>
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(text)));
  Future<void> _upload() async {
    if (_busy) return;
    final owner = ref.read(sessionProvider).asData?.value;
    setState(() => _busy = true);
    try {
      final file = await ImagePicker().pickImage(
        source: ImageSource.gallery,
        maxWidth: 1600,
        imageQuality: 90,
      );
      if (file == null ||
          !mounted ||
          ref.read(sessionProvider).asData?.value != owner) {
        return;
      }
      var caption = '';
      final result = await showDialog<String>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: const Text('Agregar a la galería'),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'La imagen formará parte de la presentación pública de tu empresa.',
                ),
                const SizedBox(height: 22),
                TextField(
                  maxLength: 120,
                  onChanged: (value) => caption = value,
                  decoration: const InputDecoration(
                    labelText: 'Descripción de la foto',
                    hintText: 'Tu equipo, oficinas o una actividad',
                    helperText: 'Opcional',
                  ),
                ),
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx),
              child: const Text('Cancelar'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(ctx, caption.trim()),
              child: const Text('Agregar foto'),
            ),
          ],
        ),
      );
      if (result == null ||
          !mounted ||
          ref.read(sessionProvider).asData?.value != owner) {
        return;
      }
      await ref.read(companyGalleryProvider.notifier).upload(file, result);
      if (mounted && ref.read(sessionProvider).asData?.value == owner) {
        _feedback('La foto se agregó a la galería de tu empresa.');
      }
    } catch (error) {
      if (mounted && ref.read(sessionProvider).asData?.value == owner) {
        _feedback(
          authAwareMessage(
            error,
            fallback:
                'No pudimos agregar la foto. Elige una imagen JPG o PNG de hasta 2 MB.',
          ),
        );
      }
    } finally {
      if (mounted) {
        setState(() => _busy = false);
        _restoreFocus(_addPhotoFocus, owner);
      }
    }
  }

  Future<void> _remove(CompanyPhoto photo) async {
    if (_busy) return;
    final owner = ref.read(sessionProvider).asData?.value;
    var removed = false;
    setState(() => _busy = true);
    try {
      final confirmed = await showDialog<bool>(
        context: context,
        requestFocus: kIsWeb ? true : null,
        builder: (ctx) => AlertDialog(
          title: const Text('¿Quitar esta foto?'),
          content: const Text(
            'Dejará de aparecer en el perfil público de tu empresa.',
          ),
          actions: [
            TextButton(
              autofocus: kIsWeb,
              onPressed: () => Navigator.pop(ctx, false),
              child: const Text('Cancelar'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(ctx, true),
              child: const Text('Quitar foto'),
            ),
          ],
        ),
      );
      if (confirmed != true ||
          !mounted ||
          ref.read(sessionProvider).asData?.value != owner) {
        return;
      }
      await ref.read(companyGalleryProvider.notifier).remove(photo.id);
      removed = true;
      if (mounted && ref.read(sessionProvider).asData?.value == owner) {
        _feedback('La foto dejó de aparecer en tu galería.');
      }
    } catch (error) {
      if (mounted && ref.read(sessionProvider).asData?.value == owner) {
        _feedback(
          authAwareMessage(
            error,
            fallback: 'No pudimos quitar la foto. Vuelve a intentarlo.',
          ),
        );
      }
    } finally {
      if (mounted) {
        setState(() => _busy = false);
        if (removed && kIsWeb) {
          _restoreFocus(_addPhotoFocus, owner);
          WidgetsBinding.instance.addPostFrameCallback((_) {
            if (mounted) _removeFocus.remove(photo.id)?.dispose();
          });
        } else {
          _restoreFocus(_removeFocus[photo.id], owner);
        }
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(companyGalleryProvider);
    final name =
        ref.watch(companyProfileProvider).asData?.value.companyName ??
        'tu empresa';
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        title: const FittedBox(fit: BoxFit.scaleDown, child: Text('Galería')),
        leading: BackButton(
          onPressed: () => context.popOrGo('/company-profile'),
        ),
        actions: [
          if (kIsWeb)
            IconButton(
              tooltip: 'Actualizar galería',
              onPressed: _busy || state.isLoading
                  ? null
                  : () => ref.invalidate(companyGalleryProvider),
              icon: const Icon(Icons.refresh),
            ),
        ],
      ),
      body: SectionBackdrop(
        figure: SectionFigure.subtle,
        child: CompanyWorkspaceContent(
          maxWidth: 960,
          child: state.when(
            loading: () => const ContentSkeleton(layout: SkeletonLayout.cards),
            error: (_, _) => Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      'No pudimos cargar tu galería',
                      style: AppTextStyles.heading2,
                      textAlign: TextAlign.center,
                    ),
                    const SizedBox(height: 16),
                    FilledButton(
                      onPressed: () => ref.invalidate(companyGalleryProvider),
                      child: const Text('Reintentar'),
                    ),
                  ],
                ),
              ),
            ),
            data: (photos) => RefreshIndicator(
              onRefresh: () async {
                ref.invalidate(companyGalleryProvider);
                await ref.read(companyGalleryProvider.future);
              },
              child: ListView(
                padding: const EdgeInsets.fromLTRB(20, 12, 20, 30),
                physics: const AlwaysScrollableScrollPhysics(),
                children: [
                  Container(
                    padding: const EdgeInsets.all(20),
                    decoration: BoxDecoration(
                      color: AppColors.primarySurface,
                      borderRadius: BorderRadius.circular(24),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Icon(
                          Icons.collections_outlined,
                          size: 30,
                          color: AppColors.primary,
                        ),
                        const SizedBox(height: 12),
                        Text(
                          'Muestra cómo es trabajar contigo',
                          style: AppTextStyles.heading2,
                        ),
                        const SizedBox(height: 10),
                        const Text(
                          'Comparte tu equipo, espacios y cultura con quienes visitan el perfil de tu empresa.',
                        ),
                        const SizedBox(height: 14),
                        Text(
                          '${photos.length}/8 fotos · JPG o PNG · Hasta 2 MB',
                          style: AppTextStyles.caption,
                        ),
                        const SizedBox(height: 18),
                        FilledButton.icon(
                          focusNode: kIsWeb ? _addPhotoFocus : null,
                          onPressed: _busy || photos.length >= 8
                              ? null
                              : _upload,
                          icon: const Icon(Icons.add_photo_alternate_outlined),
                          label: Text(_busy ? 'Actualizando…' : 'Agregar foto'),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 20),
                  if (photos.isEmpty)
                    Padding(
                      padding: const EdgeInsets.symmetric(vertical: 30),
                      child: Column(
                        children: [
                          const Icon(
                            Icons.photo_library_outlined,
                            size: 48,
                            color: AppColors.primary,
                          ),
                          const SizedBox(height: 14),
                          Text(
                            'Tu galería comienza con una foto',
                            style: AppTextStyles.title,
                            textAlign: TextAlign.center,
                          ),
                          const SizedBox(height: 8),
                          const Text(
                            'Las imágenes que agregues se mostrarán en el perfil público cuando tu empresa esté aprobada.',
                            textAlign: TextAlign.center,
                          ),
                        ],
                      ),
                    ),
                  CompanyPhotoGallery(
                    photos: photos,
                    companyName: name,
                    editable: true,
                    busy: _busy,
                    onRemove: _remove,
                    removeFocusNode: kIsWeb
                        ? (photo) =>
                              _removeFocus.putIfAbsent(photo.id, FocusNode.new)
                        : null,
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
