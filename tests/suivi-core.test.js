// SUIVI&PFMP : calculs repris d'« Évaluation ponctuelle » (notes pondérées, attestations, imports).
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../suivi-core.js');

const pfmp = { id: 'p1', name: 'PFMP 1', startDate: '2026-11-02', endDate: '2026-11-27', className: 'TMELEC', assignments: { s1: { teacherId: 't1', examKeys: ['e32'] } } };
const student = { id: 's1', lastName: 'Martin', firstName: 'Léa', className: 'TMELEC', birthDate: '', ine: '' };
const state = extra => S.cleanState({ classes: ['TMELEC'], students: [student], pfmps: [pfmp], ...extra });

test('note pondérée : N4 partout = 20, NE exclu, niveaux 0 / 33 / 67 / 100 %', () => {
  const e32 = S.exams.find(e => e.key === 'e32');
  const all = (code, level) => ({ mastery: { [code]: level } });
  let s = state({ evaluations: { s1: { 'pfmp:p1:e32': { mastery: { C8: 3, C9: 3 }, tasks: {}, criteria: {} } } } });
  assert.equal(S.score(s, 's1', e32, 'p1'), 20);
  s = state({ evaluations: { s1: { 'pfmp:p1:e32': { mastery: { C8: 2, C9: -1 }, tasks: {}, criteria: {} } } } });
  assert.ok(Math.abs(S.score(s, 's1', e32, 'p1') - 40 / 3) < 1e-9);
  s = state({ evaluations: { s1: { 'pfmp:p1:e32': { mastery: { C8: 0, C9: 3 }, tasks: {}, criteria: {} } } } });
  assert.ok(Math.abs(S.score(s, 's1', e32, 'p1') - 6) < 1e-9);
  assert.equal(S.completion(s, 's1', e32, 'p1'), 2);
  assert.ok(all);
});

test('attestation prête seulement quand toutes les épreuves affectées sont complètes (date et jury compris)', () => {
  const e32 = S.exams.find(e => e.key === 'e32');
  const full = { mastery: { C8: 3, C9: 2 }, tasks: {}, criteria: {}, date: '2026-11-20', jury: 'Anne Dupont' };
  e32.competencies.forEach(c => { c.tasks.forEach((_, i) => full.tasks[`${c.code}-task-${i}`] = 'N3'); c.criteria.forEach((_, i) => full.criteria[S.criterionKey(c, i)] = 'N4'); });
  assert.equal(S.attestationIsReady(state({ evaluations: { s1: { 'pfmp:p1:e32': { ...full, jury: '' } } } }), pfmp, 's1'), false);
  const s = state({ evaluations: { s1: { 'pfmp:p1:e32': full } }, tutors: [{ id: 'tu', pfmpId: 'p1', className: 'TMELEC', company: 'Élec Nord', companyAddress: '1 rue', companyPhone: '02', studentIds: ['s1'], lastName: 'T', firstName: 'U' }] });
  assert.equal(S.attestationIsReady(s, pfmp, 's1'), true);
  const a = S.getOrCreateAttestation(s, pfmp, student, 'Prof@Lycee.fr', new Date('2026-11-30T10:00:00Z'));
  assert.deepEqual([a.id, a.teacherEmail, a.fields.totalWeeks, a.fields.companyName, a.fields.signedAtDate, a.fields.absenceDays],
    ['attestation-p1-s1', 'prof@lycee.fr', '4', 'Élec Nord', '2026-11-30', '0']);
});

