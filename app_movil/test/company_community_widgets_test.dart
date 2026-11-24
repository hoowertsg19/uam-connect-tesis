import 'dart:async';
import 'dart:typed_data';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:image_picker/image_picker.dart';
import 'package:go_router/go_router.dart';
import 'package:bolsa_trabajo_uam/core/theme.dart';
import 'package:bolsa_trabajo_uam/core/models/company_photo.dart';
import 'package:bolsa_trabajo_uam/core/providers/session_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/public_company_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/job_catalog_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/pages/student_company_screen.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/pages/student_vacancies_screen.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/widgets/student_opportunity_card.dart';
import 'package:bolsa_trabajo_uam/features/student/data/student_notification_model.dart';
import 'package:bolsa_trabajo_uam/features/student/providers/student_notifications_provider.dart';
import 'package:bolsa_trabajo_uam/features/student/presentation/pages/student_notifications_screen.dart';
import 'package:bolsa_trabajo_uam/features/company/providers/company_gallery_provider.dart';
import 'package:bolsa_trabajo_uam/features/company/providers/company_profile_provider.dart';
import 'package:bolsa_trabajo_uam/features/company/presentation/pages/company_gallery_screen.dart';
import 'helpers/local_google_fonts.dart';
import 'workspace_redesign_widgets_test.dart' as fixture;

class CommunityRepo extends PublicCompanyRepository {
  final follows = <String, bool>{}, alerts = <String, bool>{};
  int changes = 0;
  bool fail = false;
  Completer<void>? pending;
  final filters = <CompanyOffersQuery>[];
  Map<String, dynamic> data(String token, int page) => {
    'company': {
      'id': 'company',
      'name': 'Empresa del futuro',
      'description': 'Creamos oportunidades de aprendizaje con nuestro equipo.',
      'sector': 'Tecnología',
      'location': 'Managua',
    },
    'metrics': {
      'followers': 8 + follows.values.where((v) => v).length,
      'publishedVacancies': 17,
      'completedProcesses': 4,
      'processesWithSelection': 1,
      'selectionRate': 25,
    },
    'subscription': {
      'following': follows[token] ?? false,
      'notificationsEnabled': alerts[token] ?? false,
    },
    'gallery': [
      {
        'id': 'photo',
        'url': 'https://example.invalid/team.png',
        'caption': 'Nuestro equipo',
      },
    ],
    'jobs': [
      {
        'id': 'job-$page',
        'title': 'Analista de datos y visualización',
        'description': 'Una oportunidad para aprender.',
        'companyProfile': {
          'id': 'company',
          'companyName': 'Empresa del futuro',
          'sector': 'Tecnología',
        },
        'modality': 'REMOTE',
        'opportunityType': 'INTERNSHIP',
        'capacity': {
          'availableSlots': 2,
          'remainingApplicationSlots': 20,
          'isAcceptingApplications': true,
        },
        'matchReasons': ['Tu perfil comparte habilidades con la oferta.'],
      },
    ],
    'pagination': {'page': page, 'totalPages': 2, 'total': 13},
  };
  @override
  Future<PublicCompanyData> fetch(String token, String id, int page) async =>
      PublicCompanyData.fromJson(data(token, page));
  @override
  Future<PublicCompanyData> fetchFiltered(
    String token,
    CompanyOffersQuery key,
  ) async {
    filters.add(key);
    return fetch(token, key.id, key.page);
  }

  @override
  Future<CompanyFollowData> setFollow(
    String token,
    String id, {
    bool? following,
    bool? notificationsEnabled,
  }) async {
    changes++;
    await pending?.future;
    if (fail) throw StateError('offline');
    if (following != null) {
      follows[token] = following;
      alerts[token] = following;
    }
    if (notificationsEnabled != null) alerts[token] = notificationsEnabled;
    return CompanyFollowData(
      following: follows[token] ?? false,
      notificationsEnabled: alerts[token] ?? false,
      followers: 8 + follows.values.where((v) => v).length,
    );
  }
}

