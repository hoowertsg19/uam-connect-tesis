import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/widgets.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

/// Conserva la escala propia de pantallas nativas. La web usa la raíz.
class NativePageScale extends StatelessWidget {
  const NativePageScale({super.key, required this.builder});

  final Widget Function(BuildContext, Widget?) builder;

  @override
  Widget build(BuildContext context) => kIsWeb
      ? Builder(builder: (context) => builder(context, null))
      : ScreenUtilInit(
          designSize: const Size(390, 844),
          minTextAdapt: true,
          builder: builder,
        );
}
