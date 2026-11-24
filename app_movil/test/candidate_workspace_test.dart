import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:bolsa_trabajo_uam/features/company/providers/candidate_workspace.dart';
import 'package:bolsa_trabajo_uam/features/company/data/company_applicant_model.dart';

void main() {
  test(
    'preferencias y favoritos se recuperan sólo para la misma empresa y vacante',
    () async {
      SharedPreferences.setMockInitialValues({});
      final repo = CandidateWorkspaceRepository();
      await repo.save(
        'company-a',
        'job-a',
        const CandidateWorkspace(
          status: 'REVIEWING',
          sort: 'name',
          favorites: {'a'},
        ),
      );
      final saved = await repo.read('company-a', 'job-a');
      expect(saved.status, 'REVIEWING');
      expect(saved.favorites, {'a'});
      expect((await repo.read('company-b', 'job-a')).favorites, isEmpty);
      expect((await repo.read('company-a', 'job-b')).status, 'ALL');
    },
  );
  test(
    'búsqueda sin acentos, estado y favoritos se combinan sin alterar datos',
    () {
      final rows = [
        CompanyApplicant.fromJson({
          'id': 'a',
          'status': 'PENDING',
          'appliedAt': '2026-01-01',
          'user': {
            'studentProfile': {
              'firstName': 'María',
              'lastName': 'Pérez',
              'major': 'Sistemas',
              'skills': ['SQL'],
            },
          },
        }),
        CompanyApplicant.fromJson({
          'id': 'b',
          'status': 'REVIEWING',
          'appliedAt': '2026-02-01',
          'user': {
            'studentProfile': {
              'firstName': 'Ana',
              'skills': ['SQL'],
            },
          },
        }),
      ];
      expect(
        selectCandidates(
          rows,
          workspace: const CandidateWorkspace(),
          search: 'maria SQL',
        ).single.id,
        'a',
      );
      expect(
        selectCandidates(
          rows,
          workspace: const CandidateWorkspace(status: 'REVIEWING'),
          search: 'SQL',
        ).single.id,
        'b',
      );
      expect(
        selectCandidates(
          rows,
          workspace: const CandidateWorkspace(favorites: {'b'}),
          favoritesOnly: true,
        ).single.id,
        'b',
      );
      expect(
        selectCandidates(rows, workspace: const CandidateWorkspace()).first.id,
        'a',
      );
      expect(
        selectCandidates(
          rows,
          workspace: const CandidateWorkspace(sort: 'recent'),
        ).first.id,
        'b',
      );
      expect(rows.first.id, 'a');
    },
  );
  test('nombre normalizado conserva fecha e ID como desempates', () {
    CompanyApplicant row(String id, String name, String? date) =>
        CompanyApplicant.fromJson({
          'id': id,
          'appliedAt': date,
          'user': {
            'studentProfile': {'firstName': name},
          },
        });
    final rows = [
      row('d', 'Zoe', null),
      row('c', 'Ana', '2026-03-01'),
      row('b', 'Ána', '2026-04-01'),
      row('a', 'Ana', '2026-04-01'),
    ];
    List<String> ids(String sort) => selectCandidates(
      rows,
      workspace: CandidateWorkspace(sort: sort),
      search: '  ',
    ).map((row) => row.id).toList();

    expect(ids('name'), ['a', 'b', 'c', 'd']);
    expect(ids('oldest'), ['d', 'c', 'a', 'b']);
    expect(rows.first.id, 'd');
  });
  test('datos locales inválidos recuperan filtros válidos', () {
    final value = CandidateWorkspace.fromJson({
      'status': 'OTHER',
      'sort': 'OTHER',
      'favorites': [1, 'a'],
    });
    expect(value.status, 'ALL');
    expect(value.sort, 'pending');
    expect(value.favorites, {'a'});
  });
}
