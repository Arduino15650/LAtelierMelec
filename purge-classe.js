// Purge complète d'une classe en fin d'année (Accès élèves → Nettoyage).
//
// Trois parties, toujours ensemble :
//  - la base en ligne : comptes des élèves et tout ce qui s'y rattache (fonction melec_purge_classe) ;
//  - le registre « Élèves par classe » : élèves, notes des activités, groupes ;
//  - SUIVI&PFMP : élèves, évaluations, attestations, PFMP, activités, tuteurs et enseignants de la classe.
// Conservés : TP (dont ceux des CCF), chapitres, fichiers des TP, définitions des activités, classe en ligne.
// Ordre imposé : inventaire → sauvegarde téléchargée → nom de la classe retapé → confirmation → purge.
// Une date peut être programmée : ce jour-là, un rappel s'affiche ; rien n'est supprimé sans confirmation.
(function () {
  'use strict';
  const api = () => window.MelecPortal;
  const esc = v => String(v ?? '').replace(/[&<>'"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[c]));
  const key = v => String(v ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const frDate = iso => { const [y, m, d] = String(iso).split('-'); return d && m && y ? `${d}/${m}/${y}` : iso; };
  const registry = () => (typeof state !== 'undefined' && state && Array.isArray(state.students)) ? state : null;
  const rpc = (mode, className, confirmation = '') => api().rest('rpc/melec_purge_classe', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_classe: className, p_mode: mode, p_confirmation: confirmation }) });

  // ───────── Registre « Élèves par classe » ─────────
  function registryPart(className) {
    const st = registry();
    if (!st) throw new Error('Registre des élèves non chargé.');
    const wanted = key(className), students = st.students.filter(s => key(s.className) === wanted), ids = new Set(students.map(s => s.id));
    const activities = (st.activities || []).filter(a => Object.keys(a.scores || {}).some(id => ids.has(id)) || key(a.className) === wanted);
    const scores = (st.activities || []).reduce((n, a) => n + Object.keys(a.scores || {}).filter(id => ids.has(id)).length, 0);
    const groups = (st.studentGroups || []).filter(g => key(g.className) === wanted);
    const copy = { students, groups, activities: activities.map(a => ({ ...a,
      scores: Object.fromEntries(Object.entries(a.scores || {}).filter(([id]) => ids.has(id))),
      feedback: Object.fromEntries(Object.entries(a.feedback || {}).filter(([id]) => ids.has(id))) })) };
    return { bilan: { eleves: students.length, evaluations: scores, groupes: groups.length }, copy, ids: [...ids] };
  }
  function purgeRegistry(className) {
    const part = registryPart(className), st = registry(), wanted = key(className);
    if (typeof removeRosterStudents === 'function') removeRosterStudents(part.ids);
    else throw new Error('Registre indisponible.');
    st.studentGroups = (st.studentGroups || []).filter(g => key(g.className) !== wanted);
    st.purgePlans = plans().filter(p => key(p.className) !== wanted);
    save();
    return part.bilan;
  }

  // ───────── Dates programmées (gardées avec le registre, donc sur tous les postes) ─────────
  function plans() { const st = registry(); return st && Array.isArray(st.purgePlans) ? st.purgePlans.filter(p => p && p.className && p.date) : []; }
  function setPlan(className, date) {
    const st = registry(); if (!st) return;
    st.purgePlans = [...plans().filter(p => key(p.className) !== key(className)), ...(date ? [{ className, date }] : [])];
    save(); showReminder();
  }

  // ───────── Écran ─────────
  const LABELS = {
    registre: [['eleves', 'élèves du registre'], ['evaluations', 'évaluations d’activités'], ['groupes', 'groupes']],
    base: [['comptes', 'comptes élèves'], ['reponses_tp', 'réponses aux TP'], ['attributions_tp', 'attributions de TP'], ['devis', 'devis'],
      ['cv_lettres', 'CV et lettres'], ['demarches_pfmp', 'démarches PFMP'], ['suivis_pfmp', 'suivis PFMP'], ['inventaires_magasin', 'inventaires du Magasin'],
      ['messages', 'messages du formulaire'], ['codes_inscription', 'codes d’inscription']],
    suivi: [['eleves', 'élèves suivis'], ['evaluations', 'évaluations'], ['attestations', 'attestations'], ['pfmp', 'périodes PFMP'],
      ['activites', 'activités'], ['tuteurs', 'tuteurs'], ['enseignants', 'enseignants rattachés']]
  };
  const group = (title, values, labels) => `<section class="purge-groupe"><h4>${title}</h4><dl class="purge-bilan">${labels.map(([k, label]) =>
    `<div class="purge-chiffre${Number(values?.[k]) ? '' : ' purge-zero'}"><dt>${label}</dt><dd>${values ? Number(values[k] || 0) : '—'}</dd></div>`).join('')}</dl></section>`;

  async function render(node, { className, status, after }) {
    if (!node) return;
    const say = (text, error) => typeof status === 'function' ? status(text, error) : null;
    const head = `<h2>Purge complète de fin d’année</h2>
      <p class="teach-help">Supprime <strong>définitivement</strong> les élèves de la classe et tout ce qui les concerne, dans tout le site : comptes, réponses aux TP, devis, CV et lettres, PFMP, Magasin, registre, notes et SUIVI&amp;PFMP. <strong>Restent</strong> : les TP (dont ceux des CCF), les chapitres et les activités, prêts pour l’année suivante.</p>`;
    if (!className) { node.innerHTML = head + '<p class="teach-help">Choisissez la classe en haut de la page.</p>' + planBlock(''); bindPlans(node, ''); return; }
    node.innerHTML = head + `<p class="teach-help">Inventaire de ${esc(className)} en cours…</p>`;
    let base, suivi, reg;
    const errors = [];
    try { reg = registryPart(className); } catch (error) { errors.push('Registre : ' + error.message); }
    try { base = await rpc('inventaire', className); }
    catch (error) { errors.push(/melec_purge_classe|PGRST202|404|not find|n’existe|does not exist/i.test(error.message) ? 'Base en ligne : la fonction de purge n’est pas encore installée.' : 'Base en ligne : ' + error.message); }
    try { if (!window.MelecSuivi && typeof window.melecLoad === 'function') await window.melecLoad('suivi'); suivi = window.MelecSuivi ? await window.MelecSuivi.purgeClass(className, false) : null; if (!suivi) throw new Error('module absent.'); }
    catch (error) { errors.push('SUIVI&PFMP : ' + error.message); }
    if (!node.isConnected) return;
    const empty = !errors.length && [reg.bilan, base, suivi.bilan].every(o => Object.values(o).every(v => typeof v !== 'number' || v === 0));
    const blocked = errors.length > 0 || empty;
    let saved = '';
    node.innerHTML = head + `
      <h3>1. Inventaire · ${esc(className)}</h3>
      <div class="purge-groupes">${group('Registre et notes', reg?.bilan, LABELS.registre)}${group('Comptes et travaux des élèves', base, LABELS.base)}${group('SUIVI&amp;PFMP', suivi?.bilan, LABELS.suivi)}</div>
      ${empty ? `<p class="purge-alerte purge-rien" role="status">Plus aucune donnée d’élève pour ${esc(className)} : rien à purger.</p>` : ''}
      ${errors.length ? `<p class="purge-alerte" role="alert">Purge impossible pour l’instant : ${errors.map(esc).join(' · ')}</p>` : ''}
      <h3>2. Sauvegarde</h3>
      <p class="teach-help">Un fichier avec toutes les données ci‑dessus, à garder avant la purge.</p>
      <div class="teach-row"><button type="button" class="subtle" data-purge-save ${blocked ? 'disabled' : ''}>Télécharger la sauvegarde</button><span class="teach-help" data-purge-saved></span></div>
      <h3>3. Purge définitive</h3>
      <div class="purge-confirmer">
        <label class="purge-champ">Retapez le nom de la classe<input type="text" autocomplete="off" spellcheck="false" data-purge-name ${blocked ? 'disabled' : ''}></label>
        <label class="purge-coche"><input type="checkbox" data-purge-kept ${blocked ? 'disabled' : ''}> J’ai conservé la sauvegarde</label>
        <button type="button" class="warn" data-purge-go disabled>Purger ${esc(className)}</button>
      </div>` + planBlock(className);
    bindPlans(node, className);
    const nameInput = node.querySelector('[data-purge-name]'), kept = node.querySelector('[data-purge-kept]'), go = node.querySelector('[data-purge-go]');
    const refresh = () => { go.disabled = blocked || !saved || !kept.checked || key(nameInput.value) !== key(className); };
    nameInput.oninput = refresh; kept.onchange = refresh;
    node.querySelector('[data-purge-save]').onclick = async event => {
      const button = event.currentTarget; button.disabled = true; say('Préparation de la sauvegarde…');
      try {
        const copie = await rpc('sauvegarde', className);
        const fichier = { site: 'L’Atelier MELEC', classe: className, date: new Date().toISOString(),
          inventaire: { registre: reg.bilan, base, suivi: suivi.bilan }, registre: reg.copy, base: copie, suivi: suivi.copie };
        const url = URL.createObjectURL(new Blob([JSON.stringify(fichier, null, 1)], { type: 'application/json' }));
        const a = Object.assign(document.createElement('a'), { href: url, download: `sauvegarde-${key(className) || 'classe'}-${today()}.json` });
        document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
        saved = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
        node.querySelector('[data-purge-saved]').textContent = 'Sauvegarde téléchargée à ' + saved + '.';
        say('Sauvegarde téléchargée. Vérifiez qu’elle est bien dans vos téléchargements.');
      } catch (error) { say('Sauvegarde impossible : ' + error.message, true); }
      button.disabled = false; refresh();
    };
    go.onclick = async () => {
      if (go.disabled) return;
      if (!window.confirm(`Dernière confirmation : supprimer définitivement ${reg.bilan.eleves} élève(s) du registre et ${base.comptes} compte(s) de ${className}, avec toutes leurs données ?\n\nCette suppression ne peut pas être annulée.`)) return;
      go.disabled = true; nameInput.disabled = true; kept.disabled = true; say('Purge en cours… ne fermez pas la page.');
      const done = [];
      let message = '', failed = false;
      try {
        const b = await rpc('purger', className, nameInput.value); done.push(`${b.comptes} compte(s)`);
        const r = purgeRegistry(className); done.push(`${r.eleves} élève(s) du registre`);
        const s = await window.MelecSuivi.purgeClass(className, true); done.push(`${s.bilan.eleves} élève(s) de SUIVI&PFMP`);
        message = `Purge de ${className} terminée : ${done.join(', ')} supprimés.`;
      } catch (error) {
        failed = true;
        message = `Purge interrompue${done.length ? ' après ' + done.join(', ') : ''} : ${error.message}. Relancez-la pour terminer.`;
      }
      // Listes relues depuis le serveur (l'écran est reconstruit), puis le bilan est affiché.
      if (typeof after === 'function') await after().catch(() => {});
      say(message, failed);
    };
  }

  function planBlock(className) {
    const list = plans().sort((a, b) => a.date.localeCompare(b.date));
    const mine = className ? list.find(p => key(p.className) === key(className)) : null;
    return `<h3>Programmer une purge</h3>
      <p class="teach-help">Le jour choisi, un rappel s’affiche dans l’espace enseignant. La purge reste à lancer ici, après la sauvegarde : rien n’est supprimé sans vous.</p>
      ${className ? `<div class="teach-row purge-programme"><label class="purge-champ">Date pour ${esc(className)}<input type="date" data-plan-date min="${today()}" value="${esc(mine?.date || '')}"></label><button type="button" class="subtle" data-plan-set>${mine ? 'Modifier la date' : 'Programmer'}</button></div>` : ''}
      ${list.length ? `<ul class="purge-plans">${list.map(p => `<li><span><strong>${esc(p.className)}</strong> · ${frDate(p.date)}${p.date <= today() ? ' · <em>à faire</em>' : ''}</span><button type="button" class="subtle" data-plan-cancel="${esc(p.className)}">Annuler</button></li>`).join('')}</ul>` : '<p class="teach-help">Aucune purge programmée.</p>'}`;
  }
  function bindPlans(node, className) {
    node.querySelector('[data-plan-set]')?.addEventListener('click', () => {
      const date = node.querySelector('[data-plan-date]').value;
      if (!date) return;
      setPlan(className, date); rerender(node, className);
    });
    node.querySelectorAll('[data-plan-cancel]').forEach(button => button.addEventListener('click', () => { setPlan(button.dataset.planCancel, ''); rerender(node, className); }));
  }
  function rerender(node, className) {
    const zone = document.createElement('div'); zone.innerHTML = planBlock(className);
    // Remplace seulement le bloc « Programmer » (après son titre), sans refaire l'inventaire.
    const title = [...node.querySelectorAll('h3')].find(h => h.textContent === 'Programmer une purge');
    if (!title) return;
    while (title.nextSibling) title.nextSibling.remove();
    title.remove();
    node.append(...zone.childNodes);
    bindPlans(node, className);
  }

  // ───────── Rappel le jour venu ─────────
  const HIDDEN_KEY = 'melec-purge-rappel-masque';
  function showReminder() {
    const ready = registry() && !document.body.classList.contains('cloud-locked') && !document.body.classList.contains('team-mode');
    const due = ready ? plans().filter(p => p.date <= today()) : [];
    let hidden = ''; try { hidden = sessionStorage.getItem(HIDDEN_KEY) || ''; } catch { /* stockage indisponible */ }
    const signature = due.map(p => p.className + p.date).join('|');
    let banner = document.getElementById('purgeRappel');
    if (!due.length || hidden === signature) { banner?.remove(); return; }
    const host = document.querySelector('main.shell > .content');
    if (!host) return;
    if (!banner) { banner = document.createElement('div'); banner.id = 'purgeRappel'; banner.className = 'purge-rappel'; banner.setAttribute('role', 'status'); host.prepend(banner); }
    banner.innerHTML = `<p><strong>Purge de fin d’année prévue</strong> : ${due.map(p => `${esc(p.className)} (${frDate(p.date)})`).join(', ')}.</p>
      <div class="purge-rappel-actions"><button type="button" data-rappel-open>Ouvrir la purge</button><button type="button" class="subtle" data-rappel-later>Plus tard</button></div>`;
    banner.querySelector('[data-rappel-open]').onclick = () => window.MelecTeaching?.openCleanup(due[0].className);
    banner.querySelector('[data-rappel-later]').onclick = () => { try { sessionStorage.setItem(HIDDEN_KEY, signature); } catch { /* rien */ } banner.remove(); };
  }
  setTimeout(showReminder, 3000);
  setInterval(showReminder, 30000);
  window.addEventListener('melec-roster-change', showReminder);

  window.MelecPurge = { render, plans, setPlan, showReminder };
})();
