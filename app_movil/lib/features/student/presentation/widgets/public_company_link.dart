import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

class PublicCompanyLink extends StatelessWidget {
  const PublicCompanyLink({
    super.key,
    required this.companyId,
    required this.name,
    required this.child,
    this.enabled = true,
  });
  final String companyId, name;
  final Widget child;
  final bool enabled;
  @override
  Widget build(BuildContext context) => companyId.isEmpty || !enabled
      ? child
      : Semantics(
          button: true,
          label: 'Ver empresa $name',
          child: Tooltip(
            message: 'Ver empresa $name',
            child: Material(
              color: Colors.transparent,
              borderRadius: BorderRadius.circular(16),
              child: InkWell(
                borderRadius: BorderRadius.circular(16),
                onTap: () => context.push(
                  '/student-company/${Uri.encodeComponent(companyId)}',
                ),
                child: child,
              ),
            ),
          ),
        );
}
