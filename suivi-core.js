/* L'Atelier MELEC : SUIVI&PFMP — cœur de calcul repris de l'application « Évaluation ponctuelle »
   (melec-evaluation) : référentiel des épreuves E2, E31, E32, niveaux N1 à N4, note pondérée
   automatique, imports Excel sans doublon, préparation des attestations de stage.
   Aucune dépendance au navigateur : ce fichier est aussi testé tel quel par Node. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MelecSuiviCore = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  const levels = [
    { code: 'N1', title: 'Non maîtrisé', factor: 0, color: '#e43d30' },
    { code: 'N2', title: 'Insuffisamment maîtrisé', factor: 1 / 3, color: '#f39c35' },
    { code: 'N3', title: 'Maîtrisé', factor: 2 / 3, color: '#9bc53d' },
    { code: 'N4', title: 'Très bien maîtrisé', factor: 1, color: '#24713a' }
  ];
  const levelDescriptions = [
    'La compétence n’est pas maîtrisée\u00a0; un accompagnement constant est nécessaire.',
    'La maîtrise reste fragile et nécessite un accompagnement régulier.',
    'La compétence est maîtrisée dans les situations usuelles.',
    'La compétence est pleinement maîtrisée, transférable et exercée avec autonomie.'
  ];
  const C = (code, title, weight, tasks, criteria) => ({ code, title, weight, tasks, criteria });
  const T = {
    t11: 'T1-1 · Prendre connaissance du dossier relatif aux opérations à réaliser et le constituer pour une opération simple',
    t12: 'T1-2 · Rechercher et expliciter les informations relatives aux opérations et aux conditions d’exécution',
    t13: 'T1-3 · Vérifier et compléter la liste des matériels électriques, équipements et outillages nécessaires',
    t14: 'T1-4 · Répartir les tâches selon les habilitations, certifications, équipiers et planning',
    t21: 'T2-1 · Organiser le poste de travail',
    t22: 'T2-2 · Implanter, poser et installer les matériels électriques',
    t23: 'T2-3 · Câbler et raccorder les matériels électriques',
    t24: 'T2-4 · Gérer les activités de son équipe',
    t25: 'T2-5 · Coordonner son activité avec les autres intervenants',
    t26: 'T2-6 · Mener son activité de manière éco-responsable',
    t31: 'T3-1 · Réaliser les vérifications, réglages, paramétrages et essais de mise en service',
    t32: 'T3-2 · Participer à la réception technique et aux levées de réserves',
    t41: 'T4-1 · Réaliser une opération de maintenance préventive',
    t42: 'T4-2 · Réaliser une opération de dépannage',
    t51: 'T5-1 · Participer à la mise à jour du dossier technique de l’installation',
    t52: 'T5-2 · Échanger sur le déroulement des opérations et expliquer le fonctionnement',
    t53: 'T5-3 · Conseiller le client et proposer une prestation, modification ou amélioration'
  };
  const base = {
    C2: C('C2', 'Organiser l’opération dans son contexte', 0.1714, [T.t13, T.t14, T.t21, T.t24, T.t25, T.t26, T.t42], [
      'Les matériels, équipements et outillages nécessaires sont identifiés',
      'Les tâches sont organisées en fonction des habilitations et du planning',
      'Les contraintes du poste et les aléas sont pris en compte',
      'Le poste de travail respecte les règles de santé, sécurité et ergonomie']),
    C4: C('C4', 'Réaliser une installation de manière éco-responsable', 0.2857, [T.t22, T.t23, T.t26], [
      'Les matériels sont posés conformément aux prescriptions',
      'Les câblages et raccordements respectent les règles de l’art',
      'Les adaptations nécessaires sont réalisées',
      'L’efficacité énergétique, l’environnement et le tri des déchets sont pris en compte',
      'Les autocontrôles sont réalisés et tracés']),
    C5: C('C5', 'Contrôler les grandeurs caractéristiques de l’installation', 0.1071, [T.t22, T.t23, T.t31, T.t32, T.t41, T.t42], [
      'Les contrôles et mesures adaptés sont réalisés', 'Les essais sont réalisés',
      'Les résultats sont correctement interprétés', 'Les règles de santé et de sécurité sont respectées']),
    C6: C('C6', 'Régler, paramétrer les matériels de l’installation', 0.1071, [T.t31, T.t32, T.t42], [
      'Les réglages sont conformes aux prescriptions', 'Les paramétrages sont réalisés et documentés',
      'L’efficacité énergétique est prise en compte', 'Les règles de santé et de sécurité sont respectées']),
    C7: C('C7', 'Valider le fonctionnement de l’installation', 0.1071, [T.t31, T.t32, T.t41, T.t42], [
      'La mise en fonctionnement respecte les prescriptions', 'Le fonctionnement est conforme au cahier des charges',
      'Les réserves sont identifiées et levées', 'Les règles de santé et de sécurité sont respectées']),
    C12: C('C12', 'Communiquer entre professionnels sur l’opération', 0.1143, [T.t11, T.t12, T.t24, T.t25, T.t51, T.t52], [
      'Les informations utiles sont identifiées et transmises', 'Les contraintes et choix techniques sont expliqués',
      'L’état d’avancement et les difficultés sont communiqués', 'Les choix économiques et énergétiques sont argumentés']),
    C13: C('C13', 'Communiquer avec le client/usager sur l’opération', 0.1073, [T.t52, T.t53], [
      'Les besoins du client sont collectés', 'Le fonctionnement et les conditions d’utilisation sont expliqués',
      'Les choix technologiques et économiques sont présentés', 'La satisfaction du client est recueillie'])
  };
  // Critères d'évaluation du référentiel (BO, arrêté de création du Bac Pro MELEC), au mot près.
  // Ils remplacent la grille résumée de l'ancienne application ; ses critères restent lisibles
  // (« ancienne grille ») pour les évaluations déjà notées, sans perte de niveau.
  const boCriteria = {
    C1: ["Les informations nécessaires sont recueillies", "Les contraintes techniques et d’exécution sont repérées", "Les contraintes liées à l’efficacité énergétique sont repérées", "Les risques professionnels sont évalués", "Les mesures de prévention de santé et sécurité au travail sont proposées", "Les contraintes environnementales sont recensées", "Les interactions avec les autres intervenants sont repérées", "Les habilitations et certifications nécessaires à l’opération sont identifiées"],
    C2: ["Après inventaire, les matériels, équipements et outillages manquants sont listés", "Le bon d’approvisionnement ou bon de commande est complété", "Les tâches sont réparties en fonction des habilitations et des certifications des électriciens affectés", "La répartition des tâches prend en compte l’avancement des autres intervenants", "Les activités sont organisées de manière chronologique", "Les contraintes propres au poste de travail y compris environnementales sont prises en compte", "Les activités sont (ré)organisées en fonction des aléas (techniques, organisationnels, etc.)", "Les règles de santé et de sécurité au travail sont respectées", "Le poste de travail est organisé avec ergonomie", "Le poste de travail est approvisionné en matériels, équipements et outillages", "Le lieu d’activité est restitué quotidiennement propre et en ordre"],
    C3: ["Le dossier technique des opérations est constitué et complet", "La solution technique proposée répond au besoin du client et elle est pertinente", "La solution technique proposée intègre les enjeux d’efficacité énergétique"],
    C4: ["Les matériels sont posés conformément aux prescriptions et règles de l’art", "Le façonnage est réalisé conformément aux prescriptions et règles de l’art", "Les câblages et les raccordements sont réalisés conformément aux prescriptions et règles de l’art", "Les adaptations techniques nécessaires sont réalisées", "Les réalisations respectent les contraintes liées à l’efficacité énergétique", "Les autocontrôles sont réalisés et les fiches d’autocontrôles sont complétées", "Les déchets sont triés et évacués de manière sélective", "Le consommable est utilisé sans gaspillage", "Les règles de santé et de sécurité au travail sont respectées", "Les procédures de respect de l’environnement des lieux et des biens sont appliquées"],
    C5: ["Les contrôles (visuels, caractéristiques etc.) sont réalisés", "Les mesures (électriques, dimensionnelles, etc.) sont réalisées", "Les mesures liées à l’efficacité énergétique sont réalisées", "Les essais adaptés sont réalisés", "Les grandeurs contrôlées sont correctement interprétées au regard des prescriptions", "Les règles de santé et de sécurité au travail sont respectées"],
    C6: ["Les réglages sont réalisés conformément aux prescriptions", "Les réglages prennent en compte l’efficacité énergétique", "Les paramétrages guidés sont réalisés conformément aux prescriptions", "Les règles de santé et de sécurité au travail sont respectées"],
    C7: ["L’installation est mise en fonctionnement conformément aux prescriptions", "Le fonctionnement est conforme aux spécifications du cahier des charges (y compris celles liées à l’efficacité énergétique)", "Les opérations nécessaires à la levée de réserves sont faites", "Les règles de santé et de sécurité au travail sont respectées"],
    C8: ["Les informations relatives au dysfonctionnement sont analysées", "Le fonctionnement de l’installation est analysé", "Le diagnostic est posé", "Le diagnostic est pertinent et complet", "Les règles de santé et de sécurité au travail sont respectées"],
    C9: ["Le matériel électrique à remplacer est identifié", "Le matériel électrique à remplacer est correctement déposé", "Le matériel électrique de remplacement est correctement choisi", "Le matériel électrique de remplacement est correctement installé", "Le fonctionnement est vérifié après rétablissement des énergies", "Les règles de santé et de sécurité au travail sont respectées"],
    C10: ["Les applications numériques (logiciels de représentation graphique, de dimensionnement, de chiffrage, etc.) sont exploitées avec pertinence", "La recherche d’information est faite avec pertinence", "Les moyens et outils de communication numériques sont exploités avec pertinence", "Les moyens et outils de communication sont exploités de manière éthique et responsable"],
    C11: ["Les documents à compléter sont identifiés", "Les informations nécessaires sont identifiées", "Les documents sont complétés ou modifiés correctement"],
    C12: ["Les informations nécessaires à la communication (les contraintes des autres intervenants, les aléas rencontrés, les consignes de la hiérarchie, la préparation de la réunion de chantier etc.) sont identifiées", "Les contraintes techniques sont expliquées", "Les choix technologiques sont argumentés", "Les choix économiques sont expliqués", "Les contraintes techniques liées à la performance énergétique de l’installation sont expliquées", "L’état d’avancement de l’opération est justifié", "Les difficultés sont remontées à la hiérarchie"],
    C13: ["Les besoins du client sont collectés", "Les contraintes techniques d’utilisation et de performances énergétiques de l’installation sont expliquées", "Les usages et le fonctionnement de l’installation sont maîtrisés par le client/usager", "Les choix technologiques et économiques sont expliqués", "L’état d’avancement de l’opération et ses contraintes sont expliqués", "Les prestations complémentaires sont expliquées", "La satisfaction client est collectée"]
  };
  const exams = [
    { key: 'e2', label: 'E2', title: 'Préparation d’une opération', coefficient: 3, competencies: [
      C('C1', 'Analyser les conditions de l’opération et son contexte', 0.3, [T.t11, T.t12, T.t14], [
        'Les informations nécessaires sont recueillies', 'Les contraintes techniques, énergétiques et environnementales sont repérées',
        'Les risques professionnels sont évalués', 'Les habilitations et certifications nécessaires sont identifiées']),
      C('C3', 'Définir une installation à l’aide de solutions préétablies', 0.2, [T.t11], [
        'Le dossier technique est constitué et complet', 'La solution technique répond au besoin',
        'La solution intègre les enjeux d’efficacité énergétique']),
      C('C10', 'Exploiter les outils numériques dans le contexte professionnel', 0.3, [T.t11, T.t12, T.t51, T.t52], [
        'Les applications numériques sont exploitées avec pertinence', 'La recherche d’information est pertinente',
        'La communication numérique est éthique et responsable']),
      C('C11', 'Compléter les documents liés aux opérations', 0.2, [T.t11, T.t13, T.t51], [
        'Les documents nécessaires sont identifiés', 'Les informations utiles sont identifiées',
        'Les documents sont complétés ou modifiés correctement'])] },
    { key: 'e31', label: 'E31', title: 'Réalisation et mise en service d’une installation', coefficient: 7,
      competencies: [base.C2, base.C4, base.C5, base.C6, base.C7, base.C12, base.C13] },
    { key: 'e32', label: 'E32', title: 'Maintenance d’une installation', coefficient: 2, competencies: [
      C('C8', 'Diagnostiquer un dysfonctionnement', 0.7, [T.t42], [
        'Les informations relatives au dysfonctionnement sont analysées', 'Le fonctionnement de l’installation est analysé',
        'Le diagnostic est posé, pertinent et complet', 'Les règles de santé et de sécurité sont respectées']),
      C('C9', 'Remplacer un matériel électrique', 0.3, [T.t41, T.t42], [
        'Le matériel à remplacer est identifié et correctement déposé', 'Le matériel de remplacement est correctement choisi et installé',
        'Le fonctionnement est vérifié après rétablissement des énergies', 'Les règles de santé et de sécurité sont respectées'])] }
  ];
  exams.forEach(e => e.competencies.forEach(c => { c.legacyCriteria = c.criteria; c.criteria = boCriteria[c.code] || c.criteria; }));
  // Clés : critères du BO « C2-b0 », anciens critères « C2-0 ».
  // Rangement des critères sous les tâches : même table que MELEC.criterionTasks (referential.js),
  // couvrant toutes les tâches du tableau des blocs de compétences ; un critère peut servir à plusieurs tâches.
  const boCriterionTasks = {
    C1: { 'T1-1': [0, 1, 2, 5], 'T1-2': [0, 1, 2, 3, 4, 5], 'T1-4': [3, 6, 7], 'T5-3': [0, 1, 2, 5] },
    C2: { 'T1-3': [0, 1], 'T1-4': [2, 3], 'T2-1': [5, 7, 8, 9], 'T2-2': [5, 7, 9], 'T2-3': [5, 7, 9], 'T2-4': [2, 3, 4, 6], 'T2-5': [3, 4, 6], 'T2-6': [5, 7, 10], 'T3-1': [4, 5, 7, 9], 'T3-2': [4, 6, 7], 'T4-1': [0, 1, 4, 7, 9], 'T4-2': [0, 1, 6, 7, 10] },
    C3: { 'T1-1': [0, 1, 2] },
    C4: { 'T2-2': [0, 1, 3, 4, 5, 8], 'T2-3': [2, 3, 4, 5, 8], 'T2-6': [6, 7, 8, 9] },
    C5: { 'T2-2': [0, 1, 5], 'T2-3': [0, 1, 5], 'T3-1': [0, 1, 2, 3, 4, 5], 'T3-2': [0, 1, 4, 5], 'T4-1': [0, 1, 2, 4, 5], 'T4-2': [0, 1, 3, 4, 5] },
    C6: { 'T3-1': [0, 1, 2, 3], 'T3-2': [0, 2, 3], 'T4-2': [0, 2, 3] },
    C7: { 'T3-1': [0, 1, 3], 'T3-2': [1, 2, 3], 'T4-1': [0, 1, 3], 'T4-2': [0, 1, 3] },
    C8: { 'T3-1': [0, 1, 2, 4], 'T3-2': [0, 1, 2, 4], 'T4-2': [0, 1, 2, 3, 4] },
    C9: { 'T3-1': [0, 2, 3, 4, 5], 'T3-2': [0, 1, 2, 3, 4, 5], 'T4-1': [0, 1, 2, 3, 4, 5], 'T4-2': [0, 1, 2, 3, 4, 5] },
    C10: { 'T1-1': [0, 1], 'T1-2': [1, 2], 'T1-3': [0, 1], 'T1-4': [0, 2], 'T2-1': [1], 'T2-2': [0, 1], 'T2-3': [0, 1], 'T2-4': [2, 3], 'T2-5': [2, 3], 'T2-6': [1], 'T3-1': [0, 1], 'T3-2': [0, 2], 'T4-1': [0, 1], 'T4-2': [0, 1], 'T5-1': [0, 2, 3], 'T5-2': [2, 3], 'T5-3': [0, 1, 2, 3] },
    C11: { 'T1-1': [0, 1], 'T1-3': [0, 1, 2], 'T2-2': [0, 2], 'T2-3': [0, 2], 'T5-1': [0, 1, 2], 'T5-3': [1, 2] },
    C12: { 'T1-1': [0, 1], 'T1-2': [0, 1, 4], 'T1-3': [0, 3], 'T1-4': [0, 6], 'T2-4': [0, 5, 6], 'T2-5': [0, 5, 6], 'T5-1': [1, 2, 4], 'T5-2': [1, 2, 3, 4, 5], 'T5-3': [2, 3, 4, 6] },
    C13: { 'T5-1': [1, 2], 'T5-2': [1, 2, 4], 'T5-3': [0, 3, 5, 6] }
  };
  const taskCode = t => String(t).split(' ')[0];
  // { byTask: [[indices du critère] pour chaque tâche de c.tasks], common: [indices] }
  // Placement unique (évaluations saisies avant la notation par tâche) : chaque critère sous la première tâche principale qui l'utilise.
  const criteriaByTask = c => {
    const map = boCriterionTasks[c.code] || {}, codes = c.tasks.map(taskCode), byTask = codes.map(() => []), common = [];
    c.criteria.forEach((_, i) => { const at = codes.findIndex(t => (map[t] || []).includes(i)); if (at >= 0) byTask[at].push(i); else common.push(i); });
    return { byTask, common };
  };
  // Notation par tâche : chaque tâche principale reçoit tous ses critères, évalués pour cette tâche (clé propre à la tâche).
  const tasksCriteria = c => {
    const map = boCriterionTasks[c.code] || {}, codes = c.tasks.map(taskCode), byTask = codes.map(t => (map[t] || []).filter(i => i < c.criteria.length));
    const used = new Set(byTask.flat());
    return { byTask, common: c.criteria.map((_, i) => i).filter(i => !used.has(i)) };
  };
  const taskCriterionKey = (c, i, j) => `${c.code}-t${i}-b${j}`;
  const isBlankEval = ev => !ev || ['mastery', 'tasks', 'criteria'].every(k => !ev[k] || !Object.keys(ev[k]).length);
  const taskNoteKey = (c, i) => `${c.code}-task-${i}`;
  const criterionKey = (c, i) => `${c.code}-b${i}`;
  const legacyKey = (c, i) => `${c.code}-${i}`;
  const hasLegacy = (ev, c) => (c.legacyCriteria || []).some((_, i) => ev?.criteria?.[legacyKey(c, i)]);

  // ───────── Utilitaires ─────────
  const uid = () => Math.random().toString(36).slice(2, 10);
  const pad = n => String(n).padStart(2, '0');
  const excelDate = n => new Date(Date.UTC(1899, 11, 30) + Math.floor(n) * 86400000);
  function formatBirthDate(value) {
    if (value == null || value === '') return '';
    if (value instanceof Date && !isNaN(value.getTime())) return `${pad(value.getDate())}/${pad(value.getMonth() + 1)}/${value.getFullYear()}`;
    if (typeof value === 'number') { const d = excelDate(value); return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`; }
    const text = String(value).trim();
    if (/^\d{1,2}[\/-]\d{1,2}[\/-]\d{4}$/.test(text)) { const [d, m, y] = text.split(/[\/-]/); return `${pad(Number(d))}/${pad(Number(m))}/${y}`; }
    if (/^\d{4}-\d{1,2}-\d{1,2}/.test(text)) { const [y, m, d] = text.slice(0, 10).split('-'); return `${pad(Number(d))}/${pad(Number(m))}/${y}`; }
    if (/^\d+(\.\d+)?$/.test(text)) { const d = excelDate(Number(text)); return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`; }
    const parsed = new Date(text);
    return isNaN(parsed.getTime()) ? text : `${pad(parsed.getDate())}/${pad(parsed.getMonth() + 1)}/${parsed.getFullYear()}`;
  }
  const header = v => String(v).toLowerCase().trim().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’'\-_/]+/g, ' ').replace(/\s+/g, ' ');
  const hasHeader = (keys, names) => keys.some(k => names.includes(header(k)));
  const pickCell = (o, names) => { const k = Object.keys(o).find(x => names.includes(header(x))); return k ? o[k] : ''; };
  const cellText = (o, names) => String(pickCell(o, names) ?? '').trim();
  const norm = v => String(v ?? '').trim().toLocaleLowerCase('fr').normalize('NFD').replace(/[̀-ͯ]/g, '');
  const studentKey = x => x.ine ? `ine:${norm(x.ine)}` : `student:${norm(x.lastName)}|${norm(x.firstName)}|${formatBirthDate(x.birthDate)}|${norm(x.className)}`;
  const teacherKey = x => x.email ? `email:${norm(x.email)}|class:${norm(x.className || '')}` : `teacher:${norm(x.lastName)}|${norm(x.firstName)}|${norm(x.className || '')}`;
  const tutorKey = x => `${norm(x.pfmpId || '')}|${norm(x.className || '')}|${norm(x.company || '')}|${norm(x.lastName)}|${norm(x.firstName)}`;

  function mergeUnique(current, incoming, key) {
    const merged = [...current];
    incoming.forEach(item => {
      const index = merged.findIndex(existing => key(existing) === key(item));
      if (index < 0) { merged.push(item); return; }
      const updates = Object.fromEntries(Object.entries(item).filter(([name, value]) => name !== 'id' && value !== '' && value != null));
      merged[index] = { ...merged[index], ...updates,
        ...('studentIds' in item ? { studentIds: [...new Set([...(merged[index].studentIds || []), ...(item.studentIds || [])])] } : {}),
        id: merged[index].id };
    });
    return merged;
  }
  function mergeClassNames(...groups) {
    const result = [], seen = new Set();
    groups.flat().forEach(value => { const name = String(value || '').trim(), key = norm(name); if (name && !seen.has(key)) { seen.add(key); result.push(name); } });
    return result;
  }

  // ───────── Base commune : la liste des élèves de L'Atelier MELEC est la référence ─────────
  // Une personne est reconnue par son nom complet et sa classe (accents, tirets et espaces ignorés),
  // ou par son numéro INE lorsqu'il est connu des deux côtés.
  const nameKey = (name, className) => norm(name).replace(/[\s'’-]+/g, ' ') + '|' + norm(className).replace(/\s+/g, '');
  const studentNameKey = s => nameKey(`${s.lastName || ''} ${s.firstName || ''}`, s.className);
  // « DUPONT DE LA TOUR Jean-Marc » → nom « DUPONT DE LA TOUR », prénom « Jean-Marc ».
  function splitRosterName(name) {
    const tokens = String(name || '').trim().split(/\s+/).filter(Boolean);
    let i = 0;
    while (i < tokens.length - 1 && /\p{L}/u.test(tokens[i]) && tokens[i] === tokens[i].toLocaleUpperCase('fr')) i++;
    if (i === 0) i = Math.min(1, tokens.length);
    return { lastName: tokens.slice(0, i).join(' '), firstName: tokens.slice(i).join(' ') };
  }
  // Ajoute au suivi les élèves et classes de la liste de référence, sans jamais en retirer ni créer de doublon.
  function linkRoster(state, roster, extraClasses = []) {
    const students = [...state.students], used = new Set(), detached = new Set(state.detachedRoster || []);
    const byRoster = new Map(), byName = new Map();
    students.forEach((s, i) => { if (s.rosterId) byRoster.set(s.rosterId, i); const k = studentNameKey(s); if (!byName.has(k)) byName.set(k, i); });
    let changed = false;
    (roster || []).forEach(r => {
      const name = String(r?.name || '').trim(), className = String(r?.className || '').trim();
      if (!r?.id || !name || !className || detached.has(r.id)) return;
      let i = byRoster.get(r.id);
      const sameId = i != null && !used.has(i);
      if (!sameId) i = byName.get(nameKey(name, className));
      if (i != null && !used.has(i)) {
        used.add(i);
        const s = students[i];
        // Nom ou classe corrigés dans la liste de référence : le suivi suit la correction.
        const renamed = sameId && studentNameKey(s) !== nameKey(name, className) ? splitRosterName(name) : null;
        if (renamed && norm(`${s.lastName} ${s.firstName}`).replace(/[\s'’-]+/g, ' ') === norm(name).replace(/[\s'’-]+/g, ' ')) renamed.lastName = s.lastName, renamed.firstName = s.firstName;
        if (renamed || s.rosterId !== r.id || norm(s.className) !== norm(className)) { students[i] = { ...s, ...(renamed || {}), rosterId: r.id, className }; changed = true; }
        return;
      }
      students.push({ id: uid(), ...splitRosterName(name), className, birthDate: '', ine: '', rosterId: r.id });
      used.add(students.length - 1); changed = true;
    });
    const classes = mergeClassNames(state.classes, (roster || []).filter(r => !detached.has(r?.id)).map(r => r?.className), extraClasses);
    if (classes.length !== state.classes.length) changed = true;
    return changed ? { ...state, students, classes } : state;
  }
  // Import d'une liste : complète les élèves déjà connus (INE, date de naissance) et ajoute les autres.
  function enrichStudents(state, incoming) {
    const students = [...state.students];
    let added = 0, updated = 0;
    incoming.forEach(item => {
      const ine = norm(item.ine), key = studentNameKey(item);
      const i = students.findIndex(s => (ine && norm(s.ine) === ine) || studentNameKey(s) === key);
      if (i < 0) { students.push({ ...item, id: item.id || uid() }); added++; return; }
      const s = students[i], next = { ...s };
      for (const field of ['ine', 'birthDate']) if (item[field] && norm(item[field]) !== norm(s[field])) next[field] = item[field];
      if (next.ine !== s.ine || next.birthDate !== s.birthDate) { students[i] = next; updated++; }
    });
    return { state: { ...state, students, classes: mergeClassNames(state.classes, incoming.map(s => s.className)) }, added, updated };
  }

  // ───────── Imports Excel (lignes déjà lues par XLSX.utils.sheet_to_json) ─────────
  function studentsFromRows(rows, defaultClass) {
    const keys = Object.keys(rows[0] || {});
    if (!hasHeader(keys, ['nom', 'lastname']) || !hasHeader(keys, ['prenom', 'firstname']) ||
        (!hasHeader(keys, ['numero ine', 'ine']) && !hasHeader(keys, ['date de naissance', 'naissance', 'birthdate'])))
      throw new Error('Ce fichier ne correspond pas à une liste d’élèves. Utilisez le bouton Importer Excel de la rubrique Nouvelle classe.');
    return rows.map(r => ({ id: uid(), lastName: cellText(r, ['nom', 'lastname']), firstName: cellText(r, ['prenom', 'firstname']),
      className: cellText(r, ['classe', 'class']) || defaultClass,
      birthDate: formatBirthDate(pickCell(r, ['date de naissance', 'naissance', 'birthdate'])), ine: cellText(r, ['numero ine', 'ine']) }))
      .filter(x => x.lastName && x.firstName && x.className);
  }
  const teacherEmailNames = ['email', 'e-mail', 'mail', 'adresse e-mail', 'adresse mail', 'adresse email', 'courriel', 'adresse électronique', 'email professionnel', 'e-mail professionnel', 'email enseignant', 'e-mail enseignant', 'email du professeur'].map(header);
  function teachersFromRows(rows, defaultClass) {
    const columns = Object.keys(rows[0] || {}).map(header);
    if (!columns.some(c => ['nom', 'lastname'].includes(c)) || !columns.some(c => ['prenom', 'firstname'].includes(c)) || !columns.some(c => ['matiere', 'matieres', 'discipline', 'subject'].includes(c)))
      throw new Error('Colonnes obligatoires : Nom, Prénom et Matière. Ajoutez E-mail pour permettre la première connexion.');
    const value = (row, names) => { const k = Object.keys(row).find(key => names.includes(header(key)) && String(row[key] ?? '').trim()); return k ? String(row[k]).trim() : ''; };
    const result = rows.map(r => ({ id: uid(), lastName: value(r, ['nom', 'lastname']), firstName: value(r, ['prenom', 'firstname']),
      email: value(r, teacherEmailNames).toLowerCase(), subject: value(r, ['matiere', 'matieres', 'discipline', 'subject']),
      phone: value(r, ['telephone', 'phone']), className: value(r, ['classe', 'class']) || defaultClass })).filter(t => t.lastName && t.firstName);
    if (result.some(t => !t.className)) throw new Error('Choisissez d’abord la classe de rattachement des enseignants.');
    return result;
  }
  // Compléter une adresse manquante garde l'identifiant utilisé par les affectations existantes.
  function reconcileImportedTeachers(previous, incoming) {
    return incoming.map(t => {
      const sameClass = previous.filter(p => header(p.className || '') === header(t.className || ''));
      const byEmail = t.email ? sameClass.filter(p => String(p.email || '').toLowerCase() === t.email) : [];
      const byName = sameClass.filter(p => (!p.email || !t.email) && header(p.lastName) === header(t.lastName) && header(p.firstName) === header(t.firstName));
      const matches = byEmail.length ? byEmail : byName;
      if (matches.length > 1) throw new Error(`Plusieurs fiches correspondent à ${t.lastName} ${t.firstName}. Complétez leurs adresses dans Professeurs avant de réimporter.`);
      const old = matches[0];
      return old ? { ...old, ...Object.fromEntries(Object.entries(t).filter(([k, v]) => k !== 'id' && v !== '' && v !== undefined)), id: old.id } : t;
    });
  }
  function tutorsFromRows(rows, state) {
    const keys = Object.keys(rows[0] || {}),
      tutorLastNames = ['nom du tuteur', 'nom tuteur'], tutorFirstNames = ['prenom du tuteur', 'prenom tuteur'],
      companyNames = ['entreprise', 'raison sociale', 'nom de l entreprise'], classNames = ['classe', 'classe de l eleve'],
      pfmpNames = ['pfmp', 'periode pfmp', 'nom de la pfmp'], studentLastNames = ['nom de l eleve', 'nom eleve'], studentFirstNames = ['prenom de l eleve', 'prenom eleve'];
    if (!hasHeader(keys, tutorLastNames) || !hasHeader(keys, tutorFirstNames) || !hasHeader(keys, companyNames) || !hasHeader(keys, classNames) || !hasHeader(keys, pfmpNames) ||
        (!hasHeader(keys, ['ine', 'numero ine']) && (!hasHeader(keys, studentLastNames) || !hasHeader(keys, studentFirstNames))))
      throw new Error('Colonnes obligatoires : Raison sociale, Nom du tuteur, Prénom du tuteur, Classe, PFMP et INE (ou Nom de l’élève + Prénom de l’élève).');
    return rows.map((row, index) => {
      const className = cellText(row, classNames), pfmpName = cellText(row, pfmpNames);
      const pfmp = state.pfmps.find(item => norm(item.className) === norm(className) && (norm(item.name) === norm(pfmpName) || norm(item.id) === norm(pfmpName)));
      const ine = cellText(row, ['ine', 'numero ine']), sl = cellText(row, studentLastNames), sf = cellText(row, studentFirstNames);
      const student = state.students.find(item => norm(item.className) === norm(className) &&
        (ine ? norm(item.ine) === norm(ine) : norm(item.lastName) === norm(sl) && norm(item.firstName) === norm(sf)));
      if (!pfmp) throw new Error(`Ligne ${index + 2} : la PFMP « ${pfmpName} » n’existe pas pour la classe « ${className} ».`);
      if (!student) throw new Error(`Ligne ${index + 2} : élève introuvable dans la classe « ${className} ».`);
      const company = cellText(row, companyNames);
      return { id: uid(), company, hostStructure: cellText(row, ['structure d accueil', 'structure accueil']) || company,
        companyAddress: cellText(row, ['adresse entreprise', 'adresse de l entreprise', 'adresse code postal ville']),
        companyPhone: cellText(row, ['telephone entreprise', 'telephone de l entreprise']),
        lastName: cellText(row, tutorLastNames), firstName: cellText(row, tutorFirstNames),
        email: cellText(row, ['email du tuteur', 'e-mail du tuteur', 'email', 'e-mail']), phone: cellText(row, ['telephone du tuteur', 'telephone tuteur']),
        className: pfmp.className, pfmpId: pfmp.id, studentIds: [student.id] };
    });
  }

  // ───────── Nettoyage des références ─────────
  function removeStudentReferences(state, removed) {
    if (!removed.size) return state;
    return { ...state, students: state.students.filter(s => !removed.has(s.id)), selected: removed.has(state.selected) ? '' : state.selected,
      evaluations: Object.fromEntries(Object.entries(state.evaluations).filter(([id]) => !removed.has(id))),
      activities: state.activities.map(a => ({ ...a, studentIds: a.studentIds.filter(id => !removed.has(id)) })),
      pfmps: state.pfmps.map(p => ({ ...p, assignments: Object.fromEntries(Object.entries(p.assignments).filter(([id]) => !removed.has(id))) })),
      tutors: state.tutors.map(t => ({ ...t, studentIds: (t.studentIds || []).filter(id => !removed.has(id)) })),
      attestations: state.attestations.filter(a => !removed.has(a.studentId)) };
  }
  function removeTeacherReferences(state, removed) {
    if (!removed.size) return state;
    return { ...state, teachers: state.teachers.filter(t => !removed.has(t.id)),
      pfmps: state.pfmps.map(p => ({ ...p, assignments: Object.fromEntries(Object.entries(p.assignments).map(([id, a]) => [id, removed.has(a.teacherId) ? { ...a, teacherId: '' } : a])) })) };
  }
  const emptyHeader = () => ({ logoDataUrl: '', schoolName: '', address: '', phone: '', ddfptEmail: '' });
  const emptyEval = () => ({ mastery: {}, tasks: {}, criteria: {}, notes: {}, appreciation: '', jury: '', date: '' });
  const emptyAttestationFields = () => ({ hostStructure: '', companyName: '', companyAddress: '', companyPhone: '', totalWeeks: '', absenceDays: '', absenceDetails: '', signedAtCity: '', signedAtDate: '', signerName: '' });
  function cleanState(saved) {
    saved = saved || {};
    return { schoolYear: saved.schoolYear || '2026-2027', classes: mergeClassNames(saved.classes || []),
      students: saved.students || [], teachers: (saved.teachers || []).map(({ accessCode, ...t }) => t), tutors: saved.tutors || [],
      periods: saved.periods || [], activities: saved.activities || [],
      pfmps: (saved.pfmps || []).map(p => ({ ...p, assignments: p.assignments || {} })),
      pdfHeader: { ...emptyHeader(), ...(saved.pdfHeader || {}) },
      detachedRoster: Array.isArray(saved.detachedRoster) ? saved.detachedRoster : [],
      evaluations: saved.evaluations || {}, attestations: saved.attestations || [], selected: '', selectedActivity: '', selectedPfmp: '' };
  }
  // Document enregistré côté serveur : sans les évaluations, attestations ni sélections d'écran.
  const documentOf = s => ({ schoolYear: s.schoolYear, classes: s.classes, students: s.students, teachers: s.teachers, tutors: s.tutors,
    periods: s.periods, activities: s.activities, pfmps: s.pfmps, pdfHeader: s.pdfHeader, detachedRoster: s.detachedRoster || [] });

  // ───────── Notes ─────────
  const criterionFactor = value => levels.find(l => l.code === value)?.factor;
  const evaluationSlot = (examKey, activityId = '') => activityId ? `activity:${activityId}:${examKey}` : examKey;
  const pfmpEvaluationSlot = (examKey, pfmpId = '') => pfmpId ? `pfmp:${pfmpId}:${examKey}` : examKey;
  // Évaluations créées depuis la notation par tâche (ev.scoring === 'v3') ; les évaluations déjà saisies gardent l'ancien calcul.
  // Tâche = moyenne de son niveau et de ses critères ; maîtrise globale = niveau choisi, sinon niveau le plus proche
  // de la moyenne des tâches et critères (automatique), comptée avec un poids égal à l'ensemble des tâches.
  const mean = list => { const v = list.filter(x => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const nearestLevelIndex = f => f < 1 / 6 ? 0 : f < 1 / 2 ? 1 : f < 5 / 6 ? 2 : 3;
  function hierarchicalResult(ev, c, mastery) {
    const placed = tasksCriteria(c), items = [];
    c.tasks.forEach((_, i) => { const f = mean([criterionFactor(ev?.tasks?.[`${c.code}-task-${i}`] || ''), ...placed.byTask[i].map(j => criterionFactor(ev?.criteria?.[taskCriterionKey(c, i, j)] || ''))]); if (f != null) items.push({ f, w: 1 }); });
    const common = mean(placed.common.map(j => criterionFactor(ev?.criteria?.[criterionKey(c, j)] || ''))); if (common != null) items.push({ f: common, w: 1 });
    const iw = items.reduce((n, x) => n + x.w, 0), detail = iw ? items.reduce((n, x) => n + x.f * x.w, 0) / iw : null;
    const manual = mastery != null && mastery >= 0, masteryAuto = detail == null ? null : nearestLevelIndex(detail);
    const mf = manual ? levels[mastery].factor : masteryAuto != null ? levels[masteryAuto].factor : null, mw = Math.max(1, c.tasks.length);
    if (mf == null) return { evaluated: false, excluded: false, factor: 0, detail, masteryAuto, masteryManual: manual };
    return { evaluated: true, excluded: false, factor: (mf * mw + (detail ?? 0) * iw) / (mw + iw), detail, masteryAuto, masteryManual: manual };
  }
  function competencyResult(ev, c) {
    if (ev?.mastery?.[c.code] === -1) return { evaluated: false, excluded: true, factor: 0 };
    const values = [], mastery = ev?.mastery?.[c.code];
    if (ev?.scoring === 'v3') return hierarchicalResult(ev, c, mastery);
    if (mastery != null && mastery >= 0) values.push(levels[mastery].factor);
    c.tasks.forEach((_, i) => { const f = criterionFactor(ev?.tasks?.[`${c.code}-task-${i}`] || ''); if (f != null) values.push(f); });
    c.criteria.forEach((_, i) => { const f = criterionFactor(ev?.criteria?.[criterionKey(c, i)] || ''); if (f != null) values.push(f); });
    (c.legacyCriteria || []).forEach((_, i) => { const f = criterionFactor(ev?.criteria?.[legacyKey(c, i)] || ''); if (f != null) values.push(f); });
    return { evaluated: values.length > 0, excluded: false, factor: values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0 };
  }
  const slotFor = (s, exam, contextId, context) => (context === 'pfmp' || s.pfmps.some(p => p.id === contextId)) ? pfmpEvaluationSlot(exam.key, contextId) : evaluationSlot(exam.key, contextId);
  function score(s, studentId, exam, contextId = '', context = 'activity') {
    const ev = s.evaluations[studentId]?.[slotFor(s, exam, contextId, context)];
    const parts = exam.competencies.map(c => ({ c, ...competencyResult(ev, c) })).filter(x => x.evaluated);
    const weight = parts.reduce((n, x) => n + x.c.weight, 0);
    return weight ? parts.reduce((n, x) => n + x.c.weight * x.factor, 0) / weight * 20 : 0;
  }
  const completion = (s, id, exam, contextId = '', context = 'activity') =>
    exam.competencies.filter(c => competencyResult(s.evaluations[id]?.[slotFor(s, exam, contextId, context)], c).evaluated).length;
  function examFullyCompleted(s, studentId, exam, pfmpId) {
    const ev = s.evaluations[studentId]?.[pfmpEvaluationSlot(exam.key, pfmpId)];
    if (!ev?.date || !ev.jury) return false;
    return exam.competencies.every(c => {
      const m = ev.mastery?.[c.code];
      if (m === -1) return true;
      if (ev.scoring === 'v3') {
        const placed = tasksCriteria(c);
        return c.tasks.every((_, i) => Boolean(ev.tasks?.[`${c.code}-task-${i}`]) && placed.byTask[i].every(j => Boolean(ev.criteria?.[taskCriterionKey(c, i, j)])))
          && placed.common.every(j => Boolean(ev.criteria?.[criterionKey(c, j)]));
      }
      if (typeof m !== 'number') return false;
      const bo = c.criteria.every((_, i) => Boolean(ev.criteria?.[criterionKey(c, i)]));
      const legacy = hasLegacy(ev, c) && c.legacyCriteria.every((_, i) => Boolean(ev.criteria?.[legacyKey(c, i)]));
      return c.tasks.every((_, i) => Boolean(ev.tasks?.[`${c.code}-task-${i}`])) && (bo || legacy);
    });
  }
  function attestationIsReady(s, pfmp, studentId) {
    const a = pfmp.assignments[studentId], assigned = a ? exams.filter(e => a.examKeys.includes(e.key)) : [];
    return Boolean(a && assigned.length > 0 && assigned.every(e => examFullyCompleted(s, studentId, e, pfmp.id)));
  }
  function getOrCreateAttestation(s, pfmp, student, teacherEmail, now = new Date()) {
    const existing = s.attestations.find(a => a.pfmpId === pfmp.id && a.studentId === student.id);
    const tutor = s.tutors.find(t => t.pfmpId === pfmp.id && t.studentIds?.includes(student.id)) ||
      s.tutors.find(t => !t.pfmpId && t.className === student.className && t.studentIds?.includes(student.id));
    const start = new Date(`${pfmp.startDate}T12:00:00`), end = new Date(`${pfmp.endDate}T12:00:00`);
    const totalWeeks = Number.isFinite(start.getTime()) && Number.isFinite(end.getTime()) ? String(Math.max(1, Math.round((end - start + 86400000) / 604800000))) : '';
    const auto = { totalWeeks, signedAtDate: existing?.fields.signedAtDate || (attestationIsReady(s, pfmp, student.id) ? now.toISOString().slice(0, 10) : ''),
      ...(tutor ? { hostStructure: tutor.hostStructure || tutor.company || '', companyName: tutor.company || '', companyAddress: tutor.companyAddress || '', companyPhone: tutor.companyPhone || tutor.phone || '' } : {}) };
    if (existing?.signedAt) return existing;
    if (existing) return { ...existing, teacherEmail: String(teacherEmail || '').trim().toLowerCase(), fields: { ...emptyAttestationFields(), ...existing.fields, ...auto }, manualUnlocked: Boolean(existing.manualUnlocked) };
    return { id: `attestation-${pfmp.id}-${student.id}`, pfmpId: pfmp.id, studentId: student.id, teacherEmail: String(teacherEmail || '').trim().toLowerCase(),
      fields: { ...emptyAttestationFields(), hostStructure: tutor?.hostStructure || tutor?.company || '', companyName: tutor?.company || '',
        companyAddress: tutor?.companyAddress || '', companyPhone: tutor?.companyPhone || tutor?.phone || '', ...auto, absenceDays: '0', signerName: '' },
      adminLocked: false, manualUnlocked: false, signedAt: '', signedBy: '', signatureHash: '', updatedAt: now.toISOString() };
  }
  function activityScore(s, studentId, activity) {
    const evaluated = exams.filter(e => activity.examKeys.includes(e.key) && completion(s, studentId, e, activity.id) > 0);
    const weight = evaluated.reduce((t, e) => t + e.coefficient, 0);
    return weight ? evaluated.reduce((t, e) => t + score(s, studentId, e, activity.id) * e.coefficient, 0) / weight : null;
  }
  const pdfName = value => String(value).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase();

  return { levels, levelDescriptions, exams, uid, formatBirthDate, norm, header, studentKey, teacherKey, tutorKey, mergeUnique, mergeClassNames,
    nameKey, studentNameKey, splitRosterName, linkRoster, enrichStudents,
    studentsFromRows, teachersFromRows, reconcileImportedTeachers, tutorsFromRows, removeStudentReferences, removeTeacherReferences,
    emptyHeader, emptyEval, isBlankEval, boCriteria, boCriterionTasks, criteriaByTask, tasksCriteria, taskCriterionKey, taskNoteKey, criterionKey, legacyKey, hasLegacy, emptyAttestationFields, cleanState, documentOf, criterionFactor, evaluationSlot, pfmpEvaluationSlot,
    competencyResult, score, completion, examFullyCompleted, attestationIsReady, getOrCreateAttestation, activityScore, pdfName };
});