test('imports Excel : élèves, enseignants (identifiant conservé), tuteurs liés à la PFMP', () => {
  const eleves = S.studentsFromRows([{ Nom: 'Martin', 'Prénom': 'Léa', Classe: 'TMELEC', 'Numéro INE': '123', 'Date de naissance': 39114 }], '');
  assert.deepEqual([eleves[0].lastName, eleves[0].birthDate, eleves[0].ine], ['Martin', '01/02/2007', '123']);
  assert.throws(() => S.studentsFromRows([{ Article: 'x' }], ''), /liste d’élèves/);
  const anciens = [{ id: 'old', lastName: 'Dupont', firstName: 'Anne', email: '', className: 'TMELEC', subject: '' }];
  const profs = S.reconcileImportedTeachers(anciens, S.teachersFromRows([{ Nom: 'Dupont', 'Prénom': 'Anne', 'Matière': 'Élec', 'E-mail': 'Anne@Lycee.fr' }], 'TMELEC'));
  assert.deepEqual([profs[0].id, profs[0].email], ['old', 'anne@lycee.fr']);
  const tuteurs = S.tutorsFromRows([{ 'Raison sociale': 'Élec Nord', 'Nom du tuteur': 'T', 'Prénom du tuteur': 'U', Classe: 'tmelec', PFMP: 'pfmp 1', "Nom de l'élève": 'MARTIN', "Prénom de l'élève": 'lea' }], state());
  assert.deepEqual([tuteurs[0].pfmpId, tuteurs[0].studentIds, tuteurs[0].hostStructure], ['p1', ['s1'], 'Élec Nord']);
  assert.throws(() => S.tutorsFromRows([{ 'Raison sociale': 'X', 'Nom du tuteur': 'T', 'Prénom du tuteur': 'U', Classe: 'TMELEC', PFMP: 'PFMP 9', INE: '1' }], state()), /n’existe pas/);
});

test('fusion sans doublon et nettoyage des références', () => {
  const merged = S.mergeUnique([{ id: 'a', ine: '1', lastName: 'A', firstName: 'B', className: 'C', birthDate: '' }], [{ id: 'z', ine: '1', lastName: 'A', firstName: 'B', className: 'C', birthDate: '02/02/2008' }], S.studentKey);
  assert.deepEqual([merged.length, merged[0].id, merged[0].birthDate], [1, 'a', '02/02/2008']);
  const s = S.removeStudentReferences(state({ evaluations: { s1: { e2: {} } } }), new Set(['s1']));
  assert.deepEqual([s.students.length, Object.keys(s.pfmps[0].assignments).length, Object.keys(s.evaluations).length], [0, 0, 0]);
  assert.deepEqual(Object.keys(S.documentOf(s)).sort(), ['activities', 'classes', 'detachedRoster', 'pdfHeader', 'periods', 'pfmps', 'schoolYear', 'students', 'teachers', 'tutors']);
});

// Base commune : la liste « Élèves par classe » alimente le suivi sans doublon ni perte d'évaluations.
test('base commune : relie les élèves existants, ajoute les nouveaux, aucun doublon', () => {
  const roster = [{ id: 'r1', name: 'MARTIN Léa', className: 'TMELEC' }, { id: 'r2', name: 'DUPONT DE LA TOUR Jean-Marc', className: 'TMELEC' }, { id: 'r3', name: 'NOVAK Ana', className: '1MELEC' }];
  const s = state({ evaluations: { s1: { e2: { mastery: { C1: 3 } } } } });
  const linked = S.linkRoster(s, roster);
  assert.equal(linked.students.length, 3);
  assert.equal(linked.students.find(x => x.id === 's1').rosterId, 'r1', 'l’élève existant garde son identifiant (évaluations conservées)');
  const jm = linked.students.find(x => x.rosterId === 'r2');
  assert.deepEqual([jm.lastName, jm.firstName, jm.className], ['DUPONT DE LA TOUR', 'Jean-Marc', 'TMELEC']);
  assert.deepEqual(linked.classes, ['TMELEC', '1MELEC']);
  assert.equal(S.linkRoster(linked, roster), linked, 'deuxième passage : rien ne change');
  // Accents et casse ignorés
  const accent = S.linkRoster(S.cleanState({ classes: ['TMELEC'], students: [{ id: 'a', lastName: 'Martin', firstName: 'Lea', className: 'tmelec' }] }), [roster[0]]);
  assert.equal(accent.students.length, 1);
  // Correction du nom ou changement de classe dans la liste de référence
  const moved = S.linkRoster(linked, [{ id: 'r3', name: 'NOVAK Anna', className: 'TMELEC' }]);
  const ana = moved.students.find(x => x.rosterId === 'r3');
  assert.deepEqual([ana.firstName, ana.className, moved.students.length], ['Anna', 'TMELEC', 3]);
  // Élève retiré volontairement du suivi : pas réintroduit
  const detached = S.linkRoster(S.cleanState({ classes: [], students: [], detachedRoster: ['r3'] }), roster);
  assert.equal(detached.students.some(x => x.rosterId === 'r3'), false);
  assert.ok(!detached.classes.includes('1MELEC'));
  assert.deepEqual(S.documentOf(detached).detachedRoster, ['r3']);
});

