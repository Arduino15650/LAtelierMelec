const $ = s => document.querySelector(s),
  $$ = s => [...document.querySelectorAll(s)];
const KEY = 'melec-evaluation-v1';
let state = load(),
  draft = null,
  step = 1,
  currentId = null,
  gradeActivityId = null,
  gradeClass = '',
  gradeStudent = '';
window.addEventListener('melec-reset-selection', () => {
  draft = null;
  step = 1;
  currentId = null;
  gradeActivityId = null;
  gradeClass = '';
  gradeStudent = '';
});
function createId() {
  return globalThis.crypto?.randomUUID?.() || `melec-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}
function cloneData(value) {
  return typeof structuredClone === 'function' ? structuredClone(value) : JSON.parse(JSON.stringify(value));
}
function normalizeActivity(activity) {
  const a = activity && typeof activity === 'object' ? activity : {};
  return {
    ...a,
    id: a.id || createId(),
    title: String(a.title || ''),
    className: String(a.className || ''),
    sector: Array.isArray(a.sector) ? a.sector : a.sector ? [a.sector] : [],
    tasks: Array.isArray(a.tasks) ? a.tasks : [],
    competencies: Array.isArray(a.competencies) ? a.competencies : [],
    criteria: Array.isArray(a.criteria) ? a.criteria : [],
    studentIds: Array.isArray(a.studentIds) ? a.studentIds : [],
    taskSelections: a.taskSelections && typeof a.taskSelections === 'object' ? a.taskSelections : {},
    criterionSelections: a.criterionSelections && typeof a.criterionSelections === 'object' ? a.criterionSelections : {},
    weights: a.weights && typeof a.weights === 'object' ? a.weights : {},
    taskWeights: a.taskWeights && typeof a.taskWeights === 'object' ? a.taskWeights : {},
    criterionWeights: a.criterionWeights && typeof a.criterionWeights === 'object' ? a.criterionWeights : {},
    masteryWeights: a.masteryWeights && typeof a.masteryWeights === 'object' ? a.masteryWeights : {},
    scores: a.scores && typeof a.scores === 'object' ? a.scores : {},
    feedback: a.feedback && typeof a.feedback === 'object' ? a.feedback : {}
  };
}
function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    return {
      ...(saved && typeof saved === 'object' ? saved : {}),
      activities: Array.isArray(saved?.activities) ? saved.activities.map(normalizeActivity) : [],
      students: Array.isArray(saved?.students)
        ? saved.students
            .filter(Boolean)
            .map(s => ({ ...s, id: s.id || createId(), name: String(s.name || ''), className: String(s.className || '') }))
        : []
    };
  } catch {
    return { activities: [], students: [] };
  }
}
function save() {
  localStorage.setItem(KEY, JSON.stringify(state));
}
// Valeur passée à une fonction depuis un attribut onclick : chaîne JavaScript sûre (apostrophes, guillemets, balises).
function jsq(v) {
  return esc(JSON.stringify(String(v ?? '')));
}
function esc(v = '') {
  return String(v).replace(/[&<>'"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[c]);
}
function toast(t) {
  $('#toast').textContent = t;
  $('#toast').classList.add('show');
  setTimeout(() => $('#toast').classList.remove('show'), 1800);
}
function show(name) {
  if (!$('#' + name + 'View')) name = 'teaching';
  $$('.view').forEach(v => v.classList.add('hidden'));
  $('#' + name + 'View').classList.remove('hidden');
  $$('.nav').forEach(n => n.classList.toggle('active', n.dataset.view === name));
  if (name === 'activities') renderActivities();
  if (name === 'students') renderStudents();
  if (name === 'referential') renderReferential();
}
$$('.nav').forEach(n => (n.onclick = () => show(n.dataset.view)));
function renderActivities() {
  const done = state.activities.filter(a => Object.keys(a.scores || {}).length).length,
    classes = [...new Set(state.activities.map(a => a.className || 'Classe non précisée'))].sort((a, b) =>
      a.localeCompare(b, 'fr', { numeric: true })
    );
  $('#activitiesView').innerHTML =
    `<div class="page-head activities-page-head"><div><h1>Activités en situation professionnelle</h1><p class="activities-description">Situations créées et évaluations selon les critères du Référentiel MELEC 2024.</p><p class="official-reference">Arrêté du 1er mars 2024 — Bac Pro MELEC • JORF n°57 du 8 mars 2024</p></div></div>${
      state.activities.length
        ? `<div class="activity-class-list">${classes
            .map(className => {
              const activities = state.activities
                .filter(a => (a.className || 'Classe non précisée') === className)
                .sort((a, b) => (b.date || '').localeCompare(a.date || '') || a.title.localeCompare(b.title, 'fr'));
              return `<details class="activity-class-group"><summary><div><strong>${esc(className)}</strong><span>${activities.length} activité(s)</span></div></summary><div class="activity-class-content">${activities.map(card).join('')}</div></details>`;
            })
            .join('')}</div>`
        : `<div class="panel empty"><div class="symbol">▦</div><h2>Aucune activité</h2><p>Commencez par créer votre première situation d’évaluation.</p></div>`
    }<div class="stats bottom-stats"><div class="stat"><strong>${state.activities.length}</strong><span>activités enregistrées</span></div><div class="stat"><strong>${done}</strong><span>activités avec évaluations</span></div><button class="stat new-activity-stat" onclick="newActivity()"><span class="plus">+</span><div><strong>Nouvelle activité</strong><span>Créer une situation professionnelle</span></div></button></div>`;
}
function card(a) {
  const evaluated = state.students.filter(s => s.className === a.className && scoreResult(a, s).count > 0).length;
  return `<details class="activity-card activity-entry"><summary class="activity-entry-summary"><div><h3>${esc(a.title)}</h3><span>${esc(a.date || 'Sans date')} • ${a.tasks.length} tâche(s)</span></div>${evaluated ? `<span class="evaluated-count">${evaluated} évalué(s)</span>` : ''}</summary><div class="activity-entry-body"><div class="chips">${a.competencies.map(c => `<span class="chip">${c}</span>`).join('')}</div><div class="meta">${a.tasks.length} tâche(s) • ${a.criteria.length} critère(s)</div><details class="activity-actions"><summary>Choisir une action</summary><div class="activity-actions-menu"><button class="button small primary" onclick="grade(${jsq(a.id)})">Évaluer</button><button class="button small results-button" onclick="viewEvaluated(${jsq(a.id)})">Élèves évalués</button><button class="button small" onclick="editActivity(${jsq(a.id)})">Modifier</button><button class="button small" onclick="printActivity(${jsq(a.id)})">Imprimer</button><button class="button small danger" onclick="removeActivity(${jsq(a.id)})">Supprimer</button></div></details></div></details>`;
}
function newActivity() {
  draft = {
    id: createId(),
    title: '',
    className: '',
    date: new Date().toISOString().slice(0, 10),
    context: '',
    sector: [],
    situation: 'Formative',
    resources: '',
    tasks: [],
    taskSelections: {},
    competencies: [],
    criteria: [],
    criterionSelections: {},
    weights: {},
    scores: {}
  };
  currentId = null;
  step = 1;
  renderEditor();
}
function activitySectors(a) {
  return Array.isArray(a.sector) ? a.sector : a.sector ? [a.sector] : [];
}
function ensureSelectionMaps() {
  if (!draft.taskSelections) {
    draft.taskSelections = {};
    draft.tasks.forEach(tid => {
      const cid = draft.competencies.find(c => (MELEC.links[tid] || {})[c]);
      if (cid) (draft.taskSelections[cid] ??= []).push(tid);
    });
  }
  if (!draft.criterionSelections) {
    draft.criterionSelections = {};
    draft.criteria.forEach(key => {
      const cid = key.split(':')[0],
        tid = draft.tasks.find(t => (draft.taskSelections[cid] || []).includes(t));
      if (tid) (draft.criterionSelections[tid] ??= []).push(key);
    });
  }
  syncDraftSelections();
}
function syncDraftSelections() {
  draft.tasks = [...new Set(Object.values(draft.taskSelections || {}).flat())];
  draft.criteria = [...new Set(Object.values(draft.criterionSelections || {}).flat())];
}
function editActivity(id) {
  const a = state.activities.find(x => x.id === id);
  if (!a) return toast('Activité introuvable.');
  draft = cloneData(a);
  draft.sector = activitySectors(draft);
  if (!['Formative', 'Certificative'].includes(draft.situation)) draft.situation = 'Formative';
  ensureSelectionMaps();
  currentId = id;
  step = 1;
  renderEditor();
}
function renderEditor() {
  showRaw('editor');
  const steps = ['Informations', 'Compétences', 'Tâches associées', 'Critères', 'Vérification'];
  $('#editorView').innerHTML =
    `<div class="page-head"><div><h1>${currentId ? 'Modifier' : 'Nouvelle'} activité</h1><p>Construction guidée à partir du référentiel MELEC.</p></div></div><div class="stepper" aria-label="Progression de la création">${steps.map((s, i) => `<div class="step ${step === i + 1 ? 'active' : ''}" ${step === i + 1 ? 'aria-current="step"' : ''}><b>${i + 1}</b><span>${s}</span></div>`).join('')}</div><div class="panel">${editorBody()}</div><div class="editor-footer"><button class="button" onclick="cancelEdit()">Annuler</button><div>${step > 1 ? '<button class="button" onclick="prevStep()">Précédent</button> ' : ''}<button class="button primary" onclick="nextStep()">${step === 5 ? 'Enregistrer' : 'Continuer'}</button></div></div>`;
  bindEditor();
}
function showRaw(name) {
  $$('.view').forEach(v => v.classList.add('hidden'));
  $('#' + name + 'View').classList.remove('hidden');
  $$('.nav').forEach(n => n.classList.remove('active'));
}
function editorBody() {
  if (step === 1) {
    const classes = [...new Set([...classNames(), draft.className].filter(Boolean))];
    return `<h2 class="panel-title">Cadre de l’activité</h2><div class="bo-note"><strong>Association obligatoire</strong> — L’activité sera liée à la classe choisie. Seuls les élèves de cette classe pourront ensuite être évalués.</div><div class="form-grid"><div class="field full"><label>Titre *</label><input id="fTitle" value="${esc(draft.title)}" placeholder="Ex. Mise en service d’un tableau électrique"></div><div class="field"><label>Classe associée *</label><select id="fClass" required><option value="">Choisir une classe…</option>${classes.map(c => `<option value="${esc(c)}" ${draft.className === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>${classes.length ? '' : '<small class="error-text">Créez ou importez d’abord une classe dans l’onglet Élèves.</small>'}</div><div class="field"><label>Date</label><input id="fDate" type="date" value="${draft.date}"></div><div class="field"><label>Secteurs d’activité (plusieurs choix possibles)</label><details class="selection-dropdown compact-dropdown"><summary>${activitySectors(draft).length ? activitySectors(draft).join(' • ') : 'Choisir un ou plusieurs secteurs'}</summary><div class="sector-options">${MELEC.sectors.map(s => `<label class="criterion"><input type="checkbox" name="sector" value="${esc(s)}" ${activitySectors(draft).includes(s) ? 'checked' : ''}>${esc(s)}</label>`).join('')}</div></details></div><div class="field"><label>Type d’évaluation</label><select id="fSituation"><option ${draft.situation === 'Formative' ? 'selected' : ''}>Formative</option><option ${draft.situation === 'Certificative' ? 'selected' : ''}>Certificative</option></select></div><div class="field full"><label>Contexte professionnel</label><textarea id="fContext" placeholder="Décrivez la situation, le support et le travail demandé…">${esc(draft.context || '')}</textarea></div><div class="field full"><label>Ressources mises à disposition</label><textarea id="fResources" placeholder="Dossiers techniques, appareils de mesure, outils numériques, EPI…">${esc(draft.resources || '')}</textarea></div></div>`;
  }
  if (step === 2)
    return `<h2 class="panel-title">1. Choisissez une ou plusieurs compétences</h2><div class="bo-note"><strong>Sélection manuelle</strong> — Seules les compétences que vous cochez seront retenues. Elles détermineront exactement les tâches proposées à l’étape suivante.</div><details class="selection-dropdown"><summary>${draft.competencies.length ? draft.competencies.length + ' compétence(s) sélectionnée(s)' : 'Ouvrir la liste des compétences'}</summary><div class="select-list">${MELEC.competencies.map(c => `<label class="select-row"><input type="checkbox" name="comp" value="${c.id}" ${draft.competencies.includes(c.id) ? 'checked' : ''}><div><strong>${c.id} — ${c.label}</strong><small><b>${c.unit}</b> • ${c.knowledge.map(k => MELEC.knowledge[k]).join(', ')}</small></div></label>`).join('')}</div></details>`;
  if (step === 3)
    return `<h2 class="panel-title">2. Choisissez les tâches par compétence</h2><div class="bo-note"><strong>Principales tâches de chaque compétence (BO, pages 29 à 32)</strong> — Choisissez une ou plusieurs tâches parmi celles de la compétence. Une tâche commune à plusieurs compétences est signalée ; elle se coche séparément dans chaque compétence. <strong>Coef</strong> — poids de la tâche dans la note de la compétence, tiré du référentiel : 2 si la liaison tâche-compétence est essentielle, 1 si elle est secondaire. Modifiable.</div><div class="criteria-dropdowns">${draft.competencies
      .map(cid => {
        const c = MELEC.competencies.find(x => x.id === cid),
          selected = draft.taskSelections[cid] || [],
          principal = MELEC.principalTasks?.[cid] || [],
          tasks = MELEC.tasks.filter(t =>
            principal.length ? principal.includes(t.id) || selected.includes(t.id) : (MELEC.links[t.id] || {})[cid]
          );
        return `<details class="selection-dropdown" data-task-competence="${cid}"><summary><strong>${c.id} — ${c.label}</strong><span>${selected.length}/${tasks.length} tâche(s)</span></summary><div class="select-list"><div class="coef-row mastery-coef"><span><strong>Maîtrise globale de la compétence</strong><small>Niveau d’ensemble NE à N4 · par défaut, somme des coefficients des tâches retenues</small></span>${coefInput('mastery', cid, draft.masteryWeights?.[cid] ?? masteryDefault(cid))}</div>${tasks.length ? tasks.map(t => `<div class="select-row-wrap"><label class="select-row"><input type="checkbox" name="task" data-competence="${cid}" value="${t.id}" ${selected.includes(t.id) ? 'checked' : ''}><div><strong>${t.id} — ${t.label}</strong><small>${sharedWith(cid, t.id)} ${(MELEC.principalTasks?.[cid] || []).includes(t.id) ? '' : 'Tâche secondaire (déjà retenue) • '}Autonomie ${t.autonomy.toLowerCase()} • Liaison ${(MELEC.links[t.id] || {})[cid] === 2 ? 'essentielle' : 'secondaire'}</small></div></label>${coefInput('task', cid + ':' + t.id, taskCoef(cid, t.id))}</div>`).join('') : '<p class="meta">Aucune tâche associée dans le référentiel.</p>'}</div></details>`;
      })
      .join('')}</div>`;
  if (step === 4)
    return `<h2 class="panel-title">3. Choisissez les critères par tâche</h2><div class="bo-note"><strong>Critères par tâche</strong> — Pour chaque tâche retenue, tous les critères d’évaluation de la compétence (BO, pages 29 à 32) sont proposés ; ceux qui correspondent aux résultats attendus de la tâche sont signalés. Choisissez-en un ou plusieurs. Un critère retenu pour plusieurs tâches est évalué pour chacune, et chaque critère pourra recevoir une précision lors de l’évaluation. <strong>Coef</strong> — poids du critère dans la note de la tâche ; 1 par défaut, le BO ne pondérant pas les critères entre eux.</div><div class="criteria-dropdowns">${draft.tasks
      .map(tid => {
        const t = MELEC.tasks.find(x => x.id === tid),
          cids = draft.competencies.filter(cid => (draft.taskSelections[cid] || []).includes(tid)),
          selected = draft.criterionSelections[tid] || [];
        return `<details class="selection-dropdown" data-task-criteria="${tid}"><summary><strong>${t.id} — ${t.label}</strong><span>${selected.length} critère(s) sélectionné(s)</span></summary>${(MELEC.expectedResults?.[tid] || []).length ? `<div class="expected-results"><h4 class="criteria-subtitle">Résultats attendus de ${tid} (BO)</h4><ul>${MELEC.expectedResults[tid].map(r => `<li>${esc(r)}</li>`).join('')}</ul></div>` : ''}<div class="task-criteria-groups">${cids
          .map(cid => {
            const c = MELEC.competencies.find(x => x.id === cid),
              g = criterionGroups(cid, tid),
              row = i => {
                const key = c.id + ':' + i,
                  elsewhere = draft.tasks.filter(t => t !== tid && (draft.criterionSelections[t] || []).includes(key));
                return `<div class="criterion-row"><label class="criterion"><input type="checkbox" name="criterion" data-task="${tid}" value="${key}" ${selected.includes(key) ? 'checked' : ''}><span>${cr(c, i)}${g.linked.includes(i) ? `<small class="criterion-suggested">en lien avec les résultats attendus de ${tid}</small>` : ''}${elsewhere.length ? `<small class="criterion-elsewhere">aussi retenu pour ${elsewhere.join(', ')} · évalué pour chaque tâche</small>` : ''}</span></label>${coefInput('criterion', key, draft.criterionWeights?.[key])}</div>`;
              };
            return `<section class="task-criterion-group" data-criterion-competence="${cid}"><h3>${c.id} — ${c.label}</h3><div class="criteria-box"><h4 class="criteria-subtitle">Critères d’évaluation de ${c.id} (BO) · choisissez un ou plusieurs critères pour ${tid}</h4>${c.criteria.map((_, i) => row(i)).join('')}</div></section>`;
          })
          .join('')}</div></details>`;
      })
      .join('')}</div>`;
  return `<h2 class="panel-title">Vérification</h2><div class="form-grid verification-summary"><div><span class="meta">Activité</span><h3>${esc(draft.title)}</h3><p>${esc(draft.context || 'Aucun contexte renseigné')}</p><p><b>Secteurs :</b> ${esc(activitySectors(draft).join(', ') || 'Non renseigné')} • <b>Évaluation :</b> ${esc(draft.situation || 'Formative')}</p></div><div><span class="meta">Sélection</span><h3>${draft.tasks.length} tâche(s), ${draft.competencies.length} compétence(s)</h3><p>${draft.criteria.length} critère(s) évalué(s) • Unités ${[...new Set(draft.competencies.map(id => MELEC.competencies.find(c => c.id === id).unit))].join(', ')}</p></div></div>${draft.scoring === 'v3' || !hasAnyScore(draft) ? '<div class="bo-note"><strong>Notation pondérée</strong> — note de chaque tâche = niveau de la tâche (coef 1) et ses critères (leur coef) ; note de la compétence = maîtrise globale et tâches (leur coef) ; note /20 = compétences (leur poids ci-dessous).</div>' : '<div class="bo-note"><strong>Calcul conservé</strong> — cette activité a déjà des notes : l’ancien calcul (moyenne simple de la maîtrise, des tâches et des critères) est gardé pour ne modifier aucune note. Les coefficients des tâches et des critères ne s’appliquent pas à cette activité.</div>'}<div class="table-wrap"><table class="verification-table"><thead><tr><th>Compétence / unité</th><th>Critères</th><th>Poids dans la note /20</th></tr></thead><tbody>${draft.competencies
    .map(
      id =>
        `<tr><td data-label="Compétence"><strong>${id}</strong> <span class="chip">${MELEC.competencies.find(c => c.id === id).unit}</span> ${MELEC.competencies.find(c => c.id === id).label}</td><td data-label="Critères">${draft.criteria.filter(x => x.startsWith(id + ':')).length}</td><td data-label="Poids">${(() => {
          const info = officialInfo(id),
            fresh = weightIsNew(draft),
            v =
              draft.scoring === 'v3'
                ? (draft.weights[id] ?? officialWeight(id))
                : fresh
                  ? draft._weightsTouched?.[id]
                    ? draft.weights[id]
                    : officialWeight(id)
                  : draft.weights[id] || suggestedWeight(id);
          return `<label class="coef-input"><span>poids</span><input type="number" min="0" max="20" step="0.05" inputmode="decimal" data-weight="${id}" value="${v}"></label>${info ? `<small class="weight-source">${fresh ? 'Barème national' : 'Barème national (pour information)'} : ${fmtNum(info.bareme * 100)} % de ${info.ep} (coef ${info.coef}) → ${fmtNum(officialWeight(id))}</small>` : ''}`;
        })()}</td></tr>`
    )
    .join('')}</tbody></table></div>`;
}
function classNames() {
  return [...new Set(state.students.map(s => s.className).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'));
}
function linkedTasks() {
  return MELEC.tasks.filter(t => Object.keys(MELEC.links[t.id] || {}).some(c => draft.competencies.includes(c)));
}
function suggestedWeight(cid) {
  return Math.max(1, ...draft.tasks.map(t => (MELEC.links[t] || {})[cid] || 0));
}
// Pondérations tirées du référentiel : compétence = coef de l'épreuve × barème national ; tâche = liaison du BO (2 essentielle, 1 secondaire) ;
// critère = 1 (le BO ne les pondère pas) ; maîtrise globale = somme des coefs des tâches (le positionnement global pèse autant que le détail).
function officialWeight(cid) {
  for (const [ep, e] of Object.entries(MELEC.certification || {}))
    if (e.weights[cid] !== undefined) return Math.round(e.coef * e.weights[cid] * 100) / 100;
  return 1;
}
function officialInfo(cid) {
  for (const [ep, e] of Object.entries(MELEC.certification || {}))
    if (e.weights[cid] !== undefined) return { ep, coef: e.coef, bareme: e.weights[cid] };
  return null;
}
function taskDefault(cid, tid) {
  return (MELEC.links[tid] || {})[cid] || 1;
}
function taskCoef(cid, tid) {
  const v = draft.taskWeights?.[cid + ':' + tid];
  return v === undefined ? taskDefault(cid, tid) : v;
}
function masteryDefault(cid) {
  return (draft.taskSelections?.[cid] || []).reduce((n, tid) => n + taskCoef(cid, tid), 0) || 1;
}
function weightIsNew(a) {
  return a.scoring === 'v3' || !hasAnyScore(a);
}
function fmtNum(n) {
  return String(Math.round(n * 100) / 100).replace('.', ',');
}
function hasAnyScore(a) {
  return Object.values(a.scores || {}).some(x => x && Object.keys(x).length);
}
function coefInput(kind, key, value) {
  const v = value === undefined || value === null || value === '' ? 1 : value;
  return `<label class="coef-input" title="Coefficient"><span>coef</span><input type="number" min="0" max="10" step="0.5" inputmode="decimal" data-${kind}-weight="${key}" value="${v}"></label>`;
}
function cr(c, i) {
  return esc(c.criteria[i]);
}
function sharedWith(cid, tid) {
  const others = Object.entries(MELEC.principalTasks || {})
    .filter(([c, l]) => c !== cid && l.includes(tid))
    .map(([c]) => c);
  return others.length
    ? `<b class="task-shared">Tâche commune avec ${others.map(c => (draft.competencies.includes(c) ? `<u>${c}</u>` : c)).join(', ')}</b> •`
    : '';
}
function criterionGroups(cid, tid) {
  const c = MELEC.competencies.find(x => x.id === cid),
    map = MELEC.criterionTasks?.[cid] || {},
    own = map[tid] || [],
    used = new Set(Object.values(map).flat()),
    linked = [],
    common = [],
    others = [];
  c.criteria.forEach((_, i) => {
    if (own.includes(i)) linked.push(i);
    else if (!used.has(i)) common.push(i);
    else others.push(i);
  });
  return { linked, common, others };
}
function setCoef(store, key, value) {
  draft[store] ??= {};
  const n = Number(String(value).replace(',', '.'));
  if (!Number.isFinite(n) || n < 0) delete draft[store][key];
  else draft[store][key] = n;
}
function bindEditor() {
  if (step === 1) {
    ['Title', 'Class', 'Date', 'Context', 'Situation', 'Resources'].forEach(
      k =>
        ($('#f' + k).oninput = e =>
          (draft[
            { Title: 'title', Class: 'className', Date: 'date', Context: 'context', Situation: 'situation', Resources: 'resources' }[k]
          ] = e.target.value))
    );
    $$('[name=sector]').forEach(
      x =>
        (x.onchange = () => {
          draft.sector = $$('[name=sector]:checked').map(v => v.value);
          const summary = $('.compact-dropdown>summary');
          if (summary) summary.textContent = draft.sector.length ? draft.sector.join(' • ') : 'Choisir un ou plusieurs secteurs';
        })
    );
  }
  if (step === 2)
    $$('[name=comp]').forEach(
      x =>
        (x.onchange = () => {
          draft.competencies = $$('[name=comp]:checked').map(v => v.value);
          if (!x.checked) {
            delete draft.taskSelections[x.value];
            delete draft.weights[x.value];
          }
          syncDraftSelections();
          Object.keys(draft.criterionSelections).forEach(t => {
            if (!draft.tasks.includes(t)) delete draft.criterionSelections[t];
            else draft.criterionSelections[t] = draft.criterionSelections[t].filter(k => draft.competencies.includes(k.split(':')[0]));
          });
          syncDraftSelections();
          const summary = $('.selection-dropdown>summary');
          if (summary)
            summary.textContent = draft.competencies.length
              ? draft.competencies.length + ' compétence(s) sélectionnée(s)'
              : 'Ouvrir la liste des compétences';
        })
    );
  if (step === 3)
    $$('[name=task]').forEach(
      x =>
        (x.onchange = e => {
          const cid = e.target.dataset.competence,
            tid = e.target.value;
          draft.taskSelections[cid] ??= [];
          if (e.target.checked) {
            if (!draft.taskSelections[cid].includes(tid)) draft.taskSelections[cid].push(tid);
          } else draft.taskSelections[cid] = draft.taskSelections[cid].filter(t => t !== tid);
          syncDraftSelections();
          if (!draft.tasks.includes(tid)) delete draft.criterionSelections[tid];
          else {
            const allowedCids = draft.competencies.filter(c => (draft.taskSelections[c] || []).includes(tid));
            draft.criterionSelections[tid] = (draft.criterionSelections[tid] || []).filter(k => allowedCids.includes(k.split(':')[0]));
          }
          syncDraftSelections();
          const d = e.target.closest('[data-task-competence]');
          if (d) {
            const available = MELEC.tasks.filter(t => (MELEC.links[t.id] || {})[cid]).length;
            d.querySelector('summary span').textContent = (draft.taskSelections[cid] || []).length + '/' + available + ' tâche(s)';
          }
        })
    );
  if (step === 4)
    $$('[name=criterion]').forEach(
      x =>
        (x.onchange = e => {
          const tid = e.target.dataset.task,
            key = e.target.value;
          draft.criterionSelections[tid] ??= [];
          if (e.target.checked) {
            if (!draft.criterionSelections[tid].includes(key)) draft.criterionSelections[tid].push(key);
          } else draft.criterionSelections[tid] = draft.criterionSelections[tid].filter(k => k !== key);
          syncDraftSelections();
          const d = e.target.closest('[data-task-criteria]');
          if (d) d.querySelector('summary span').textContent = (draft.criterionSelections[tid] || []).length + ' critère(s) sélectionné(s)';
        })
    );
  $$('[data-weight]').forEach(
    x =>
      (x.onchange = () => {
        const n = Number(String(x.value).replace(',', '.'));
        if (Number.isFinite(n) && n >= 0) {
          draft.weights[x.dataset.weight] = n;
          (draft._weightsTouched ??= {})[x.dataset.weight] = true;
        }
      })
  );
  $$('[data-task-weight]').forEach(
    x =>
      (x.onchange = () => {
        setCoef('taskWeights', x.dataset.taskWeight, x.value);
        const cid = x.dataset.taskWeight.split(':')[0],
          m = document.querySelector(`[data-mastery-weight="${cid}"]`);
        if (m && draft.masteryWeights?.[cid] === undefined) m.value = masteryDefault(cid);
      })
  );
  $$('[data-criterion-weight]').forEach(
    x =>
      (x.onchange = () => {
        setCoef('criterionWeights', x.dataset.criterionWeight, x.value);
        $$(`[data-criterion-weight="${x.dataset.criterionWeight}"]`).forEach(o => {
          if (o !== x) o.value = x.value;
        });
      })
  );
  $$('[data-mastery-weight]').forEach(x => (x.onchange = () => setCoef('masteryWeights', x.dataset.masteryWeight, x.value)));
}
function nextStep() {
  if (step === 1 && !draft.title.trim()) return toast('Indiquez un titre.');
  if (step === 1 && !draft.className) return toast('Choisissez la classe associée à cette activité.');
  if (step === 2 && !draft.competencies.length) return toast('Sélectionnez au moins une compétence.');
  if (step === 2) {
    Object.keys(draft.taskSelections).forEach(cid => {
      if (!draft.competencies.includes(cid)) delete draft.taskSelections[cid];
      else draft.taskSelections[cid] = draft.taskSelections[cid].filter(t => (MELEC.links[t] || {})[cid]);
    });
    syncDraftSelections();
    Object.keys(draft.criterionSelections).forEach(t => {
      if (!draft.tasks.includes(t)) delete draft.criterionSelections[t];
    });
    syncDraftSelections();
  }
  if (step === 3) {
    if (!draft.tasks.length) return toast('Sélectionnez au moins une tâche associée.');
    const missingTask = draft.competencies.find(cid => !(draft.taskSelections[cid] || []).length);
    if (missingTask) {
      const block = document.querySelector(`[data-task-competence="${missingTask}"]`);
      if (block) {
        block.open = true;
        block.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      return toast(`Sélectionnez au moins une tâche pour ${missingTask}.`);
    }
  }
  if (step === 4) {
    if (!draft.criteria.length) return toast('Sélectionnez au moins un critère.');
    const taskWithoutCriterion = draft.tasks.find(t => !(draft.criterionSelections[t] || []).length);
    if (taskWithoutCriterion) {
      const taskBlock = document.querySelector(`[data-task-criteria="${taskWithoutCriterion}"]`);
      if (taskBlock) {
        taskBlock.open = true;
        taskBlock.classList.add('selection-error');
        taskBlock.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      return toast(`Sélectionnez au moins un critère pour ${taskWithoutCriterion}.`);
    }
  }
  if (step < 5) {
    step++;
    renderEditor();
  } else {
    const wasV3 = draft.scoring === 'v3';
    if (!draft.scoring && !hasAnyScore(draft)) draft.scoring = 'v3';
    if (draft.scoring === 'v3') {
      draft.taskWeights ??= {};
      draft.masteryWeights ??= {};
      draft.competencies.forEach(c => {
        if (wasV3 ? draft.weights[c] === undefined : !draft._weightsTouched?.[c]) draft.weights[c] = officialWeight(c);
        (draft.taskSelections[c] || []).forEach(tid => {
          draft.taskWeights[c + ':' + tid] = taskCoef(c, tid);
        });
        if (draft.masteryWeights[c] === undefined) draft.masteryWeights[c] = masteryDefault(c);
      });
    } else draft.competencies.forEach(c => (draft.weights[c] = draft.weights[c] || suggestedWeight(c)));
    delete draft._weightsTouched;
    if (currentId) state.activities[state.activities.findIndex(x => x.id === currentId)] = draft;
    else state.activities.unshift(draft);
    save();
    toast('Activité enregistrée');
    show('activities');
  }
}
function prevStep() {
  step--;
  renderEditor();
}
function cancelEdit() {
  show('activities');
}
function removeActivity(id) {
  if (confirm('Supprimer cette activité et ses évaluations ?')) {
    state.activities = state.activities.filter(a => a.id !== id);
    save();
    renderActivities();
  }
}
function renderStudents() {
  const groups = classNames();
  $('#studentsView').innerHTML =
    `<div class="page-head"><div><h1>Élèves par classe</h1><p>Base commune du site : ces classes et ces élèves alimentent automatiquement TP en atelier, PFMP, Magasin et SUIVI&amp;PFMP. Un élève déjà présent n’est jamais ajouté deux fois.</p></div></div><div class="panel excel-import"><div class="excel-icon">X</div><div class="excel-content"><h2 class="panel-title">Importer un fichier Excel</h2><p>Formats acceptés : .xlsx, .xls et .csv. Colonnes reconnues automatiquement : <b>Nom</b>, <b>Prénom</b> et <b>Classe</b>.</p><div class="field excel-default"><label for="excelDefaultClass">Classe par défaut si elle n’existe pas dans le fichier</label><input id="excelDefaultClass" list="classList" placeholder="Ex. TMELEC A"><datalist id="classList">${groups.map(c => `<option value="${esc(c)}">`).join('')}</datalist></div><button class="button primary" onclick="$('#excelFile').click()">Choisir un fichier Excel</button><input id="excelFile" type="file" accept=".xlsx,.xls,.csv" hidden><div id="excelStatus" class="meta"></div></div></div><div class="panel"><h2 class="panel-title">Ajout individuel</h2><form id="studentForm" class="form-grid"><div class="field"><label for="studentName">Nom</label><input id="studentName" required placeholder="Nom et prénom"></div><div class="field"><label for="studentClass">Classe</label><input id="studentClass" list="classList" required placeholder="TMELEC A"></div><div class="field full"><button class="button">Ajouter l’élève</button></div></form></div><h2 class="classes-title">Classes enregistrées</h2>${
      state.students.length
        ? groups
            .map(
              c =>
                `<details class="panel class-fold"><summary><div><strong>${esc(c)}</strong><span>${state.students.filter(s => s.className === c).length} élève(s)</span></div><span class="fold-label">Afficher les élèves</span></summary><div class="class-tools"><button class="button small danger" onclick="removeClass(${jsq(encodeURIComponent(c))})">Supprimer la classe</button></div><div class="table-wrap"><table><thead><tr><th>Élève</th><th>Classe</th><th></th></tr></thead><tbody>${state.students
                  .filter(s => s.className === c)
                  .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
                  .map(
                    s =>
                      `<tr><td>${esc(s.name)}</td><td>${esc(s.className)}</td><td><button class="button small danger" onclick="removeStudent(${jsq(s.id)})">Supprimer l’élève</button></td></tr>`
                  )
                  .join('')}</tbody></table></div></details>`
            )
            .join('')
        : `<div class="panel empty"><h2>Aucune classe enregistrée</h2><p>Importez un fichier Excel pour créer votre première classe.</p></div>`
    }`;
  $('#studentForm').onsubmit = e => {
    e.preventDefault();
    addStudents($('#studentClass').value, [$('#studentName').value]);
  };
  $('#excelFile').onchange = handleExcelImport;
}
function normalHeader(v) {
  return String(v ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}
async function handleExcelImport(e) {
  const file = e.target.files[0];
  if (!file) return;
  const status = $('#excelStatus'),
    fallbackClass = $('#excelDefaultClass').value.trim();
  status.textContent = 'Lecture du fichier…';
  try {
    if (!window.XLSX) throw new Error('Le lecteur Excel est indisponible.');
    const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' }),
      all = [];
    wb.SheetNames.forEach(sheet => {
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[sheet], { header: 1, defval: '' });
      if (rows.length < 2) return;
      const headers = rows[0].map(normalHeader),
        find = names => headers.findIndex(h => names.includes(h));
      let full = find(['nometprenom', 'nomprenom', 'eleve', 'nomcomplet']),
        last = find(['nom', 'nomdeleleve']),
        first = find(['prenom', 'prenoms']),
        cls = find(['classe', 'groupe', 'division', 'class']);
      rows.slice(1).forEach(row => {
        const name = full >= 0 ? row[full] : [last >= 0 ? row[last] : '', first >= 0 ? row[first] : ''].filter(Boolean).join(' ');
        const className = cls >= 0 ? row[cls] : fallbackClass;
        if (String(name).trim() && String(className).trim())
          all.push({ name: String(name).replace(/\s+/g, ' ').trim(), className: String(className).replace(/\s+/g, ' ').trim() });
      });
    });
    if (!all.length) throw new Error('Aucune ligne exploitable. Ajoutez une colonne Classe ou indiquez la classe par défaut.');
    const cle = (c, n) => (String(c).replace(/\s+/g, ' ').trim() + '|' + String(n).replace(/\s+/g, ' ').trim()).toLocaleLowerCase('fr');
    const existing = new Set(state.students.map(s => cle(s.className, s.name)));
    let added = 0;
    all.forEach(s => {
      const key = cle(s.className, s.name);
      if (!existing.has(key)) {
        state.students.push({ id: createId(), ...s });
        existing.add(key);
        added++;
      }
    });
    save();
    renderStudents();
    toast(`${added} élève(s) importé(s) depuis Excel`);
  } catch (err) {
    status.textContent = err.message;
    status.classList.add('error-text');
    e.target.value = '';
  }
}
function addStudents(className, names) {
  className = className.replace(/\s+/g, ' ').trim();
  /* espaces multiples ramenés à un seul : « DUPONT  Léa » et « DUPONT Léa » sont le même élève */ const cle = (c, n) =>
    (String(c).replace(/\s+/g, ' ').trim() + '|' + String(n).replace(/\s+/g, ' ').trim()).toLocaleLowerCase('fr');
  const clean = names.map(n => String(n).replace(/\s+/g, ' ').trim()).filter(Boolean),
    existing = new Set(state.students.map(s => cle(s.className, s.name)));
  let added = 0;
  clean.forEach(name => {
    const key = cle(className, name);
    if (!existing.has(key)) {
      state.students.push({ id: createId(), name, className });
      existing.add(key);
      added++;
    }
  });
  save();
  renderStudents();
  toast(`${added} élève(s) ajouté(s)`);
}
function importStudentList() {
  const c = $('#bulkClass').value.trim(),
    raw = $('#bulkStudents').value;
  if (!c) return toast('Indiquez le nom de la classe.');
  const names = raw.split(/\r?\n|;/).map(x => x.trim());
  if (!names.filter(Boolean).length) return toast('Collez au moins un nom.');
  addStudents(c, names);
}
function removeRosterStudents(ids) {
  const removed = new Set(ids);
  state.students = state.students.filter(s => !removed.has(s.id));
  for (const activity of state.activities) {
    activity.studentIds = (activity.studentIds || []).filter(id => !removed.has(id));
    for (const id of removed) {
      delete activity.scores?.[id];
      delete activity.feedback?.[id];
    }
  }
  for (const group of state.studentGroups || []) group.studentIds = (group.studentIds || []).filter(id => !removed.has(id));
  save();
  renderStudents();
}
function removeClass(encoded) {
  const c = decodeURIComponent(encoded);
  const ids = state.students.filter(s => s.className === c).map(s => s.id);
  if (confirm(`Supprimer les ${ids.length} élèves de ${c} et leurs évaluations ? Cette opération est définitive.`))
    removeRosterStudents(ids);
}
function removeStudent(id) {
  const student = state.students.find(s => s.id === id);
  if (!student) return;
  if (confirm(`Supprimer ${student.name} du registre et effacer ses évaluations ? Cette opération est définitive.`))
    removeRosterStudents([id]);
}
function renderReferential() {
  $('#referentialView').innerHTML =
    `<div class="page-head"><div><h1>Référentiel MELEC 2024</h1><p>${MELEC.source.title}&nbsp;• ${MELEC.source.publication}</p></div></div><div class="bo-note"><strong>Principe du BO</strong> — Les situations professionnelles mobilisent plusieurs compétences simultanément. Toutes les compétences sont développées dans trois secteurs au minimum : le bâtiment, l’industrie et le tertiaire.</div><details class="referential-section"><summary><strong>Blocs professionnels et unités</strong><span>${MELEC.blocks.length} bloc(s)</span></summary><div class="referential-section-body"><div class="block-grid">${MELEC.blocks.map(b => `<div class="panel block-card"><span class="unit">${b.unit}</span><h3>${b.id} — ${b.label}</h3><p>${b.competencies.join(' • ')}</p></div>`).join('')}</div></div></details><details class="referential-section"><summary><strong>Activités, tâches et autonomie</strong><span>${MELEC.activities.length} activité(s)</span></summary><div class="referential-section-body activities-reference-list">${MELEC.activities
      .map(
        a =>
          `<details class="referential-activity"><summary><strong>${a.id} — ${a.label}</strong><span>${MELEC.tasks.filter(t => t.activity === a.id).length} tâche(s)</span></summary><div class="referential-group">${MELEC.tasks
            .filter(t => t.activity === a.id)
            .map(
              t =>
                `<div class="panel task-line"><div><strong>${t.id}</strong> — ${t.label}</div><span class="autonomy ${t.autonomy === 'Totale' ? 'total' : 'partial'}">Autonomie ${t.autonomy.toLowerCase()}</span></div>`
            )
            .join('')}</div></details>`
      )
      .join(
        ''
      )}</div></details><h2>Compétences, critères, connaissances et attitudes</h2>${MELEC.competencies.map(c => `<details class="competence"><summary>${c.id} — ${c.label} <span class="unit">${c.unit}</span></summary><div class="competence-body"><h4>Connaissances associées</h4><p>${c.knowledge.map(k => MELEC.knowledge[k]).join(' • ')}</p><h4>Attitudes professionnelles</h4><div class="attitudes">${c.attitudes.map(a => `<span>${a} — ${MELEC.attitudes[a]}</span>`).join('')}</div><h4>Critères d’évaluation officiels</h4><ul>${c.criteria.map(x => `<li>${x}</li>`).join('')}</ul></div></details>`).join('')}<h2>Domaines de connaissances du BO</h2><div class="cards">${Object.values(
      MELEC.knowledge
    )
      .map(k => `<div class="panel"><strong>${k}</strong></div>`)
      .join('')}</div>`;
}
const baseRenderReferential = renderReferential;
renderReferential = function () {
  baseRenderReferential();
  const heading = $$('#referentialView>h2').find(h => h.textContent.trim() === 'Domaines de connaissances du BO');
  const cards = heading?.nextElementSibling;
  if (!heading || !cards) return;
  const fold = document.createElement('details');
  fold.className = 'referential-section knowledge-reference-section';
  const summary = document.createElement('summary');
  summary.innerHTML = `<strong>Domaines de connaissances du BO</strong><span>${Object.values(MELEC.knowledge).length} domaine(s)</span>`;
  const body = document.createElement('div');
  body.className = 'referential-section-body';
  heading.replaceWith(fold);
  fold.append(summary, body);
  body.append(cards);
  // Grille compacte : les domaines sur plusieurs colonnes, sans ligne pleine largeur.
  cards.classList.add('knowledge-grid');
  [...cards.children].forEach(card => card.classList.add('knowledge-card'));
  groupCompetenciesByUnit();
};
// Compétences rangées dans une liste déroulante, puis par unité (U2, U31, U32),
// sur le modèle de « Activités, tâches et autonomie ».
function groupCompetenciesByUnit() {
  const heading = $$('#referentialView>h2').find(h => h.textContent.trim() === 'Compétences, critères, connaissances et attitudes');
  const items = $$('#referentialView>details.competence');
  if (!heading || !items.length) return;
  const number = c => Number(String(c.id).replace(/\D/g, ''));
  const fold = document.createElement('details');
  fold.className = 'referential-section competence-reference-section';
  fold.innerHTML = `<summary><strong>Compétences, critères, connaissances et attitudes</strong><span>${MELEC.competencies.length} compétence(s)</span></summary><div class="referential-section-body activities-reference-list"></div>`;
  const body = fold.querySelector('.referential-section-body');
  const byId = new Map(MELEC.competencies.map((c, i) => [c.id, items[i]]));
  MELEC.blocks.forEach(block => {
    const competencies = MELEC.competencies.filter(c => c.unit === block.unit).sort((a, b) => number(a) - number(b));
    if (!competencies.length) return;
    const unit = document.createElement('details');
    unit.className = 'referential-activity referential-unit';
    unit.innerHTML = `<summary><strong>${esc(block.unit)} — ${esc(block.label)}</strong><span>${competencies.length} compétence(s)${block.epreuve ? ' · épreuve ' + esc(block.epreuve) : ''}</span></summary><div class="referential-group"></div>`;
    competencies.forEach(c => {
      const item = byId.get(c.id);
      if (item) unit.querySelector('.referential-group').append(item);
    });
    body.append(unit);
  });
  heading.replaceWith(fold);
}
window.renderReferential = renderReferential;

function grade(id) {
  const a = state.activities.find(x => x.id === id);
  if (gradeActivityId !== id) {
    gradeActivityId = id;
    gradeStudent = '';
  }
  gradeClass = a.className || '';
  currentId = id;
  showRaw('editor');
  const classStudents = state.students.filter(s => s.className === gradeClass).sort((x, y) => x.name.localeCompare(y.name, 'fr'));
  if (gradeStudent && !classStudents.some(s => s.id === gradeStudent)) gradeStudent = '';
  const rows = classStudents.filter(s => !gradeStudent || s.id === gradeStudent);
  $('#editorView').innerHTML =
    `<div class="page-head"><div><h1>${esc(a.title)}</h1><p>Évaluation de la classe ${esc(gradeClass || 'non associée')} • Note pondérée sur 20</p></div></div><div class="panel grade-picker"><div class="field"><label>Classe associée à l’activité</label><input value="${esc(gradeClass || 'Aucune classe associée')}" readonly></div><div class="picker-arrow">→</div><div class="field"><label>Choisir un élève de ${esc(gradeClass || 'la classe')}</label><select id="gradeStudent" onchange="changeGradeStudent(this.value)"><option value="">Tous les élèves de la classe</option>${classStudents.map(s => `<option value="${s.id}" ${gradeStudent === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></div></div>${
      rows.length
        ? `<div class="panel summary-panel"><h2 class="panel-title">Récapitulatif — ${esc(gradeClass)}</h2><table><thead><tr><th>Élève</th><th>Critères renseignés</th><th>Note</th></tr></thead><tbody>${rows
            .map(s => {
              const r = scoreResult(a, s);
              return `<tr><td>${esc(s.name)}</td><td>${r.count} / ${a.criteria.length}</td><td><strong>${r.note === null ? '—' : r.note.toFixed(2) + ' / 20'}</strong></td></tr>`;
            })
            .join('')}</tbody></table></div>${rows.map(s => studentScore(a, s)).join('')}`
        : `<div class="panel empty"><h2>Aucun élève dans la classe ${esc(gradeClass || 'associée')}</h2><p>Ajoutez ou importez les élèves de cette classe depuis l’onglet Élèves.</p><button class="button primary" onclick="show('students')">Gérer les élèves</button></div>`
    }<div class="grade-page-actions no-print"><button class="button primary" onclick="exportGrades(${jsq(a.id)})">Exporter les notes</button><button class="button" onclick="window.print()">Imprimer</button><button class="button" onclick="show('activities')">Fermer</button></div>`;
  $$('[data-score]').forEach(
    x =>
      (x.onchange = e => {
        const [sid, key] = e.target.dataset.score.split('|');
        a.scores[sid] ??= {};
        if (e.target.value === '') delete a.scores[sid][key];
        else a.scores[sid][key] = +e.target.value;
        save();
        grade(id);
      })
  );
  $$('[data-feedback]').forEach(
    x =>
      (x.oninput = e => {
        const [sid, field] = e.target.dataset.feedback.split('|');
        a.feedback ??= {};
        a.feedback[sid] ??= {};
        a.feedback[sid][field] = e.target.value;
        save();
        const status = document.querySelector(`[data-feedback-status="${sid}"]`);
        if (status) {
          status.textContent = 'Enregistré';
          clearTimeout(status._timer);
          status._timer = setTimeout(() => (status.textContent = 'Enregistrement automatique'), 1200);
        }
      })
  );
}
function changeGradeClass(value) {
  gradeClass = value;
  gradeStudent = '';
  grade(gradeActivityId);
}
function changeGradeStudent(value) {
  gradeStudent = value;
  grade(gradeActivityId);
}
function viewEvaluated(id) {
  const a = state.activities.find(x => x.id === id),
    evaluated = state.students
      .filter(s => s.className === a.className && scoreResult(a, s).count > 0)
      .sort((x, y) => x.name.localeCompare(y.name, 'fr'));
  currentId = id;
  showRaw('editor');
  $('#editorView').innerHTML =
    `<div class="page-head"><div><h1>Élèves évalués</h1><p>${esc(a.title)} • ${esc(a.className)} • ${evaluated.length} élève(s)</p></div></div>${
      evaluated.length
        ? `<div class="panel evaluated-list"><table><thead><tr><th>Classe</th><th>Élève</th><th>Critères renseignés</th><th>Avancement</th><th>Note / 20</th><th></th></tr></thead><tbody>${evaluated
            .map(s => {
              const r = scoreResult(a, s),
                progress = Math.round((100 * r.count) / a.criteria.length);
              return `<tr><td><span class="class-chip">${esc(s.className || '—')}</span></td><td><strong>${esc(s.name)}</strong></td><td>${r.count} / ${a.criteria.length}</td><td><div class="progress"><i style="width:${progress}%"></i></div><small>${progress}%</small></td><td><strong class="table-note">${r.note.toFixed(2)}</strong></td><td><button class="button small" onclick="openStudentResult(${jsq(a.id)},${jsq(encodeURIComponent(s.className))},${jsq(s.id)})">Consulter</button></td></tr>`;
            })
            .join('')}</tbody></table></div>`
        : `<div class="panel empty"><div class="symbol">◎</div><h2>Aucun élève évalué</h2><p>Commencez la saisie des niveaux pour faire apparaître les élèves ici.</p><button class="button primary" onclick="grade(${jsq(a.id)})">Commencer l’évaluation</button></div>`
    }<div class="grade-page-actions evaluated-page-actions no-print"><button class="button primary" onclick="exportEvaluated(${jsq(a.id)})">Exporter les résultats</button><button class="button" onclick="show('activities')">Fermer</button></div>`;
}
function openStudentResult(activityId, encodedClass, studentId) {
  gradeActivityId = activityId;
  gradeClass = decodeURIComponent(encodedClass);
  gradeStudent = studentId;
  grade(activityId);
}
function scoreResult(a, s) {
  let total = 0,
    max = 0,
    count = 0;
  a.criteria.forEach(key => {
    const cid = key.split(':')[0],
      w = a.weights[cid] || 1,
      n = a.scores?.[s.id]?.[key];
    if (n !== undefined && n !== '') {
      total += n * w;
      max += 4 * w;
      count++;
    }
  });
  return { note: max ? (20 * total) / max : null, count };
}
function studentScore(a, s) {
  const lines = a.criteria
      .map(key => {
        const [cid, idx] = key.split(':');
        const c = MELEC.competencies.find(x => x.id === cid),
          w = a.weights[cid] || 1,
          n = a.scores?.[s.id]?.[key] ?? '';
        return `<tr><td><span class="chip">${cid}</span><small class="unit-inline">${c.unit}</small></td><td>${c.criteria[+idx]}</td><td>× ${w}</td><td><select class="score-select" data-score="${s.id}|${key}"><option value="">— Non évalué</option>${[0, 1, 2, 3, 4].map(v => `<option value="${v}" ${n === v ? 'selected' : ''}>${v} — ${['Non acquis', 'Très insuffisant', 'Fragile', 'Satisfaisant', 'Très bonne maîtrise'][v]}</option>`).join('')}</select></td></tr>`;
      })
      .join(''),
    r = scoreResult(a, s),
    feedback = a.feedback?.[s.id] || {};
  return `<section class="panel"><div class="page-head"><div><h2>${esc(s.name)}</h2><p>${esc(s.className)} • ${r.count}/${a.criteria.length} critères renseignés</p></div><div><span class="meta">Note pondérée</span><div class="score-badge">${r.note === null ? '—' : r.note.toFixed(2) + ' / 20'}</div></div></div><div class="table-wrap"><table><thead><tr><th>Comp.</th><th>Critère officiel</th><th>Poids BO</th><th>Niveau 0–4</th></tr></thead><tbody>${lines}</tbody></table></div><div class="student-feedback"><div class="field"><label>Commentaire</label><textarea data-feedback="${s.id}|comment" placeholder="Commentaire sur le travail réalisé…">${esc(feedback.comment || '')}</textarea></div><div class="field"><label>Remarque</label><textarea data-feedback="${s.id}|remark" placeholder="Point de vigilance ou remarque particulière…">${esc(feedback.remark || '')}</textarea></div><div class="field"><label>Appréciation</label><textarea data-feedback="${s.id}|appreciation" placeholder="Appréciation générale et axes de progression…">${esc(feedback.appreciation || '')}</textarea></div></div><div class="feedback-save-status" data-feedback-status="${s.id}">Enregistrement automatique</div></section>`;
}
function exportGrades(id) {
  const a = state.activities.find(x => x.id === id),
    rows = state.students.filter(s => (!gradeClass || s.className === gradeClass) && (!gradeStudent || s.id === gradeStudent));
  const q = v => '"' + String(v ?? '').replaceAll('"', '""') + '"';
  const header = [
    'Classe',
    'Élève',
    ...a.criteria.map(k => {
      const [c, i] = k.split(':');
      return `${c} - ${MELEC.competencies.find(x => x.id === c).criteria[+i]}`;
    }),
    'Note /20',
    'Commentaire',
    'Remarque',
    'Appréciation'
  ];
  const csv = [
    header,
    ...rows.map(s => {
      const f = a.feedback?.[s.id] || {};
      return [
        s.className,
        s.name,
        ...a.criteria.map(k => a.scores?.[s.id]?.[k] ?? ''),
        scoreResult(a, s).note?.toFixed(2) ?? '',
        f.comment || '',
        f.remark || '',
        f.appreciation || ''
      ];
    })
  ]
    .map(r => r.map(q).join(';'))
    .join('\r\n');
  const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }),
    link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `notes-${a.title.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
}
function exportEvaluated(id) {
  const a = state.activities.find(x => x.id === id),
    rows = state.students.filter(s => s.className === a.className && scoreResult(a, s).count > 0),
    q = v => '"' + String(v ?? '').replaceAll('"', '""') + '"',
    header = [
      'Classe',
      'Élève',
      'Critères renseignés',
      ...a.criteria.map(k => {
        const [c, i] = k.split(':');
        return `${c} - ${MELEC.competencies.find(x => x.id === c).criteria[+i]}`;
      }),
      'Note /20',
      'Commentaire',
      'Remarque',
      'Appréciation'
    ],
    csv = [
      header,
      ...rows.map(s => {
        const f = a.feedback?.[s.id] || {};
        return [
          s.className,
          s.name,
          `${scoreResult(a, s).count}/${a.criteria.length}`,
          ...a.criteria.map(k => a.scores?.[s.id]?.[k] ?? ''),
          scoreResult(a, s).note.toFixed(2),
          f.comment || '',
          f.remark || '',
          f.appreciation || ''
        ];
      })
    ]
      .map(r => r.map(q).join(';'))
      .join('\r\n');
  if (!rows.length) return toast('Aucun élève évalué à exporter.');
  const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }),
    link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `resultats-evalues-${a.title.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
}
function printActivity(id) {
  const a = state.activities.find(x => x.id === id);
  currentId = id;
  showRaw('editor');
  $('#editorView').innerHTML =
    `<div class="page-head no-print"><button class="button" onclick="show('activities')">← Retour</button><button class="button primary" onclick="window.print()">Imprimer / PDF</button></div><section class="panel"><div class="print-ref">${MELEC.source.publication}</div><h1>${esc(a.title)}</h1><p><strong>Classe :</strong> ${esc(a.className)} &nbsp; <strong>Date :</strong> ${esc(a.date)}</p><p><strong>Secteurs :</strong> ${esc(activitySectors(a).join(', ') || '—')} &nbsp; <strong>Évaluation :</strong> ${esc(a.situation || 'Formative')}</p><h3>Contexte professionnel</h3><p>${esc(a.context || '—')}</p><h3>Ressources mises à disposition</h3><p>${esc(a.resources || '—')}</p><h3>Tâches mobilisées</h3><ul>${a.tasks
      .map(id => {
        const t = MELEC.tasks.find(x => x.id === id);
        return `<li><strong>${id}</strong> — ${t.label} <em>(autonomie ${t.autonomy.toLowerCase()})</em></li>`;
      })
      .join(
        ''
      )}</ul><h3>Grille d’évaluation</h3><table><thead><tr><th>Compétence / unité</th><th>Critère</th><th>Poids</th><th>Niveau (0–4)</th></tr></thead><tbody>${a.criteria
      .map(key => {
        const [cid, i] = key.split(':'),
          c = MELEC.competencies.find(c => c.id === cid);
        return `<tr><td>${cid} • ${c.unit}</td><td>${c.criteria[+i]}</td><td>${a.weights[cid]}</td><td>____</td></tr>`;
      })
      .join('')}</tbody></table><h3>Connaissances et attitudes mobilisées</h3>${a.competencies
      .map(cid => {
        const c = MELEC.competencies.find(x => x.id === cid);
        return `<p><strong>${cid}</strong> — ${c.knowledge.map(k => MELEC.knowledge[k]).join(', ')}<br><small>${c.attitudes.map(x => x + ' ' + MELEC.attitudes[x]).join(' • ')}</small></p>`;
      })
      .join('')}</section>`;
}

/* Dans l'évaluation, le récapitulatif reste fermé et une fiche n'apparaît
   qu'après le choix explicite d'un élève. */
function renderFaithfulPrintActivity(id) {
  const a = state.activities.find(x => x.id === id);
  if (!a) return toast('Activité introuvable.');
  const competencies = (a.competencies || []).map(cid => MELEC.competencies.find(c => c.id === cid)).filter(Boolean);
  const taskSelections =
    a.taskSelections && Object.keys(a.taskSelections).length
      ? a.taskSelections
      : Object.fromEntries(competencies.map(c => [c.id, (a.tasks || []).filter(tid => (MELEC.links[tid] || {})[c.id])]));
  const criteriaFor = (tid, cid) => {
    const stored = a.criterionSelections?.[tid];
    return (stored?.length ? stored : a.criteria || []).filter(key => key.startsWith(cid + ':'));
  };
  const criterionCount = competencies.reduce(
    (total, c) => total + (taskSelections[c.id] || []).reduce((n, tid) => n + criteriaFor(tid, c.id).length, 0),
    0
  );
  currentId = id;
  showRaw('editor');
  $('#editorView').innerHTML =
    `<div class="page-head no-print print-screen-actions"><button class="button" onclick="show('activities')">← Retour</button><button class="button primary" onclick="window.print()">Imprimer / Enregistrer en PDF</button></div><article class="print-sheet"><header class="print-document-header"><img src="logo-bac-pro-melec-v3.png" alt="Logo BAC PRO MELEC"><div><strong>BAC PRO MELEC</strong><span>Baccalauréat professionnel Métiers de l’électricité et de ses environnements connectés</span></div></header><div class="print-title"><span>Fiche d’activité professionnelle</span><h1>${esc(a.title)}</h1></div><section class="print-identity"><div><small>Classe</small><strong>${esc(a.className || '—')}</strong></div><div><small>Date</small><strong>${esc(a.date || '—')}</strong></div><div><small>Type d’évaluation</small><strong>${esc(a.situation || 'Formative')}</strong></div><div><small>Secteurs d’activité</small><strong>${esc(activitySectors(a).join(' • ') || '—')}</strong></div></section><section class="print-context"><div><h2>Contexte professionnel</h2><p>${esc(a.context || 'Non renseigné')}</p></div><div><h2>Ressources mises à disposition</h2><p>${esc(a.resources || 'Non renseignées')}</p></div></section><section class="print-selection-summary"><strong>${competencies.length}</strong> compétence(s) • <strong>${Object.values(taskSelections).flat().length}</strong> sélection(s) de tâche • <strong>${criterionCount}</strong> sélection(s) de critère</section><section class="print-evaluation"><h2>Compétences, tâches et critères d’évaluation</h2>${competencies
      .map(c => {
        const tids = taskSelections[c.id] || [];
        return `<section class="print-competence"><header><div><span class="print-code">${c.id}</span><h3>${esc(c.label)}</h3></div><span class="print-unit">${esc(c.unit)}</span></header>${
          tids.length
            ? tids
                .map(tid => {
                  const task = MELEC.tasks.find(t => t.id === tid),
                    keys = criteriaFor(tid, c.id);
                  return `<section class="print-task"><h4><span>${esc(tid)}</span> ${esc(task?.label || tid)}</h4><table><thead><tr><th>Critère d’évaluation officiel</th><th>Poids</th><th>Niveau 0–4</th></tr></thead><tbody>${
                    keys.length
                      ? keys
                          .map(key => {
                            const index = Number(key.split(':')[1]),
                              label = c.criteria[index];
                            return `<tr><td>${esc(label || 'Critère non retrouvé dans le référentiel')}</td><td>× ${a.weights?.[c.id] || suggestedWeight(c.id)}</td><td><span class="print-level-box"></span></td></tr>`;
                          })
                          .join('')
                      : `<tr><td colspan="3">Aucun critère sélectionné pour cette tâche.</td></tr>`
                  }</tbody></table></section>`;
                })
                .join('')
            : '<p class="print-warning">Aucune tâche sélectionnée pour cette compétence.</p>'
        }</section>`;
      })
      .join(
        ''
      )}</section><footer class="print-document-footer"><span>Référentiel MELEC 2024</span><span>${esc(MELEC.source.publication)}</span></footer></article>`;
}
function renderContractPrintActivity(id) {
  const a = state.activities.find(x => x.id === id);
  if (!a) return toast('Activité introuvable.');
  const comps = (a.competencies || []).map(cid => MELEC.competencies.find(c => c.id === cid)).filter(Boolean);
  const taskMap =
    a.taskSelections && Object.keys(a.taskSelections).length
      ? a.taskSelections
      : Object.fromEntries(comps.map(c => [c.id, (a.tasks || []).filter(tid => (MELEC.links[tid] || {})[c.id])]));
  const criteriaFor = (tid, cid) => {
    const stored = a.criterionSelections?.[tid];
    return (stored?.length ? stored : a.criteria || []).filter(key => key.startsWith(cid + ':'));
  };
  const selectedTasks = [...new Set(Object.values(taskMap).flat())].map(tid => MELEC.tasks.find(t => t.id === tid)).filter(Boolean);
  const activities = [...new Set(selectedTasks.map(t => t.activity))].map(aid => ({
    activity: MELEC.activities.find(x => x.id === aid),
    tasks: selectedTasks.filter(t => t.activity === aid)
  }));
  const attitudes = [...new Set(comps.flatMap(c => c.attitudes || []))];
  const knowledge = [...new Set(comps.flatMap(c => c.knowledge || []))];
  const expected = [
    ...new Set(
      comps.flatMap(c =>
        (taskMap[c.id] || []).flatMap(tid => criteriaFor(tid, c.id).map(key => c.criteria[Number(key.split(':')[1])])).filter(Boolean)
      )
    )
  ];
  const responsibility = selectedTasks.some(t => t.autonomy === 'Totale')
    ? 'Autonomie totale ou partielle selon la tâche'
    : 'Autonomie partielle';
  const competenceMatrix = MELEC.competencies
    .map(
      c =>
        `<tr class="${comps.some(x => x.id === c.id) ? 'is-selected' : ''}"><td>${c.id}</td><td>${esc(c.unit)}</td><td>${comps.some(x => x.id === c.id) ? 'X' : ''}</td></tr>`
    )
    .join('');
  const scaleHead =
    '<th>A</th><th>NE</th><th class="level-0">0</th><th class="level-1">1</th><th class="level-2">2</th><th class="level-3">3</th><th class="level-4">4</th><th>PA</th>';
  currentId = id;
  showRaw('editor');
  $('#editorView').innerHTML =
    `<div class="page-head no-print print-screen-actions"><button class="button" onclick="show('activities')">← Retour</button><button class="button primary" onclick="window.print()">Imprimer / Enregistrer en PDF</button></div><article class="contract-document"><section class="contract-page contract-page-one"><header class="contract-main-header"><div><strong>BAC PRO MELEC - Métiers de l'électricité et de ses environnements connectés</strong><p><b>Titre :</b> ${esc(a.title)}</p><p><b>Activité :</b> ${esc(a.situation || 'Situation professionnelle')}</p></div><div><p><b>Niveau :</b> ${esc(a.className || '—')}</p><p><b>Date :</b> ${esc(a.date || '—')}</p><p><b>Durée :</b> —</p></div></header><section class="contract-four-cols"><div><h2>Moyens et ressources</h2><p>${esc(a.resources || 'Non renseignés')}</p></div><div><h2>Autonomie et responsabilité</h2><p>${esc(responsibility)}</p><p>Responsabilité des moyens et du résultat selon les tâches.</p></div><div><h2>Élément d'environnement</h2><p>Situation réelle ou simulée sur tout ou partie d’une installation.</p></div><div class="contract-sector-attitudes"><section><h2>Secteur d'activité</h2><p>${esc(activitySectors(a).join(' • ') || 'Non renseigné')}</p></section><section><h2>Attitudes professionnelles</h2><div class="attitude-row">${attitudes.length ? attitudes.map(code => `<span><b>${esc(code)}</b><i>X</i></span>`).join('') : '<span>Non renseignées</span>'}</div></section></div></section><section class="contract-prereq-tasks"><div><h2>Prérequis</h2><p>Connaissances et savoir-faire nécessaires à la réalisation de la situation professionnelle.</p></div><div><h2>Activités / Tâches</h2>${activities.map(group => `<p><b>${esc(group.activity?.id || '')} : ${esc(group.activity?.label || 'Activité')}</b><br><span>${group.tasks.map(t => t.id).join(', ')}</span></p>`).join('')}</div></section><section class="contract-description"><h2>Description</h2><p>${esc(a.context || 'Non renseignée')}</p></section><section class="contract-dossiers-matrix"><div><h2>Dossier 1</h2><p>${esc(a.resources || 'Ressources techniques de l’activité')}</p></div><div><h2>Dossier 2</h2><p>Documents, schémas et supports associés à l’activité.</p></div><div><h2>Dossier 3</h2><p>Documents liés à la prévention des risques professionnels.</p></div><div><h2>Compétences</h2><table><thead><tr><th>Comp.</th><th>Unité</th><th></th></tr></thead><tbody>${competenceMatrix}</tbody></table></div></section><section class="contract-results-knowledge"><div><h2>Résultats attendus</h2><ul>${expected.map(x => `<li>${esc(x)}</li>`).join('') || '<li>Non renseignés</li>'}</ul></div><div><h2>Connaissances et natures</h2><ul>${knowledge.map(k => `<li>${esc(MELEC.knowledge[k] || k)}</li>`).join('') || '<li>Non renseignées</li>'}</ul></div></section><footer class="contract-footer"><div><b>BAC PRO MELEC</b><br>${esc(a.className || '')}</div><div><b>FICHE D'ACTIVITÉ</b><br>${esc(a.title)}</div><div>1 / 2</div></footer></section><section class="contract-page contract-page-two"><header class="positioning-header"><h1>Positionnement sur les compétences</h1><table><tr>${scaleHead}</tr></table></header><section class="positioning-grid">${comps
      .map(
        c =>
          `<section class="positioning-competence"><header><h2>${c.id} - ${esc(c.label)}</h2><div class="positioning-scale-head">${scaleHead.replaceAll('<th', '<span').replaceAll('</th>', '</span>')}</div></header>${(
            taskMap[c.id] || []
          )
            .map(tid => {
              const task = MELEC.tasks.find(t => t.id === tid),
                keys = criteriaFor(tid, c.id);
              return `<div class="positioning-task"><div class="positioning-text"><h3>${esc(tid)} - ${esc(task?.label || tid)}</h3>${keys.map(key => `<p>${esc(c.criteria[Number(key.split(':')[1])] || 'Critère non retrouvé')}</p>`).join('')}</div><div class="positioning-boxes">${keys.map(() => '<div><i></i><i></i><i class="level-0"></i><i class="level-1"></i><i class="level-2"></i><i class="level-3"></i><i class="level-4"></i><i></i></div>').join('')}</div></div>`;
            })
            .join('')}</section>`
      )
      .join(
        ''
      )}</section><section class="contract-engagement"><b>Engagement :</b><span class="triangle t0"></span><span class="triangle t1"></span><span class="triangle t2"></span><span class="triangle t3"></span></section><footer class="contract-footer"><div><b>BAC PRO MELEC</b><br>${esc(a.className || '')}</div><div><b>POSITIONNEMENT</b><br>${esc(a.title)}</div><div>2 / 2</div></footer></section></article>`;
}
printActivity = renderContractPrintActivity;
window.printActivity = renderContractPrintActivity;

function adaptGradeDisplay() {
  const selector = $('#gradeStudent');
  if (selector && selector.options[0]) selector.options[0].textContent = 'Choisir un élève…';
  const printButton = $$('.grade-page-actions .button').find(button => button.textContent.trim() === 'Imprimer');
  if (printButton) printButton.onclick = () => renderContractPrintActivity(gradeActivityId);
  if (!gradeStudent)
    $$('#editorView .panel')
      .filter(panel => panel.querySelector('.student-feedback'))
      .forEach(panel => panel.remove());
  const panel = $('#editorView .summary-panel');
  if (!panel || panel.querySelector('.grade-summary-fold')) return;
  const title = panel.querySelector('.panel-title');
  const fold = document.createElement('details');
  fold.className = 'grade-summary-fold';
  const summary = document.createElement('summary');
  summary.innerHTML = `<span>${esc(title?.textContent || 'Récapitulatif')}</span><span class="fold-hint">Afficher</span>`;
  fold.append(summary);
  [...panel.children].filter(node => node !== title).forEach(node => fold.append(node));
  panel.replaceChildren(fold);
}
const gradeRenderer = grade;
const enhancedGrade = function (id) {
  gradeRenderer(id);
  adaptGradeDisplay();
};
grade = enhancedGrade;
window.grade = enhancedGrade;

renderActivities();
