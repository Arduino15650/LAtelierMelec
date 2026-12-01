// Notation des activités en atelier, commune à l'espace enseignant et à l'espace élève.
//
// Une activité suit le chemin : compétences → tâches de chaque compétence → critères de chaque tâche.
//
// Activités créées avec la notation pondérée (activity.scoring === 'v3') :
//  - note d'une tâche = moyenne pondérée de son propre niveau (coef 1) et de ses critères (coef de chaque critère) ;
//  - note d'une compétence = moyenne pondérée de la maîtrise globale (coef de maîtrise), de ses tâches (coef de chaque tâche)
//    et, s'il y en a, des critères « communs » rangés hors tâche (coef 1) ;
//  - note /20 = moyenne pondérée des compétences (poids de chaque compétence).
// Les anciennes activités gardent leur calcul (moyenne simple de la maîtrise, des tâches et des critères)
// pour qu'aucune note déjà donnée ne change.
// NE est exclu du calcul ; NE sur la maîtrise globale exclut toute la compétence.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MelecNotation = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const LEVELS = { N1: 0, N2: 1 / 3, N3: 2 / 3, N4: 1 };
  const LEGACY = { 0: 0, 1: 0, 2: 1 / 3, 3: 2 / 3, 4: 1 };
  const levelFactor = value => Object.prototype.hasOwnProperty.call(LEVELS, value) ? LEVELS[value]
    : Object.prototype.hasOwnProperty.call(LEGACY, value) ? LEGACY[value] : null;
  // Toute valeur enregistrée qui n'est pas un niveau (NE…) sur la maîtrise globale exclut la compétence.
  // Niveau le plus proche d'une moyenne (0 à 1) : N1 < 1/6 ≤ N2 < 1/2 ≤ N3 < 5/6 ≤ N4.
  const nearestLevel = f => f < 1 / 6 ? 'N1' : f < 1 / 2 ? 'N2' : f < 5 / 6 ? 'N3' : 'N4';
  const isNE = value => value !== undefined && levelFactor(value) === null;
  const coef = value => { const n = Number(value); return Number.isFinite(n) && n >= 0 ? n : 1; };
  const weighted = items => {
    const valid = items.filter(i => i.factor !== null && i.weight > 0);
    const w = valid.reduce((s, i) => s + i.weight, 0);
    return w ? valid.reduce((s, i) => s + i.factor * i.weight, 0) / w : null;
  };

  const taskIds = (activity, cid) => {
    const selected = activity.taskSelections?.[cid];
    return Array.isArray(selected) ? selected : (Array.isArray(activity.tasks) ? activity.tasks : []);
  };
  const criterionKeys = (activity, cid) => (Array.isArray(activity.criteria) ? activity.criteria : []).filter(key => String(key).split(':')[0] === cid);
  const taskWeight = (activity, cid, tid) => coef(activity.taskWeights?.[`${cid}:${tid}`]);
  const criterionWeight = (activity, key) => coef(activity.criterionWeights?.[key]);
  const masteryWeight = (activity, cid) => coef(activity.masteryWeights?.[cid]);

  // Range les critères retenus sous leur tâche : d'abord le choix fait à la création de l'activité
  // (criterionSelections), sinon la table du référentiel (mapping = MELEC.criterionTasks[cid]).
  // Renvoie { byTask: { tid: [clés] }, common: [clés sans tâche], other: [clés d'une tâche non retenue] }.
  function placeCriteria(activity, cid, mapping) {
    const keys = criterionKeys(activity, cid), tasks = taskIds(activity, cid), chosen = activity.criterionSelections || {}, v3 = activity.scoring === 'v3';
    const byTask = {}, common = [], other = [];
    keys.forEach(key => {
      // Un critère retenu pour plusieurs tâches est évalué pour chacune (notation par tâche).
      const picked = tasks.filter(tid => Array.isArray(chosen[tid]) && chosen[tid].includes(key));
      if (picked.length) { (v3 ? picked : picked.slice(0, 1)).forEach(tid => (byTask[tid] ??= []).push(key)); return; }
      const index = Number(String(key).split(':')[1]), owners = Object.keys(mapping || {}).filter(tid => (mapping[tid] || []).includes(index));
      const tid = tasks.find(t => owners.includes(t));
      if (tid) (byTask[tid] ??= []).push(key);
      else if (owners.length) other.push(key);
      else common.push(key);
    });
    return { byTask, common, other };
  }
  // Clé de note d'un critère sous une tâche (notation par tâche) ; repli sur la clé du critère seul.
  const criterionScoreKey = (activity, key, tid) => activity.scoring === 'v3' && tid ? `${key}@${tid}` : key;
  const criterionValue = (activity, scores, key, tid) => { const k = criterionScoreKey(activity, key, tid); return scores[k] !== undefined ? scores[k] : scores[key]; };

  function competencyResult(activity, scores, cid, mapping) {
    scores = scores || {};
    const tasks = taskIds(activity, cid), keys = criterionKeys(activity, cid), masteryKey = `mastery:${cid}`;
    const taskKeys = tasks.map(tid => `task:${cid}:${tid}`), allKeys = [masteryKey, ...taskKeys, ...keys];
    const count = allKeys.filter(key => levelFactor(scores[key]) !== null).length;
    if (isNE(scores[masteryKey])) return { factor: null, count: 0, total: allKeys.length, tasks: {} };
    if (activity.scoring !== 'v3') {
      const factors = allKeys.map(key => levelFactor(scores[key])).filter(v => v !== null);
      return { factor: factors.length ? factors.reduce((s, v) => s + v, 0) / factors.length : null, count, total: allKeys.length, tasks: {} };
    }
    const placed = placeCriteria(activity, cid, mapping), taskResults = {};
    const values = [scores[masteryKey], ...taskKeys.map(k => scores[k]), ...tasks.flatMap(tid => (placed.byTask[tid] || []).map(key => criterionValue(activity, scores, key, tid))), ...[...placed.common, ...placed.other].map(key => scores[key])];
    const v3Count = values.filter(v => levelFactor(v) !== null).length, v3Total = values.length;
    const items = [];
    tasks.forEach(tid => {
      const factor = weighted([{ factor: levelFactor(scores[`task:${cid}:${tid}`]), weight: 1 },
        ...(placed.byTask[tid] || []).map(key => ({ factor: levelFactor(criterionValue(activity, scores, key, tid)), weight: criterionWeight(activity, key) }))]);
      taskResults[tid] = factor;
      items.push({ factor, weight: taskWeight(activity, cid, tid) });
    });
    const loose = [...placed.common, ...placed.other];
    if (loose.length) items.push({ factor: weighted(loose.map(key => ({ factor: levelFactor(scores[key]), weight: criterionWeight(activity, key) }))), weight: 1 });
    // Maîtrise globale : si l'enseignant ne l'a pas positionnée, elle prend automatiquement le niveau
    // le plus proche de la moyenne pondérée des tâches et critères (même couleur), et compte dans la note.
    const detail = weighted(items), manual = levelFactor(scores[masteryKey]) !== null;
    const masteryAuto = detail === null ? null : nearestLevel(detail);
    const masteryFactor = manual ? levelFactor(scores[masteryKey]) : masteryAuto ? LEVELS[masteryAuto] : null;
    const factor = weighted([{ factor: masteryFactor, weight: masteryWeight(activity, cid) }, ...items]);
    return { factor, count: v3Count, total: v3Total, tasks: taskResults, detail, masteryAuto, masteryManual: manual };
  }

  // mappingFor(cid) → MELEC.criterionTasks[cid] (facultatif).
  function activityResult(activity, scores, mappingFor) {
    const competencies = (Array.isArray(activity.competencies) ? activity.competencies : []).map(id => ({
      id, weight: Number(activity.weights?.[id]) || 1, ...competencyResult(activity, scores, id, mappingFor ? mappingFor(id) : undefined)
    }));
    const rated = competencies.filter(c => c.factor !== null), weight = rated.reduce((s, c) => s + c.weight, 0);
    return {
      note: weight ? 20 * rated.reduce((s, c) => s + c.factor * c.weight, 0) / weight : null,
      count: rated.reduce((s, c) => s + c.count, 0), competencies: rated, all: competencies
    };
  }

  return { levelFactor, nearestLevel, criterionScoreKey, criterionValue, coef, taskIds, criterionKeys, taskWeight, criterionWeight, masteryWeight, placeCriteria, competencyResult, activityResult };
});