test('import d’une liste : complète INE et date de naissance au lieu de dupliquer', () => {
  const s = S.cleanState({ classes: ['TMELEC'], students: [{ ...student, rosterId: 'r1' }] });
  const { state: next, added, updated } = S.enrichStudents(s, [
    { lastName: 'MARTIN', firstName: 'Léa', className: 'TMELEC', ine: '123456789AB', birthDate: '01/02/2008' },
    { lastName: 'Petit', firstName: 'Noé', className: 'TMELEC', ine: '', birthDate: '03/04/2008' }]);
  assert.deepEqual([added, updated, next.students.length], [1, 1, 2]);
  const lea = next.students.find(x => x.id === 's1');
  assert.deepEqual([lea.ine, lea.birthDate, lea.rosterId], ['123456789AB', '01/02/2008', 'r1']);
  // Même INE, nom orthographié différemment : même élève
  const again = S.enrichStudents(next, [{ lastName: 'MARTIN-X', firstName: 'Lea', className: 'TMELEC', ine: '123456789ab', birthDate: '' }]);
  assert.deepEqual([again.added, again.updated], [0, 0]);
  assert.deepEqual(S.splitRosterName('ELEVE2 Test'), { lastName: 'ELEVE2', firstName: 'Test' });
  assert.deepEqual(S.splitRosterName('martin léa'), { lastName: 'martin', firstName: 'léa' });
});

// Grille du BO : critères officiels au mot près ; les évaluations déjà notées sur l'ancienne grille gardent leurs niveaux.
test('critères du BO dans SUIVI&PFMP, ancienne grille conservée', () => {
  const e31 = S.exams.find(e => e.key === 'e31'), c2 = e31.competencies.find(c => c.code === 'C2');
  assert.equal(c2.criteria.length, 11);
  assert.equal(c2.criteria[0], S.boCriteria.C2[0]);
  assert.equal(c2.legacyCriteria.length, 4);
  // Ancienne évaluation : clés « C2-0 », niveaux toujours comptés.
  const old = { mastery: {}, tasks: {}, criteria: { 'C2-0': 'N4', 'C2-1': 'N2' } };
  assert.equal(S.hasLegacy(old, c2), true);
  const r = S.competencyResult(old, c2);
  assert.ok(r.evaluated); assert.ok(Math.abs(r.factor - (1 + 1 / 3) / 2) < 1e-9);
  // Nouvelle évaluation : clés « C2-b0 ».
  const fresh = { mastery: {}, tasks: {}, criteria: { [S.criterionKey(c2, 0)]: 'N3' } };
  assert.equal(S.hasLegacy(fresh, c2), false);
  assert.ok(Math.abs(S.competencyResult(fresh, c2).factor - 2 / 3) < 1e-9);
  // Toutes les compétences de E2, E31, E32 utilisent la liste du BO.
  for (const e of S.exams) for (const c of e.competencies) assert.deepEqual(c.criteria, S.boCriteria[c.code]);
});

