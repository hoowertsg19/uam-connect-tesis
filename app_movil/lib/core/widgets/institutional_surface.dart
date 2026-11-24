import 'package:flutter/material.dart';
import '../motion.dart';
import '../theme.dart';

enum SectionFigure { subtle, search, applications, settings }

/// Decoración sin interacción: nunca tapa textos ni intercepta gestos.
class SectionBackdrop extends StatelessWidget {
  const SectionBackdrop({
    super.key,
    required this.child,
    this.figure = SectionFigure.subtle,
  });
  final Widget child;
  final SectionFigure figure;
  @override
  Widget build(BuildContext context) => Stack(
    children: [
      Positioned.fill(
        child: IgnorePointer(
          child: DecoratedBox(
            decoration: BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.topRight,
                end: Alignment.bottomLeft,
                stops: const [0, .42, 1],
                colors: [
                  Color.alphaBlend(
                    AppColors.primary.withValues(alpha: .065),
                    AppColors.background,
                  ),
                  AppColors.background,
                  const Color(0xFFF3F8FA),
                ],
              ),
            ),
          ),
        ),
      ),
      Positioned(
        top: 8,
        right: -12,
        child: IgnorePointer(
          child: ExcludeSemantics(
            child: Opacity(
              opacity: figure == SectionFigure.subtle ? .18 : .32,
              child: SectionArtwork(figure: figure, size: 136),
            ),
          ),
        ),
      ),
      child,
    ],
  );
}

class SectionArtwork extends StatelessWidget {
  const SectionArtwork({
    super.key,
    this.figure = SectionFigure.search,
    this.size = 104,
  });
  final SectionFigure figure;
  final double size;
  @override
  Widget build(BuildContext context) => SizedBox.square(
    dimension: size,
    child: CustomPaint(painter: _ArtworkPainter(figure)),
  );
}

class _ArtworkPainter extends CustomPainter {
  _ArtworkPainter(this.figure);
  final SectionFigure figure;
  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.width / 120);
    final fill = Paint()..color = AppColors.primary.withValues(alpha: .10);
    canvas.drawCircle(const Offset(70, 55), 46, fill);
    canvas.drawRRect(
      RRect.fromRectAndRadius(
        const Rect.fromLTWH(7, 65, 34, 32),
        const Radius.circular(8),
      ),
      fill,
    );
    canvas.drawCircle(
      const Offset(19, 24),
      4,
      Paint()..color = AppColors.primary.withValues(alpha: .45),
    );
    if (figure == SectionFigure.subtle) {
      canvas.drawCircle(const Offset(105, 103), 21, fill);
      return;
    }
    canvas.save();
    canvas.translate(39, 17);
    canvas.rotate(.20);
    canvas.drawRRect(
      RRect.fromRectAndRadius(
        const Rect.fromLTWH(0, 0, 49, 62),
        const Radius.circular(8),
      ),
      Paint()..color = AppColors.primary.withValues(alpha: .20),
    );
    final linePaint = Paint()
      ..color = AppColors.primary.withValues(alpha: .65)
      ..strokeWidth = 2.5
      ..strokeCap = StrokeCap.round;
    for (var i = 0; i < 3; i++) {
      canvas.drawLine(
        Offset(11, 18.0 + i * 9),
        Offset(i == 2 ? 26 : 36, 18.0 + i * 9),
        linePaint,
      );
    }
    canvas.restore();
    final stroke = Paint()
      ..color = AppColors.primary
      ..style = PaintingStyle.stroke
      ..strokeWidth = 4
      ..strokeCap = StrokeCap.round;
    if (figure == SectionFigure.search) {
      canvas.drawCircle(const Offset(86, 78), 16, stroke);
      canvas.drawLine(const Offset(98, 91), const Offset(112, 107), stroke);
    } else if (figure == SectionFigure.applications) {
      canvas.drawCircle(
        const Offset(88, 83),
        20,
        Paint()..color = AppColors.primary.withValues(alpha: .20),
      );
      canvas.drawPath(
        Path()
          ..moveTo(77, 82)
          ..lineTo(85, 90)
          ..lineTo(101, 73),
        stroke,
      );
    } else {
      canvas.drawCircle(const Offset(88, 82), 17, stroke);
      canvas.drawCircle(const Offset(88, 82), 5, stroke);
      for (final offset in [
        const Offset(0, 25),
        const Offset(0, -25),
        const Offset(25, 0),
        const Offset(-25, 0),
      ]) {
        canvas.drawCircle(
          const Offset(88, 82) + offset,
          4,
          Paint()..color = AppColors.primary,
        );
      }
    }
  }

  @override
  bool shouldRepaint(_ArtworkPainter oldDelegate) =>
      oldDelegate.figure != figure;
}

