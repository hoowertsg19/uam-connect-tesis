import 'package:flutter/material.dart';
import '../theme.dart';
import '../models/company_photo.dart';
import '../utils/network_image_url.dart';

class CompanyPhotoGallery extends StatelessWidget {
  const CompanyPhotoGallery({
    super.key,
    required this.photos,
    required this.companyName,
    this.editable = false,
    this.busy = false,
    this.onRemove,
    this.removeFocusNode,
  });
  final List<CompanyPhoto> photos;
  final String companyName;
  final bool editable, busy;
  final ValueChanged<CompanyPhoto>? onRemove;
  final FocusNode Function(CompanyPhoto)? removeFocusNode;
  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, c) {
      final columns =
          c.maxWidth >= 520 && MediaQuery.textScalerOf(context).scale(14) < 22
          ? 2
          : 1;
      final width = (c.maxWidth - (columns - 1) * 14) / columns;
      return Wrap(
        spacing: 14,
        runSpacing: 14,
        children: [
          for (var i = 0; i < photos.length; i++)
            SizedBox(
              key: ValueKey(photos[i].id),
              width: width,
              child: Container(
                clipBehavior: Clip.antiAlias,
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(22),
                  border: Border.all(color: AppColors.border),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    InkWell(
                      onTap: () => showDialog<void>(
                        context: context,
                        useSafeArea: false,
                        builder: (_) => _PhotoViewer(
                          photos: photos,
                          initial: i,
                          companyName: companyName,
                        ),
                      ),
                      child: AspectRatio(
                        aspectRatio: 16 / 10,
                        child: _PhotoImage(
                          photo: photos[i],
                          label: 'Foto ${i + 1} de $companyName',
                        ),
                      ),
                    ),
                    if (photos[i].caption.isNotEmpty || editable)
                      Padding(
                        padding: const EdgeInsets.fromLTRB(16, 10, 12, 12),
                        child: Row(
                          children: [
                            Expanded(
                              child: Text(
                                photos[i].caption.isEmpty
                                    ? 'Foto ${i + 1}'
                                    : photos[i].caption,
                                style: AppTextStyles.body,
                              ),
                            ),
                            if (editable)
                              IconButton(
                                focusNode: removeFocusNode?.call(photos[i]),
                                tooltip: 'Quitar foto ${i + 1}',
                                onPressed: busy
                                    ? null
                                    : () => onRemove?.call(photos[i]),
                                icon: const Icon(
                                  Icons.delete_outline_rounded,
                                  color: AppColors.error,
                                ),
                              ),
                          ],
                        ),
                      ),
                  ],
                ),
              ),
            ),
        ],
      );
    },
  );
}

class _PhotoImage extends StatelessWidget {
  const _PhotoImage({
    required this.photo,
    required this.label,
    this.fit = BoxFit.cover,
  });
  final CompanyPhoto photo;
  final String label;
  final BoxFit fit;
  @override
  Widget build(BuildContext context) => Image.network(
    photo.url,
    fit: fit,
    headers: flutterImageHeaders,
    semanticLabel: label,
    errorBuilder: (_, _, _) => ColoredBox(
      color: AppColors.primarySurface,
      child: Center(
        child: Padding(
          padding: const EdgeInsets.all(20),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(
                Icons.image_not_supported_outlined,
                color: AppColors.primary,
                size: 32,
              ),
              const SizedBox(height: 8),
              Text(
                'La imagen no está disponible',
                style: AppTextStyles.caption,
                textAlign: TextAlign.center,
              ),
            ],
          ),
        ),
      ),
    ),
  );
}

class _PhotoViewer extends StatefulWidget {
  const _PhotoViewer({
    required this.photos,
    required this.initial,
    required this.companyName,
  });
  final List<CompanyPhoto> photos;
  final int initial;
  final String companyName;
  @override
  State<_PhotoViewer> createState() => _PhotoViewerState();
}

class _PhotoViewerState extends State<_PhotoViewer> {
  late final _controller = PageController(initialPage: widget.initial);
  late int _index = widget.initial;
  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Dialog.fullscreen(
    child: Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        title: const FittedBox(fit: BoxFit.scaleDown, child: Text('Galería')),
        leading: IconButton(
          tooltip: 'Cerrar galería',
          onPressed: () => Navigator.pop(context),
          icon: const Icon(Icons.close),
        ),
        actions: [
          Padding(
            padding: const EdgeInsets.only(right: 20),
            child: Center(
              child: Text(
                '${_index + 1}/${widget.photos.length}',
                style: AppTextStyles.caption,
              ),
            ),
          ),
        ],
      ),
      body: Column(
        children: [
          Expanded(
            child: PageView.builder(
              controller: _controller,
              itemCount: widget.photos.length,
              onPageChanged: (i) => setState(() => _index = i),
              itemBuilder: (_, i) => Padding(
                padding: const EdgeInsets.all(16),
                child: InteractiveViewer(
                  minScale: 1,
                  maxScale: 4,
                  child: Center(
                    child: _PhotoImage(
                      photo: widget.photos[i],
                      label: 'Foto ${i + 1} de ${widget.companyName}',
                      fit: BoxFit.contain,
                    ),
                  ),
                ),
              ),
            ),
          ),
          SafeArea(
            top: false,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(24, 8, 24, 24),
              child: SelectableText(
                widget.photos[_index].caption.isEmpty
                    ? widget.companyName
                    : widget.photos[_index].caption,
                style: AppTextStyles.body,
                textAlign: TextAlign.center,
              ),
            ),
          ),
        ],
      ),
    ),
  );
}
