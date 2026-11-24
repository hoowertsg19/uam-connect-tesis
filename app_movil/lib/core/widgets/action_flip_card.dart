import 'dart:math' as math;
import 'package:flutter/material.dart';
import '../theme.dart';

class FlipAction {
  const FlipAction(this.label, this.icon, this.onTap);
  final String label;
  final IconData icon;
  final VoidCallback onTap;
}

/// Las opciones se descubren en el reverso y vuelven al frente antes de actuar.
class ActionFlipCard extends StatefulWidget {
  const ActionFlipCard({
    super.key,
    required this.child,
    required this.title,
    required this.actions,
  });
  final Widget child;
  final String title;
  final List<FlipAction> actions;
  static void toggle(BuildContext context) =>
      context.findAncestorStateOfType<_ActionFlipCardState>()?.toggle();
  @override
  State<ActionFlipCard> createState() => _ActionFlipCardState();
}

class _ActionFlipCardState extends State<ActionFlipCard>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller;
  @override
  void initState() {
    super.initState();
    _controller = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 440),
    );
  }

  bool _flipped = false;
  void toggle() {
    setState(() => _flipped = !_flipped);
    _controller.animateTo(
      _flipped ? 1 : 0,
      duration: MediaQuery.disableAnimationsOf(context) ? Duration.zero : null,
      curve: Curves.easeInOutCubic,
    );
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
    animation: _controller,
    builder: (context, _) {
      final back = _controller.value >= .5;
      final angle = (_controller.value - (back ? 1 : 0)) * math.pi;
      return AnimatedSize(
        duration: MediaQuery.disableAnimationsOf(context)
            ? Duration.zero
            : const Duration(milliseconds: 280),
        curve: Curves.easeInOutCubic,
        alignment: Alignment.topCenter,
        child: Transform(
          alignment: Alignment.center,
          transform: Matrix4.identity()
            ..setEntry(3, 2, .0012)
            ..rotateY(angle),
          child: back
              ? Container(
                  margin: const EdgeInsets.only(bottom: 14),
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    gradient: LinearGradient(
                      colors: [AppColors.primary, AppColors.primaryDark],
                    ),
                    borderRadius: BorderRadius.circular(20),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Row(
                        children: [
                          Expanded(
                            child: Text(
                              widget.title,
                              style: AppTextStyles.title.copyWith(
                                color: Colors.white,
                              ),
                            ),
                          ),
                          IconButton(
                            tooltip: 'Volver a la vacante',
                            onPressed: toggle,
                            icon: const Icon(Icons.close, color: Colors.white),
                          ),
                        ],
                      ),
                      for (final action in widget.actions)
                        Padding(
                          padding: const EdgeInsets.only(top: 7),
                          child: Material(
                            color: Colors.white.withValues(alpha: .12),
                            borderRadius: BorderRadius.circular(12),
                            child: ListTile(
                              iconColor: Colors.white,
                              textColor: Colors.white,
                              leading: Icon(action.icon),
                              title: Text(
                                action.label,
                                style: AppTextStyles.body.copyWith(
                                  color: Colors.white,
                                ),
                              ),
                              trailing: const Icon(
                                Icons.chevron_right,
                                color: Colors.white,
                              ),
                              onTap: () {
                                toggle();
                                action.onTap();
                              },
                            ),
                          ),
                        ),
                    ],
                  ),
                )
              : widget.child,
        ),
      );
    },
  );
}