class InstitutionalHeader extends StatelessWidget {
  const InstitutionalHeader({
    super.key,
    required this.title,
    this.subtitle,
    this.figure = SectionFigure.search,
    this.trailing,
  });
  final String title;
  final String? subtitle;
  final SectionFigure figure;
  final Widget? trailing;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.fromLTRB(20, 16, 16, 12),
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(title, style: AppTextStyles.pageTitle),
              if (subtitle != null) ...[
                const SizedBox(height: 7),
                AnimatedSwitcher(
                  duration:
                      (MediaQuery.maybeDisableAnimationsOf(context) ?? false)
                          ? Duration.zero
                          : const Duration(milliseconds: 220),
                  switchInCurve: Curves.easeOutCubic,
                  switchOutCurve: Curves.easeInCubic,
                  layoutBuilder: (currentChild, previousChildren) => Stack(
                    alignment: Alignment.centerLeft,
                    children: [
                      ...previousChildren,
                      ?currentChild,
                    ],
                  ),
                  child: Text(
                    subtitle!,
                    key: ValueKey(subtitle),
                    style: AppTextStyles.poppins(
                      size: 12,
                      color: AppColors.textSecondary,
                    ),
                  ),
                ),
              ],
            ],
          ),
        ),
        const SizedBox(width: 8),
        SizedBox(
          width: 90,
          height: 90,
          child: Stack(
            clipBehavior: Clip.none,
            children: [
              IgnorePointer(
                child: ExcludeSemantics(
                  child: SectionArtwork(figure: figure, size: 90),
                ),
              ),
              if (trailing != null)
                Positioned(right: -8, top: -15, child: trailing!),
            ],
          ),
        ),
      ],
    ),
  );
}

/// Mantiene el contenido montado y anima únicamente su entrada.
class SectionEntry extends StatefulWidget {
  const SectionEntry({
    super.key,
    required this.identity,
    required this.child,
    this.adaptive = false,
    this.order = 0,
  });
  final Object identity;
  final Widget child;
  final bool adaptive;
  final int order;
  @override
  State<SectionEntry> createState() => _SectionEntryState();
}

class _SectionEntryState extends State<SectionEntry>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller;
  late final CurvedAnimation _animation;
  Duration get _delay => AppMotion.stagger(widget.order);
  Duration get _duration => widget.adaptive
      ? AppMotion.panelEntry + _delay
      : const Duration(milliseconds: 260);
  @override
  void initState() {
    super.initState();
    _controller = AnimationController(vsync: this, duration: _duration);
    if (!widget.adaptive) _controller.forward();
    _animation = CurvedAnimation(
      parent: _controller,
      curve: Curves.easeOutCubic,
    );
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (!widget.adaptive) return;
    if (AppMotion.reduced(context)) {
      _controller.value = 1;
    } else if (_controller.isDismissed) {
      _controller.forward();
    }
  }

  @override
  void didUpdateWidget(SectionEntry oldWidget) {
    super.didUpdateWidget(oldWidget);
    _controller.duration = _duration;
    if (oldWidget.identity == widget.identity) return;
    if (widget.adaptive && AppMotion.reduced(context)) {
      _controller.value = 1;
    } else {
      _controller.forward(from: 0);
    }
  }

  @override
  void dispose() {
    _animation.dispose();
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (widget.adaptive) {
      if (AppMotion.reduced(context)) return widget.child;
      final progress = _controller.drive(
        CurveTween(
          curve: Interval(
            _delay.inMilliseconds / _duration.inMilliseconds,
            1,
            curve: Curves.easeOutCubic,
          ),
        ),
      );
      return AnimatedBuilder(
        animation: progress,
        builder: (context, child) => Opacity(
          opacity: progress.value,
          child: Transform.translate(
            offset: Offset(0, (1 - progress.value) * AppMotion.entryOffset),
            child: child,
          ),
        ),
        child: widget.child,
      );
    }
    if (MediaQuery.disableAnimationsOf(context)) return widget.child;
    return FadeTransition(
      opacity: _animation,
      child: SlideTransition(
        position: Tween(
          begin: const Offset(.025, 0),
          end: Offset.zero,
        ).animate(_animation),
        child: widget.child,
      ),
    );
  }
}