class GalleryRepo extends CompanyGalleryRepository {
  List<CompanyPhoto> photos = [
    const CompanyPhoto(
      id: 'photo',
      url: 'https://example.invalid/team.png',
      caption: 'Nuestro equipo',
    ),
  ];
  Completer<void>? pending;
  bool fail = false;
  @override
  Future<List<CompanyPhoto>> fetch(String token) async =>
      token == 'second' ? [] : [...photos];
  @override
  Future<CompanyPhoto> upload(String token, XFile file, String caption) async {
    await pending?.future;
    if (fail) throw StateError('offline');
    final photo = CompanyPhoto(
      id: 'new',
      url: 'https://example.invalid/new.png',
      caption: caption,
    );
    photos.add(photo);
    return photo;
  }

  @override
  Future<void> delete(String token, String id) async {
    if (fail) throw StateError('offline');
    photos = photos.where((p) => p.id != id).toList();
  }
}

class Notices extends StudentNotificationsNotifier {
  static int reads = 0;
  @override
  Future<List<StudentNotification>> build() async => [
    StudentNotification.fromJson({
      'id': 'notice',
      'type': 'COMPANY_NEW_JOB',
      'message': 'Empresa del futuro: Analista',
      'isRead': false,
      'metadata': {'jobId': 'job', 'companyId': 'company'},
    }),
  ];
  @override
  Future<void> markAsRead(String id) async {
    reads++;
    state = AsyncData([
      for (final n in state.requireValue) n.copyWith(isRead: true),
    ]);
  }
}