test('critères du BO rangés sous leur tâche, même table que le référentiel, toutes les tâches du tableau des blocs', () => {
  const S = require('../suivi-core.js');
  global.window = global; require('../referential.js');
  const M = window.MELEC;
  assert.deepEqual(S.boCriterionTasks, M.criterionTasks);
  M.competencies.forEach(c => {
    const map = M.criterionTasks[c.id];
    Object.entries(M.links).filter(([, o]) => o[c.id]).forEach(([tid]) => assert.ok((map[tid] || []).length, `${c.id} / ${tid} : au moins un critère`));
    Object.keys(map).forEach(tid => assert.ok(M.links[tid]?.[c.id], `${c.id} / ${tid} : tâche du tableau des blocs`));
    c.criteria.forEach((_, i) => assert.ok(Object.values(map).some(l => l.includes(i)), `${c.id} critère ${i} placé`));
  });
  assert.ok(M.criterionTasks.C2['T3-1'].includes(7)); // santé-sécurité aussi sous T3-1
  const c2 = S.exams.find(e => e.key === 'e31').competencies.find(c => c.code === 'C2');
  const legacy = S.criteriaByTask(c2);
  assert.equal(legacy.byTask.flat().length + legacy.common.length, c2.criteria.length);
  const per = S.tasksCriteria(c2);
  assert.deepEqual(per.byTask[0], [0, 1]); assert.deepEqual(per.common, []);
  assert.equal(S.taskCriterionKey(c2, 2, 7), 'C2-t2-b7');
  assert.equal(S.taskNoteKey(c2, 2), 'C2-task-2');
  assert.deepEqual(S.emptyEval().notes, {});
});

test('barèmes de certification du référentiel = barèmes des grilles SUIVI&PFMP', () => {
  const S = require('../suivi-core.js');
  global.window = global; require('../referential.js');
  const C = window.MELEC.certification;
  S.exams.forEach(e => {
    const ref = C[e.label]; assert.ok(ref, e.label);
    assert.equal(ref.coef, e.coefficient, e.label + ' coefficient');
    e.competencies.forEach(c => assert.equal(ref.weights[c.code], c.weight, `${e.label} ${c.code}`));
    assert.equal(Object.keys(ref.weights).length, e.competencies.length);
  });
  const total = Object.values(C).reduce((n, e) => n + Object.values(e.weights).reduce((a, w) => a + e.coef * w, 0), 0);
  assert.ok(Math.abs(total - 12) < 1e-9);
});

test('SUIVI : nouvelles évaluations notées par tâche avec maîtrise globale automatique, anciennes inchangées', () => {
  const S = require('../suivi-core.js');
  const c2 = S.exams.find(e => e.key === 'e31').competencies.find(c => c.code === 'C2');
  const old = { mastery: {}, tasks: { 'C2-task-0': 'N4' }, criteria: { 'C2-b0': 'N2' } };
  assert.ok(Math.abs(S.competencyResult(old, c2).factor - (1 + 1 / 3) / 2) < 1e-9); // ancien calcul
  const ev = { mastery: {}, tasks: { 'C2-task-0': 'N4' }, criteria: { 'C2-t0-b0': 'N2' }, scoring: 'v3' };
  const r = S.competencyResult(ev, c2), t0 = (1 + 1 / 3) / 2; // T1-3 et son critère évalué pour T1-3
  assert.equal(r.masteryAuto, 2); assert.equal(r.masteryManual, false); // 67 % → N3
  const mw = c2.tasks.length;
  assert.ok(Math.abs(r.factor - (2 / 3 * mw + t0) / (mw + 1)) < 1e-9);
  assert.equal(S.competencyResult({ ...ev, mastery: { C2: -1 } }, c2).excluded, true);
  assert.equal(S.isBlankEval(undefined), true); assert.equal(S.isBlankEval(old), false);
});


test('résultats attendus du BO présents pour chaque tâche', () => {
  global.window = global; require('../referential.js');
  const M = window.MELEC;
  Object.keys(M.links).forEach(tid => assert.ok((M.expectedResults[tid] || []).length >= 2, tid));
});

test('croisement BO : tâches principales (III.2.1) = grilles SUIVI, dans le tableau des blocs, et chaque critère sur au moins une tâche principale', () => {
  const S = require('../suivi-core.js');
  global.window = global; require('../referential.js');
  const M = window.MELEC;
  S.exams.forEach(e => e.competencies.forEach(c => assert.deepEqual(c.tasks.map(t => t.split(' ')[0]), M.principalTasks[c.code], c.code)));
  M.competencies.forEach(c => {
    const p = M.principalTasks[c.id], m = M.criterionTasks[c.id];
    p.forEach(t => assert.ok(M.links[t]?.[c.id], `${c.id} ${t} dans le tableau des blocs`));
    c.criteria.forEach((_, i) => assert.ok(p.some(t => (m[t] || []).includes(i)), `${c.id} critère ${i} sur une tâche principale`));
  });
});
