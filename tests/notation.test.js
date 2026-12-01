// Notation des activités en atelier : ancien calcul conservé, notation pondérée par compétence, tâche et critère.
const test = require('node:test');
const assert = require('node:assert/strict');
const N = require('../notation.js');
const map = { C2: { 'T1-3': [0, 1], 'T2-1': [5, 8, 9] } };
const base = { competencies: ['C2'], taskSelections: { C2: ['T1-3', 'T2-1'] }, criteria: ['C2:0', 'C2:1', 'C2:5', 'C2:7'], weights: { C2: 1 } };
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);

test('ancien calcul inchangé : moyenne simple de la maîtrise, des tâches et des critères', () => {
  const scores = { 'mastery:C2': 'N4', 'task:C2:T1-3': 'N1', 'C2:0': 'N4', 'C2:7': 'N2' };
  const r = N.activityResult(base, scores, cid => map[cid]);
  close(r.note, 20 * (1 + 0 + 1 + 1 / 3) / 4);
  assert.equal(r.count, 4);
});

test('notation pondérée : tâche = niveau + critères pondérés, compétence = maîtrise + tâches pondérées', () => {
  const a = { ...base, scoring: 'v3', taskWeights: { 'C2:T1-3': 2 }, criterionWeights: { 'C2:1': 3 }, masteryWeights: { C2: 0 } };
  const scores = { 'mastery:C2': 'N4', 'task:C2:T1-3': 'N4', 'C2:0': 'N1', 'C2:1': 'N4', 'task:C2:T2-1': 'N2', 'C2:5': 'N4', 'C2:7': 'N3' };
  const r = N.competencyResult(a, scores, 'C2', map.C2);
  const t13 = (1 * 1 + 0 * 1 + 1 * 3) / 5, t21 = (1 / 3 + 1) / 2, common = 2 / 3; // C2:7 sans tâche = commun
  close(r.tasks['T1-3'], t13); close(r.tasks['T2-1'], t21);
  close(r.factor, (t13 * 2 + t21 * 1 + common * 1) / 4); // maîtrise coef 0
});

test('le choix fait à la création prime sur la table du référentiel', () => {
  const a = { ...base, scoring: 'v3', criterionSelections: { 'T2-1': ['C2:7', 'C2:0'] } };
  const p = N.placeCriteria(a, 'C2', map.C2);
  assert.deepEqual(p.byTask['T2-1'].sort(), ['C2:0', 'C2:5', 'C2:7']);
  assert.deepEqual(p.byTask['T1-3'], ['C2:1']);
  assert.deepEqual(p.common, []);
});

test('NE sur la maîtrise globale exclut la compétence', () => {
  const r = N.activityResult({ ...base, scoring: 'v3' }, { 'mastery:C2': 'NE', 'C2:0': 'N4' });
  assert.equal(r.note, null); assert.equal(r.count, 0);
});

test('maîtrise globale automatique : niveau le plus proche de la moyenne pondérée, compté dans la note', () => {
  const a = { ...base, scoring: 'v3', masteryWeights: { C2: 2 } };
  const scores = { 'task:C2:T1-3': 'N4', 'C2:0': 'N4', 'C2:1': 'N3', 'task:C2:T2-1': 'N3' };
  const r = N.competencyResult(a, scores, 'C2', map.C2);
  const t13 = (1 + 1 + 2 / 3) / 3, t21 = 2 / 3, detail = (t13 + t21) / 2;
  close(r.detail, detail); assert.equal(r.masteryAuto, 'N3'); // 78 % → N3 assert.equal(r.masteryManual, false);
  close(r.factor, (2 / 3 * 2 + t13 + t21) / 4);
  const manual = N.competencyResult(a, { ...scores, 'mastery:C2': 'N2' }, 'C2', map.C2);
  assert.equal(manual.masteryManual, true); close(manual.factor, (1 / 3 * 2 + t13 + t21) / 4);
  assert.equal(N.nearestLevel(0.1), 'N1'); assert.equal(N.nearestLevel(0.4), 'N2'); assert.equal(N.nearestLevel(0.7), 'N3');
});

test('notation par tâche : un critère retenu pour deux tâches est évalué pour chacune', () => {
  const a = { ...base, scoring: 'v3', criterionSelections: { 'T1-3': ['C2:7'], 'T2-1': ['C2:7'] }, criteria: ['C2:7'] };
  const p = N.placeCriteria(a, 'C2', map.C2);
  assert.deepEqual(p.byTask, { 'T1-3': ['C2:7'], 'T2-1': ['C2:7'] });
  const scores = { 'C2:7@T1-3': 'N4', 'C2:7@T2-1': 'N1' };
  const r = N.competencyResult(a, scores, 'C2', map.C2);
  close(r.tasks['T1-3'], 1); close(r.tasks['T2-1'], 0);
  assert.equal(r.count, 2); // 2 notes posées sur 5 (maîtrise, 2 tâches, 2 critères)
  assert.equal(r.total, 5);
  close(N.competencyResult(a, { 'C2:7': 'N4' }, 'C2', map.C2).tasks['T2-1'], 1); // repli sur la note du critère seul
});