void main() {
  useLocalGoogleFonts();
  Future<void> size(WidgetTester tester, double width, double scale) async {
    tester.view.physicalSize = Size(width, 844);
    tester.view.devicePixelRatio = 1;
    tester.platformDispatcher.textScaleFactorTestValue = scale;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
  }

  Future<void> mount(
    WidgetTester tester,
    Widget child, {
    CommunityRepo? repo,
    GalleryRepo? gallery,
  }) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          sessionProvider.overrideWith(fixture.Session.new),
          companyProfileProvider.overrideWith(fixture.Company.new),
          catalogRepositoryProvider.overrideWithValue(fixture.CatalogRepo()),
          if (repo != null)
            publicCompanyRepositoryProvider.overrideWithValue(repo),
          companyGalleryRepositoryProvider.overrideWithValue(
            gallery ?? GalleryRepo(),
          ),
        ],
        child: ScreenUtilInit(
          designSize: const Size(375, 812),
          builder: (_, _) =>
              MaterialApp(theme: AppTheme.lightTheme, home: child),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  Future<void> visible(
    WidgetTester tester,
    Finder finder, {
    double direction = 350,
  }) async {
    await tester.scrollUntilVisible(
      finder,
      direction,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.pumpAndSettle();
    await Scrollable.ensureVisible(tester.element(finder), alignment: .5);
    await tester.pumpAndSettle();
  }

  for (final width in [320.0, 430.0]) {
    testWidgets(
      'empresa: seguimiento, métricas y tarjeta compartida a $width / 200%',
      (tester) async {
        await size(tester, width, 2);
        final repo = CommunityRepo();
        await mount(
          tester,
          const StudentCompanyScreen(companyId: 'company'),
          repo: repo,
        );
        await visible(tester, find.widgetWithText(FilledButton, 'Seguir'));
        await tester.tap(find.widgetWithText(FilledButton, 'Seguir'));
        await tester.pumpAndSettle();
        expect(repo.follows['first'], true);
        expect(repo.changes, 1);
        expect(find.text('Siguiendo'), findsOneWidget);
        await visible(tester, find.text('Procesos con selección'));
        await tester.tap(find.text('Procesos con selección'));
        await tester.pumpAndSettle();
        expect(
          find.textContaining('no confirma una contratación formal'),
          findsOneWidget,
        );
        await tester.tap(find.text('Entendido'));
        await tester.pumpAndSettle();
        await visible(
          tester,
          find.byTooltip('Avisos de nuevas ofertas activados'),
          direction: -300,
        );
        await tester.tap(find.byTooltip('Avisos de nuevas ofertas activados'));
        await tester.pumpAndSettle();
        await Scrollable.ensureVisible(
          tester.element(find.text('Sin avisos')),
          alignment: .5,
        );
        await tester.pumpAndSettle();
        await tester.tap(find.text('Sin avisos'));
        await tester.pumpAndSettle();
        expect(repo.alerts['first'], false);

        await visible(
          tester,
          find.byKey(const ValueKey('company-offer-job-1')),
        );
        final card = tester.widget<StudentOpportunityCard>(
          find.byType(StudentOpportunityCard).first,
        );
        expect(card.showCompanyLogo, false);
        expect(tester.takeException(), isNull);
      },
    );
    testWidgets('filtros tienen separación real a $width / 200%', (
      tester,
    ) async {
      await size(tester, width, 2);
      await mount(tester, const Scaffold(body: StudentVacanciesScreen()));
      await visible(tester, find.byTooltip('Filtros'));
      await tester.tap(find.byTooltip('Filtros'));
      await tester.pumpAndSettle();
      final fields = find.byType(DropdownButtonFormField<String>);
      expect(fields, findsWidgets);
      final first = tester.getRect(fields.at(0)),
          second = tester.getRect(fields.at(1));
      expect(second.top - first.bottom, greaterThanOrEqualTo(20));
      expect(tester.takeException(), isNull);
    });
  }
  testWidgets(
    'campana se silencia manteniendo seguimiento y permite dejar de seguir',
    (tester) async {
      final repo = CommunityRepo();
      await mount(
        tester,
        const StudentCompanyScreen(companyId: 'company'),
        repo: repo,
      );
      await visible(tester, find.widgetWithText(FilledButton, 'Seguir'));
      await tester.tap(find.widgetWithText(FilledButton, 'Seguir'));
      await tester.pumpAndSettle();
      await tester.tap(find.byTooltip('Avisos de nuevas ofertas activados'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Sin avisos'));
      await tester.pumpAndSettle();
      expect(repo.follows['first'], true);
      expect(repo.alerts['first'], false);
      expect(
        find.byTooltip('Avisos de nuevas ofertas desactivados'),
        findsOneWidget,
      );
      await tester.tap(find.byTooltip('Opciones de seguimiento'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Dejar de seguir'));
      await tester.pumpAndSettle();
      expect(repo.follows['first'], false);
      expect(find.widgetWithText(FilledButton, 'Seguir'), findsOneWidget);
    },
  );
  testWidgets(
    'doble pulsación no duplica seguimiento; fallo conserva selección',
    (tester) async {
      final repo = CommunityRepo()
        ..pending = Completer<void>()
        ..fail = true;
      await mount(
        tester,
        const StudentCompanyScreen(companyId: 'company'),
        repo: repo,
      );
      await visible(tester, find.widgetWithText(FilledButton, 'Seguir'));
      await tester.tap(find.widgetWithText(FilledButton, 'Seguir'));
      await tester.pump();
      expect(
        tester.widget<FilledButton>(find.byType(FilledButton).first).onPressed,
        isNull,
      );
      expect(repo.changes, 1);
      repo.pending!.complete();
      await tester.pumpAndSettle();
      expect(repo.follows['first'], isNull);
      expect(find.widgetWithText(FilledButton, 'Seguir'), findsOneWidget);
    },
  );
  testWidgets('respuesta de seguimiento no cambia la cuenta siguiente', (
    tester,
  ) async {
    final repo = CommunityRepo()..pending = Completer<void>();
    await mount(
      tester,
      const StudentCompanyScreen(companyId: 'company'),
      repo: repo,
    );
    await visible(tester, find.widgetWithText(FilledButton, 'Seguir'));
    await tester.tap(find.widgetWithText(FilledButton, 'Seguir'));
    await tester.pump();
    final container = ProviderScope.containerOf(
      tester.element(find.byType(StudentCompanyScreen)),
    );
    (container.read(sessionProvider.notifier) as fixture.Session).change();
    await tester.pumpAndSettle();
    repo.pending!.complete();
    await tester.pumpAndSettle();
    expect(find.widgetWithText(FilledButton, 'Seguir'), findsOneWidget);
    expect(repo.follows['second'], isNull);
  });
  testWidgets(
    'filtros de ofertas consultan el backend conservando la búsqueda',
    (tester) async {
      final repo = CommunityRepo();
      await mount(
        tester,
        const StudentCompanyScreen(companyId: 'company'),
        repo: repo,
      );
      await visible(tester, find.byType(TextField));
      await tester.enterText(find.byType(TextField), 'Analista');
      await tester.pump(const Duration(milliseconds: 400));
      await tester.pumpAndSettle();
      expect(repo.filters.last.search, 'Analista');
      expect(find.byType(TextField), findsOneWidget);
      await visible(tester, find.byTooltip('Modalidad de la empresa'));
      await tester.tap(find.byTooltip('Modalidad de la empresa'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Remoto').last);
      await tester.pumpAndSettle();
      expect(repo.filters.last.modality, 'REMOTE');
      expect(repo.filters.last.search, 'Analista');
    },
  );
  testWidgets('galería pública muestra fotos y permite abrirlas', (
    tester,
  ) async {
    final repo = CommunityRepo();
    await mount(
      tester,
      const StudentCompanyScreen(companyId: 'company'),
      repo: repo,
    );
    await visible(tester, find.widgetWithText(ChoiceChip, 'Galería'));
    await tester.tap(find.widgetWithText(ChoiceChip, 'Galería'));
    await tester.pumpAndSettle();
    await visible(tester, find.text('Nuestro equipo'));
    await tester.tap(find.byType(Image).last);
    await tester.pumpAndSettle();
    expect(find.byTooltip('Cerrar galería'), findsOneWidget);
    expect(find.text('Nuestro equipo'), findsWidgets);
    expect(tester.takeException(), isNull);
  });
  test(
    'galería revierte fallos de borrado y no mezcla respuesta entre cuentas',
    () async {
      final repo = GalleryRepo();
      final container = ProviderContainer(
        overrides: [
          sessionProvider.overrideWith(fixture.Session.new),
          companyGalleryRepositoryProvider.overrideWithValue(repo),
        ],
      );
      addTearDown(container.dispose);
      await container.read(companyGalleryProvider.future);
      repo.fail = true;
      await expectLater(
        container.read(companyGalleryProvider.notifier).remove('photo'),
        throwsStateError,
      );
      expect(container.read(companyGalleryProvider).requireValue.length, 1);
      repo.fail = false;
      repo.pending = Completer<void>();
      final saving = container
          .read(companyGalleryProvider.notifier)
          .upload(XFile.fromData(Uint8List(1)), 'Nueva');
      (container.read(sessionProvider.notifier) as fixture.Session).change();
      await container.read(companyGalleryProvider.future);
      repo.pending!.complete();
      await saving;
      expect(container.read(companyGalleryProvider).requireValue, isEmpty);
    },
  );
  testWidgets(
    'galería de empresa confirma el borrado y conserva la foto al cancelar',
    (tester) async {
      final repo = GalleryRepo();
      await mount(tester, const CompanyGalleryScreen(), gallery: repo);
      await visible(tester, find.byTooltip('Quitar foto 1'));
      await tester.tap(find.byTooltip('Quitar foto 1'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Cancelar'));
      await tester.pumpAndSettle();
      expect(repo.photos.length, 1);
      await tester.tap(find.byTooltip('Quitar foto 1'));
      await tester.pumpAndSettle();
      await tester.tap(find.widgetWithText(FilledButton, 'Quitar foto'));
      await tester.pumpAndSettle();
      expect(repo.photos, isEmpty);
      expect(find.text('Tu galería comienza con una foto'), findsOneWidget);
    },
  );
  testWidgets('un aviso de nueva oferta abre su detalle y queda leído', (
    tester,
  ) async {
    Notices.reads = 0;
    final router = GoRouter(
      routes: [
        GoRoute(
          path: '/',
          builder: (_, _) => const StudentNotificationsScreen(),
        ),
        GoRoute(
          path: '/student-job-detail/:id',
          builder: (_, state) =>
              Scaffold(body: Text('Oferta ${state.pathParameters['id']}')),
        ),
      ],
    );
    addTearDown(router.dispose);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          sessionProvider.overrideWith(fixture.Session.new),
          studentNotificationsProvider.overrideWith(Notices.new),
        ],
        child: ScreenUtilInit(
          designSize: const Size(375, 812),
          builder: (_, _) => MaterialApp.router(
            theme: AppTheme.lightTheme,
            routerConfig: router,
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.text('Nueva oportunidad'));
    await tester.pumpAndSettle();
    expect(find.text('Oferta job'), findsOneWidget);
    expect(Notices.reads, 1);
  });
}
