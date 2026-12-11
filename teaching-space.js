(function () {
  'use strict';
  const api = MelecPortal, esc = api.escapeHtml, root = document.getElementById('teachingView');
  let classes = [], chapters = [], items = [], students = [], messages = [];
  let classId = '', tab = 'tp', editing = null, blocks = [], draftAssets = [], activeItem = null, originalAssets = [];
  let selectedChapterId = '', selectedItemId = '';
  let tpAssignments = [], classStudents = [], pendingStudents = [], selectedTpId = '', draftRoles = [];
  let requestClassId = '';
  const autoSaveTimers = {}, autoDesired = {}, tpSaving = {};
  let previewCleanup = null;
  let inlineCleanup = null;
  let previewEpoch = 0;
  let loadedSession = '', lastLoaded = 0, loadInFlight = null;
  let studentsLoadedAt = 0;
  let messagesLoadedAt = 0, tpLoadedAt = 0, tpLoadedClassId = '';
  const ACCESS_TABS = ['students', 'accounts', 'messages', 'cleanup'];
  const kindNames = { course: 'Cours', td: 'Travaux dirigés', tp: 'Travaux pratiques' };
  const originalShow = window.show;
  function sessionKey() {
    try {
      const token = JSON.parse(sessionStorage.getItem('melec-cloud-session-v1') || 'null')?.access_token;
      if (!token) return '';
      // Utilisé seulement pour isoler le cache d'affichage, jamais pour autoriser l'accès.
      return JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sub || token;
    }
    catch { return ''; }
  }
  window.show = show = function (name) {
    // « Devis élèves » (barre du haut et accueil) : espace TP ouvert directement sur l'onglet des devis.
    const navName = name;
    // « Accès élèves » (menu à part) : même espace, limité aux onglets Demandes, Comptes, Messages et Nettoyage.
    if (name === 'quotes' || name === 'careers') { const want = name; name = 'teaching'; if (tab !== want) { tab = want; selectedItemId = ''; editing = null; root.querySelector('#teachClass') && render(); } }
    else if (name === 'access') {
      name = 'teaching';
      if (!ACCESS_TABS.includes(tab)) { tab = 'students'; selectedItemId = ''; editing = null; root.querySelector('#teachClass') && render(); }
      // Un chargement complet (premier passage ou données de plus de 30 s) relit déjà élèves et messages : pas de requête en double.
      if (loadedSession === sessionKey() && Date.now() - lastLoaded <= 30000 && Date.now() - studentsLoadedAt >= 15000) setTimeout(() => refreshAuxiliary(tab === 'messages' ? 'messages' : tab).catch(err => status(err.message, true)));
    }
    else if (name === 'teaching' && (tab === 'quotes' || tab === 'careers' || ACCESS_TABS.includes(tab))) { tab = 'tp'; root.querySelector('#teachClass') && render(); }
    if (name !== 'teaching') {
      // Libérer le lecteur PDF (canvas, observateurs et URL) dès que l'on quitte cette vue.
      previewEpoch++;
      if (previewCleanup) { previewCleanup(); previewCleanup = null; }
      if (inlineCleanup) { inlineCleanup(); inlineCleanup = null; }
      document.querySelector('#teachPreview')?.remove();
      document.body.classList.remove('print-lesson');
      return originalShow(name);
    }
    history.replaceState(null, '', location.pathname + location.search + (['access', 'quotes', 'careers'].includes(navName) ? '#' + navName : '#teaching'));
    document.body.classList.remove('home-active'); document.body.classList.add('subpage-active');
    document.querySelectorAll('.view').forEach(node => node.classList.add('hidden'));
    root.classList.remove('hidden');
    document.querySelectorAll('.nav').forEach(node => node.classList.toggle('active', node.dataset.view === navName));
    window.scrollTo(0, 0);
    const key = sessionKey();
    if (key && loadedSession === key) {
      // Le DOM est déjà à jour : éviter sa reconstruction à chaque retour dans le menu.
      if (!root.querySelector('#teachClass')) render();
      // Devis et CV relisent leurs propres données à chaque affichage : un rechargement de fond les redemanderait une seconde fois.
      if (Date.now() - lastLoaded > 30000 && tab !== 'quotes' && tab !== 'careers') load(true).catch(error => status(error.message, true));
    } else {
      classes = []; chapters = []; items = []; students = []; messages = []; studentsLoadedAt = 0; messagesLoadedAt = 0; tpLoadedAt = 0;
      loadedSession = '';
      load().catch(error => status(error.message, true));
    }
  };
  function status(text, error = false) {
    const node = root.querySelector('#teachStatus');
    if (node) { node.textContent = text; node.classList.toggle('error', error); }
  }
  function normalized(value) {
    return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
  }
  function rosterMatches(student) {
    return (state?.students || []).filter(entry => sameName(entry.name, profileName(student))
      && classes.some(item => normalized(item.name) === normalized(entry.className)));
  }
  function duplicateOf(profile) {
    if (profile.approved_at || profile.blocked_at) return null;
    const rosterIds = rosterMatches(profile).map(entry => String(entry.id));
    return students.find(other => other.user_id !== profile.user_id && other.approved_at && !other.blocked_at
      && (rosterIds.includes(String(other.roster_student_id)) || sameName(profileName(other), profileName(profile)))) || null;
  }
  // Titre de la page et choix de la classe sur la même ligne (gain de place).
  function pageHeading(classPicker = '') {
    const [title, text] = ACCESS_TABS.includes(tab) ? ['Accès élèves', 'Valider les demandes d’accès, gérer les comptes élèves et les messages.']
      : tab === 'quotes' ? ['Devis des élèves', 'Consulter et gérer les devis des élèves par classe.']
      : tab === 'careers' ? ['CV et lettres', 'Relire les CV et lettres de motivation des élèves.']
      : ['TP en atelier', 'Créer et publier des travaux pratiques par classe.'];
    return `<div class="teach-head teach-head-row"><div><h1>${title}</h1><p>${text}</p></div>${classPicker}</div>`;
  }
  async function load(background = false) {
    if (loadInFlight) return loadInFlight;
    if (!background) root.innerHTML = pageHeading() + '<div class="teach-card">Chargement… <span id="teachStatus"></span></div>';
    const key = sessionKey();
    loadInFlight = (async () => {
      // La base applique les règles d'accès : aucune donnée n'est affichée avant contrôle du compte.
      const userId = await api.userId();
      const [teachers, nextClasses] = await Promise.all([
        api.rest('teacher_accounts?user_id=eq.' + encodeURIComponent(userId) + '&select=user_id'),
        (window.MelecRegistre ? window.MelecRegistre.ensureClasses() : Promise.resolve()).then(() => api.rest('teaching_classes?select=id,name&order=name.asc'))
      ]);
      if (!teachers.length) throw new Error('Accès réservé à l’enseignant.');
      if (sessionKey() !== key) return;
      classes = nextClasses;
      if (classId && !classes.some(c => c.id === classId)) {
        classId = '';
        selectedChapterId = ''; selectedItemId = '';
      }
      await loadClass();
      if (sessionKey() === key) { loadedSession = key; lastLoaded = Date.now(); }
    })();
    try { await loadInFlight; }
    finally { loadInFlight = null; }
  }
  // Après une suppression : aucune liste gardée en mémoire, tout est relu depuis le serveur.
  async function reloadFresh() {
    studentsLoadedAt = 0; messagesLoadedAt = 0; tpLoadedAt = 0; tpLoadedClassId = '';
    await loadClass();
  }
  async function loadClass() {
    const refreshStudents = !studentsLoadedAt || Date.now() - studentsLoadedAt > 120000
      || tab === 'students' || tab === 'accounts' || tab === 'tp';
    const profilesPromise = refreshStudents
      ? api.rest('student_profiles?select=*&order=last_name.asc,first_name.asc')
      : Promise.resolve(students);
    const auxiliary = tab === 'messages'
        ? api.rest('contact_messages?select=*&order=created_at.desc&limit=100')
        : null;
    if (classId && tab === 'tp') {
      [chapters, items] = await Promise.all([
        api.rest('learning_chapters?class_id=eq.' + classId + '&select=*&order=position.asc,title.asc'),
        api.rest('learning_items?select=id,chapter_id,kind,title,linked_course_id,position,published&order=position.asc,title.asc')
      ]);
      items = items.filter(i => chapters.some(c => c.id === i.chapter_id));
      if (tab === 'tp') {
        [students,tpAssignments] = await Promise.all([profilesPromise, api.rest('tp_assignments?select=*')]);
        const selectedClass = classes.find(candidate => candidate.id === classId);
        classStudents = students.filter(student => student.class_id === classId);
        pendingStudents = pendingRequests().filter(student => student.class_id === classId
          || normalized(student.requested_class) === normalized(selectedClass?.name)
          || rosterMatches(student).some(entry => normalized(entry.className) === normalized(selectedClass?.name)));
        tpLoadedClassId = classId;
        tpLoadedAt = Date.now();
      }
    } else { chapters = []; items = []; }
    students = await profilesPromise;
    if (refreshStudents) studentsLoadedAt = Date.now();
    if (auxiliary) { messages = await auxiliary; messagesLoadedAt = Date.now(); }
    render();
  }
  async function refreshAuxiliary(selectedTab) {
    const result = selectedTab === 'students' || selectedTab === 'accounts'
      ? await api.rest('student_profiles?select=*&order=last_name.asc,first_name.asc')
      : await api.rest('contact_messages?select=*&order=created_at.desc&limit=100');
    if (tab !== selectedTab || !root.offsetParent) return;
    if (selectedTab === 'students' || selectedTab === 'accounts') { students = result; studentsLoadedAt = Date.now(); }
    else { messages = result; messagesLoadedAt = Date.now(); }
    render();
  }
  function render() {
    if (!root.classList.contains('hidden')) document.querySelectorAll('.nav[data-view="teaching"], .nav[data-view="quotes"], .nav[data-view="careers"], .nav[data-view="access"]').forEach(node => node.classList.toggle('active', node.dataset.view === (tab === 'quotes' || tab === 'careers' ? tab : ACCESS_TABS.includes(tab) ? 'access' : 'teaching')));
    // Les onglets TP / Devis / CV ne sont plus répétés ici : le menu « Atelier » du haut y mène déjà.
    root.innerHTML = pageHeading(`<div class="teach-row teach-class-inline"><label for="teachClass">Classe</label><select id="teachClass"><option value="">Choisir une classe</option>${classes.map(c => `<option value="${c.id}" ${c.id === classId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>`) + `
      ${ACCESS_TABS.includes(tab) ? `<div class="teach-tabs" role="tablist">${[['students','Demandes à traiter'],['accounts','Comptes élèves'],['messages','Messages'],['cleanup','Nettoyage']].map(([key,label]) => `<button type="button" data-teach-tab="${key}" class="${tab === key ? 'active' : ''}${key === 'students' && pendingRequests().length ? ' acces-onglet-alerte' : ''}">${label}${key === 'students' ? ` (${pendingRequests().length})` : ''}</button>`).join('')}</div>` : ''}
      <div id="teachBody"></div><p id="teachStatus" class="teach-status" role="status"></p>`;
    root.querySelector('#teachClass').onchange = e => { classId = e.target.value; requestClassId = classId; selectedChapterId = ''; selectedItemId = ''; selectedTpId = ''; editing = null; loadClass().catch(err => status(err.message, true)); };
    root.querySelectorAll('[data-teach-tab]').forEach(button => button.onclick = () => {
      const nextTab=button.dataset.teachTab;
      if(nextTab!==tab){
        if(nextTab==='tp')selectedTpId='';
      }
      tab = nextTab; selectedItemId = ''; editing = null; render();
      if ((tab === 'students' || tab === 'accounts') && Date.now()-studentsLoadedAt>=15000) refreshAuxiliary(tab).catch(err => status(err.message, true));
      if (tab === 'messages' && Date.now()-messagesLoadedAt>=15000) refreshAuxiliary(tab).catch(err => status(err.message, true));
      if (tab === 'tp' && (tpLoadedClassId!==classId || Date.now()-tpLoadedAt>=15000)) loadClass().catch(err => status(err.message, true));
    });
    setAccessBadge(pendingRequests().length);
    if (tab === 'cleanup') renderCleanup();
    else if (tab === 'students') renderStudents();
    else if (tab === 'accounts') renderAccounts();
    else if (tab === 'messages') renderMessages();
    else if (tab === 'quotes') renderLazy('devis', () => window.MelecDevis.renderTeacher(root.querySelector('#teachBody'), {classId, classes, status}));
    else if (tab === 'careers') renderLazy('outils', () => window.MelecOutils.renderTeacher(root.querySelector('#teachBody'), {classId, classes, status}));
    else if (tab === 'tp') renderTp();
    else { tab = 'tp'; renderTp(); }
  }
  // Devis élèves et CV et lettres : leur code n'est téléchargé qu'à la première ouverture.
  function renderLazy(name, draw) {
    const ready = name === 'devis' ? window.MelecDevis : window.MelecOutils;
    if (ready || typeof window.melecLoad !== 'function') { draw(); return; }
    const wanted = tab;
    const body = root.querySelector('#teachBody');
    if (body) body.innerHTML = '<p class="teach-help">Chargement…</p>';
    window.melecLoad(name).then(() => { if (tab === wanted) draw(); }, err => status(err.message, true));
  }
  function tpIsActive(assignment) {
    if (assignment.validated_at) return false;
    const end = assignment.reactivated_at
      ? Date.parse(assignment.reactivated_until || '') || 0
      : assignment.started_at ? Date.parse(assignment.started_at) + 210 * 60000 : 0;
    return end > Date.now();
  }
  function renderTp() {
    const body = root.querySelector('#teachBody');
    if (inlineCleanup) { inlineCleanup(); inlineCleanup = null; }
    if (!classId) { body.innerHTML = '<div class="teach-card">Choisissez une classe pour gérer ses TP.</div>'; return; }
    const tps = items.filter(item => item.kind === 'tp');
    if (selectedTpId && selectedTpId !== 'all' && !tps.some(item => item.id === selectedTpId)) selectedTpId = '';
    const displayed = selectedTpId === 'all' ? tps : selectedTpId ? tps.filter(item => item.id === selectedTpId) : [];
    const selectedClassName = classes.find(candidate => candidate.id === classId)?.name || '';
    const validCount = classStudents.filter(s => s.approved_at && !s.blocked_at).length;
    const otherPending = pendingRequests().length - pendingStudents.length;
    const accountLine = pendingStudents.length
      ? `<div class="acces-bandeau" role="status"><p><strong>${pendingStudents.length} demande(s) d’accès en attente pour ${esc(selectedClassName)}</strong> : ces élèves ne peuvent pas recevoir de TP tant que leur accès n’est pas validé.</p><button type="button" id="openStudentAccess">Traiter les demandes</button></div>`
      : `<p class="teach-help teach-account-line">${esc(selectedClassName)} : ${validCount} élève(s) validé(s), aucune demande en attente.${otherPending ? ` <button type="button" id="openStudentAccess" class="subtle">${otherPending} demande(s) d’autres classes</button>` : ''}</p>`;
    const accountNotice = '';
    body.innerHTML = `<div class="teach-card teach-content-manager"><h2>TP de la classe</h2><p class="teach-help">Ajoutez un TP PDF, choisissez-le dans la liste, puis cochez les élèves : chaque case est enregistrée aussitôt.</p>${accountLine}<div class="teach-row"><button type="button" id="createTp">＋ Ajouter un TP</button><label for="tpFilter">Afficher<select id="tpFilter"><option value="">Choisir un TP à afficher…</option><option value="all" ${selectedTpId === 'all' ? 'selected' : ''}>Tous les TP (${tps.length})</option>${tps.map(item => `<option value="${item.id}" ${item.id === selectedTpId ? 'selected' : ''}>${esc(item.title)}</option>`).join('')}</select></label></div></div>
      ${accountNotice}${displayed.map(item => { const assignments = tpAssignments.filter(row => row.tp_id === item.id); return `<article class="teach-card teach-tp-card" data-tp="${item.id}"><div class="teach-section-heading"><div><h3>${esc(item.title)}</h3><span class="teach-meta">${assignments.length} élève(s) associé(s)</span>${item.published ? '' : '<span class="acces-tp-masque">Masqué : les élèves associés ne le voient pas. Cliquez sur « Publier ».</span>'}</div><div class="teach-row"><button type="button" data-preview-tp="${item.id}" class="subtle">Voir</button><button type="button" data-edit-tp="${item.id}" class="subtle">Modifier</button><button type="button" data-publish-tp="${item.id}" class="subtle">${item.published ? 'Masquer' : 'Publier'}</button><button type="button" data-delete-tp="${item.id}" class="warn">Supprimer</button></div></div><details open><summary>Élèves associés et temps</summary><div class="teach-row teach-tp-tools"><button type="button" class="subtle" data-check-all="${item.id}">Tout cocher</button><button type="button" class="subtle" data-uncheck-all="${item.id}">Tout décocher</button><span class="teach-help" data-tp-save-state="${item.id}">Cochez un élève : le TP lui est envoyé automatiquement.</span></div><div class="teach-tp-students">${classStudents.map(student => { const assignment = assignments.find(row => row.student_id === student.user_id); const active = assignment && tpIsActive(assignment); const locked = assignment?.started_at && !active; return `<div class="teach-tp-student"><label><input type="checkbox" data-tp-student="${student.user_id}" ${assignment ? 'checked' : ''}><span>${esc(student.last_name)} ${esc(student.first_name)}</span>${student.blocked_at || !student.approved_at ? '<span class="acces-tp-bloque">accès non validé : ne voit pas ses TP</span>' : ''}</label><div class="teach-tp-time">${assignment ? active ? 'En cours' : locked ? 'Terminé / verrouillé' : 'Non commencé' : 'Non associé'}${locked ? `<select data-extend-time="${assignment.id}" aria-label="Prolongation"><option value="30">30 min</option><option value="60">1 h</option><option value="90">1 h 30</option><option value="120">2 h</option><option value="180">3 h</option></select><button type="button" data-extend="${assignment.id}">Réactiver</button>` : ''}</div></div>`; }).join('') || '<p>Aucun compte élève rattaché à cette classe.</p>'}</div></details></article>`; }).join('') || `<div class="teach-card">${tps.length ? 'Choisissez un TP à afficher.' : 'Aucun TP pour cette classe. Cliquez sur « Ajouter un TP ».'}</div>`}<div id="teachEditor"></div>`;
    for (const assignment of tpAssignments) {
      const reactivate = body.querySelector(`[data-extend="${assignment.id}"]`);
      const card = body.querySelector(`[data-tp="${assignment.tp_id}"]`);
      const time = card?.querySelector(`[data-tp-student="${assignment.student_id}"]`)?.closest('.teach-tp-student')?.querySelector('.teach-tp-time');
      if (!time || !assignment.started_at) continue;
      if (assignment.validated_at && time.firstChild?.nodeType === Node.TEXT_NODE) {
        time.firstChild.textContent = 'Validé · TP terminé';
        time.querySelector(`[data-extend-time="${assignment.id}"]`)?.remove();
        reactivate?.remove();
        continue;
      }
      if (!reactivate) continue;
      const validate = document.createElement('button');
      validate.type='button'; validate.className='subtle'; validate.dataset.validateTp=assignment.id;
      validate.textContent='Valider';
      const actions = document.createElement('span'); actions.className='teach-tp-final-actions';
      reactivate.replaceWith(actions); actions.append(reactivate,validate);
    }
    body.querySelectorAll('.teach-tp-card').forEach(card => {
      const details = document.createElement('details');
      const summary = document.createElement('summary'); summary.textContent = 'Réponses des élèves · PDF complété'; details.append(summary);
      const list = document.createElement('div'); list.className = 'teach-tp-students teach-tp-response-list'; details.append(list); card.append(details);
      details.addEventListener('toggle', async () => {
        if (!details.open) return;
        list.textContent = 'Chargement des réponses…';
        try {
          const [rows,assets] = await Promise.all([
            api.rest('tp_document_responses?tp_id=eq.' + encodeURIComponent(card.dataset.tp) + '&select=student_id,asset_id,answers,updated_at&order=updated_at.desc'),
            api.rest('learning_assets?item_id=eq.' + encodeURIComponent(card.dataset.tp) + '&select=id,object_path,file_name,mime_type,asset_role')
          ]);
          if (!details.open) return;
          list.replaceChildren();
          for (const row of rows) {
            const asset = assets.find(candidate => candidate.id === row.asset_id && (candidate.asset_role || 'main') === 'main');
            if (!asset) continue;
            const student = students.find(candidate => candidate.user_id === row.student_id);
            const line = document.createElement('div'); line.className = 'teach-tp-student teach-tp-response-row';
            const label = document.createElement('span'); label.className='teach-tp-response-label'; label.textContent = `${student?.last_name || 'Élève'} ${student?.first_name || row.student_id} · ${asset.file_name} · ${new Date(row.updated_at).toLocaleString('fr-FR')}`;
            const button = document.createElement('button'); button.type='button'; button.textContent='Télécharger le PDF complété';
            const progress = document.createElement('span'); progress.className='teach-help'; progress.setAttribute('role','status');
            button.onclick = async () => {
              button.disabled = true;
              try {
                const blob = await api.download(asset.object_path);
                const name = `${student?.last_name || row.student_id}-${student?.first_name || ''}-${asset.file_name.replace(/\.pdf$/i,'')}-complete.pdf`;
                await MelecTpResponseExport.download(blob,row.answers?.entries || [],name,text => { progress.textContent=text; });
              } catch (error) { progress.textContent = 'Export impossible : ' + error.message; }
              finally { button.disabled = false; }
            };
            const remove = document.createElement('button'); remove.type='button'; remove.className='warn'; remove.textContent='Supprimer cette réponse';
            remove.setAttribute('aria-label',`Supprimer définitivement les réponses de ${student?.first_name || ''} ${student?.last_name || row.student_id} pour ${asset.file_name}`);
            remove.onclick = async () => {
              const typed = window.prompt(`Suppression définitive des réponses de ${student?.first_name || ''} ${student?.last_name || row.student_id} pour « ${asset.file_name} ». Le PDF original et les réponses des autres élèves seront conservés. Téléchargez le PDF complété avant de continuer si vous voulez en garder une copie.\n\nTapez SUPPRIMER pour confirmer :`);
              if (typed !== 'SUPPRIMER') return;
              remove.disabled = true; button.disabled = true; progress.textContent='Suppression en cours…';
              try {
                const path = 'tp_document_responses?student_id=eq.' + encodeURIComponent(row.student_id)
                  + '&tp_id=eq.' + encodeURIComponent(card.dataset.tp)
                  + '&asset_id=eq.' + encodeURIComponent(row.asset_id) + '&select=student_id,asset_id';
                const deleted = await api.rest(path,{method:'DELETE',headers:{Prefer:'return=representation'}});
                if (!Array.isArray(deleted) || deleted.length !== 1) throw new Error('Suppression non confirmée par la base. Vérifiez la règle SQL.');
                line.remove();
                if (!list.children.length) list.textContent='Aucune réponse enregistrée pour ce TP.';
                await reloadFresh();
                status('Réponse supprimée définitivement de la base.');
              } catch (error) {
                progress.textContent='Suppression impossible : ' + error.message;
                remove.disabled = false; button.disabled = false;
              }
            };
            const actions = document.createElement('div'); actions.className='teach-tp-response-actions'; actions.append(button,remove);
            line.append(label,actions,progress); list.append(line);
          }
          if (!list.children.length) list.textContent='Aucune réponse enregistrée pour ce TP.';
        } catch (error) { list.textContent='Réponses indisponibles : ' + error.message; }
      });
    });
    const accessButton = body.querySelector('#openStudentAccess');
    if (accessButton) accessButton.onclick = () => window.show('access');
    body.querySelector('#tpFilter').onchange = event => { selectedTpId = event.target.value; renderTp(); };
    body.querySelector('#createTp').onclick = async () => {
      try {
        let chapter = chapters.find(candidate => candidate.title === 'TP en atelier');
        if (!chapter) {
          const created = await api.rest('learning_chapters?select=*', {method:'POST',headers:{'Content-Type':'application/json',Prefer:'return=representation'},body:JSON.stringify({class_id:classId,title:'TP en atelier',published:true})});
          chapter = created[0]; chapters.push(chapter);
        } else if (!chapter.published) await api.rest('learning_chapters?id=eq.' + chapter.id,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({published:true})});
        editItem(null,chapter.id);
      } catch (error) { status(error.message,true); }
    };
    body.querySelectorAll('[data-preview-tp]').forEach(button => button.onclick = () => previewItem(items.find(item => item.id === button.dataset.previewTp)));
    body.querySelectorAll('[data-inline-tp]').forEach(button => button.onclick = () => toggleInlineTp(button));
    body.querySelectorAll('[data-edit-tp]').forEach(button => button.onclick = () => editItem(button.dataset.editTp));
    body.querySelectorAll('[data-publish-tp]').forEach(button => button.onclick = async () => {
      const item = items.find(candidate => candidate.id === button.dataset.publishTp);
      if (!item) return;
      try {
        if (!item.published) {
          const chapter = chapters.find(candidate => candidate.id === item.chapter_id);
          if (chapter && !chapter.published) await api.rest('learning_chapters?id=eq.' + encodeURIComponent(chapter.id),{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({published:true})});
        }
        await api.rest('learning_items?id=eq.' + encodeURIComponent(item.id),{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({published:!item.published})});
        await loadClass(); status(item.published ? 'TP masqué.' : 'TP publié pour les élèves associés.');
      } catch (error) { status(error.message,true); }
    });
    body.querySelectorAll('[data-delete-tp]').forEach(button => button.onclick = () => deleteItem(button.dataset.deleteTp));
    // Enregistrement automatique : une seconde après le dernier clic, sans bouton à chercher en bas de liste.
    body.querySelectorAll('.teach-tp-card').forEach(card => {
      const tpId = card.dataset.tp;
      const boxes = () => [...card.querySelectorAll('[data-tp-student]')];
      if (autoDesired[tpId]) boxes().forEach(box => { box.checked = autoDesired[tpId].has(box.dataset.tpStudent); });
      const schedule = () => {
        autoDesired[tpId] = new Set(boxes().filter(box => box.checked).map(box => box.dataset.tpStudent));
        const state = card.querySelector(`[data-tp-save-state="${tpId}"]`);
        if (state) state.textContent = 'Enregistrement…';
        clearTimeout(autoSaveTimers[tpId]);
        autoSaveTimers[tpId] = setTimeout(() => saveTpAssignments(tpId), 1000);
      };
      boxes().forEach(box => box.addEventListener('change', schedule));
      card.querySelector('[data-check-all]')?.addEventListener('click', () => { boxes().forEach(box => { box.checked = true; }); schedule(); });
      card.querySelector('[data-uncheck-all]')?.addEventListener('click', () => { boxes().forEach(box => { box.checked = false; }); schedule(); });
    });
    body.querySelectorAll('[data-extend]').forEach(button => button.onclick = () => extendTp(button.dataset.extend));
    body.querySelectorAll('[data-validate-tp]').forEach(button => button.onclick = () => validateTp(button.dataset.validateTp));
  }
  async function validateTp(id) {
    const assignment = tpAssignments.find(row => row.id === id);
    if (!assignment || !assignment.started_at || tpIsActive(assignment) || assignment.validated_at)
      return status('Le TP doit être expiré et non validé pour être validé.',true);
    const student = students.find(row => row.user_id === assignment.student_id);
    if (!confirm(`Valider définitivement le TP de ${student?.first_name || ''} ${student?.last_name || 'cet élève'} ? Aucune réactivation ne sera possible ensuite.`)) return;
    try {
      const changed = await api.rest('tp_assignments?id=eq.' + encodeURIComponent(id) + '&validated_at=is.null&select=id,validated_at',{
        method:'PATCH',headers:{'Content-Type':'application/json',Prefer:'return=representation'},
        body:JSON.stringify({validated_at:new Date().toISOString()})
      });
      if (!Array.isArray(changed) || changed.length !== 1 || !changed[0].validated_at)
        throw new Error('Validation non confirmée. Vérifiez l’installation du SQL et actualisez.');
      await loadClass(); status('TP validé définitivement. Aucune réactivation n’est possible.');
    } catch (error) { status(error.message,true); }
  }
  async function saveTpAssignments(tpId) {
    // Un seul envoi à la fois par TP : le suivant attend la fin du précédent.
    if (tpSaving[tpId]) { clearTimeout(autoSaveTimers[tpId]); autoSaveTimers[tpId] = setTimeout(() => saveTpAssignments(tpId), 800); return; }
    tpSaving[tpId] = true;
    try { await saveTpAssignmentsNow(tpId); } finally { tpSaving[tpId] = false; }
  }
  async function saveTpAssignmentsNow(tpId) {
    const card = root.querySelector(`[data-tp="${tpId}"]`);
    // Choix mémorisé à chaque clic : un rafraîchissement de la page pendant l'envoi ne le perd pas.
    const wanted = autoDesired[tpId];
    const selected = wanted || new Set([...(card?.querySelectorAll('[data-tp-student]:checked') || [])].map(input => input.dataset.tpStudent));
    const existing = tpAssignments.filter(row => row.tp_id === tpId);
    const removed = existing.filter(row => !selected.has(row.student_id));
    if (removed.some(row => row.started_at) && !confirm('Retirer un élève qui a déjà ouvert ce TP supprimera son accès et son chronomètre. Continuer ?')) { delete autoDesired[tpId]; renderTp(); return; }
    const saveState = card?.querySelector(`[data-tp-save-state="${tpId}"]`);
    if (!removed.length && [...selected].every(id => existing.some(row => row.student_id === id))) { if (autoDesired[tpId] === wanted) delete autoDesired[tpId]; if (saveState) saveState.textContent = 'Enregistré.'; return; }
    status('Envoi aux élèves…');
    try {
      const newRows = [...selected].filter(id => !existing.some(row => row.student_id === id)).map(student_id => ({tp_id:tpId,student_id}));
      const item = items.find(candidate => candidate.id === tpId);
      const chapter = item && chapters.find(candidate => candidate.id === item.chapter_id);
      const json = {'Content-Type':'application/json'};
      // Le TP est publié AVANT d'être attribué : l'élève ne voit jamais une attribution sans document.
      // Écritures indépendantes lancées en parallèle plutôt qu'une par une.
      if (selected.size && item && !item.published) await Promise.all([
        chapter && !chapter.published ? api.rest('learning_chapters?id=eq.' + encodeURIComponent(chapter.id),{method:'PATCH',headers:json,body:JSON.stringify({published:true})}) : null,
        api.rest('learning_items?id=eq.' + encodeURIComponent(tpId),{method:'PATCH',headers:json,body:JSON.stringify({published:true})})
      ]);
      await Promise.all([
        newRows.length ? api.rest('tp_assignments',{method:'POST',headers:json,body:JSON.stringify(newRows)}) : null,
        removed.length ? api.rest('tp_assignments?id=in.(' + removed.map(row => encodeURIComponent(row.id)).join(',') + ')',{method:'DELETE'}) : null
      ]);
      const done = selected.size ? 'Enregistré : ' + selected.size + ' élève(s) associé(s). Ils voient le TP dans la minute.' : 'Enregistré : aucun élève associé.';
      status(done);
      if (autoDesired[tpId] === wanted) delete autoDesired[tpId];
      await (removed.length ? reloadFresh() : loadClass()); status(done);
    } catch (error) { status('Association non enregistrée : ' + error.message,true); if (saveState?.isConnected) saveState.textContent = 'Échec de l’enregistrement : ' + error.message; }
  }
  async function extendTp(id) {
    const assignment = tpAssignments.find(row => row.id === id);
    const select = root.querySelector(`[data-extend-time="${id}"]`);
    if (!assignment || !select || tpIsActive(assignment) || assignment.validated_at)
      return status(assignment?.validated_at ? 'Ce TP est validé : aucune réactivation n’est possible.' : 'Ce TP est encore actif.',true);
    const minutes = Number(select.value);
    if (!Number.isInteger(minutes) || minutes < 30 || minutes > 180) return status('Choisissez une prolongation de 30 minutes à 3 heures.',true);
    try {
      await api.rest('tp_assignments?id=eq.' + encodeURIComponent(id),{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({extension_minutes:minutes})});
      await loadClass(); status('TP réactivé pour cet élève pendant ' + minutes + ' minute(s).');
    } catch (error) { status(error.message,true); }
  }
  function renderContent() {
    const body = root.querySelector('#teachBody');
    if (!classId) { body.innerHTML = '<div class="teach-card">Ajoutez ou choisissez une classe pour commencer.</div>'; return; }
    const contentChapters = chapters.filter(candidate => candidate.title.trim().toLocaleLowerCase('fr') !== 'tp en atelier');
    if (!contentChapters.some(chapter => chapter.id === selectedChapterId)) { selectedChapterId = ''; selectedItemId = ''; }
    const chapter = contentChapters.find(candidate => candidate.id === selectedChapterId);
    const relatedItems = chapter ? items.filter(item => item.chapter_id === chapter.id && item.kind === tab) : [];
    if (!relatedItems.some(item => item.id === selectedItemId)) selectedItemId = '';
    const selectedItem = relatedItems.find(item => item.id === selectedItemId);
    body.innerHTML = `<div class="teach-card teach-content-manager"><h2>${esc(kindNames[tab])} de la classe</h2>
      <div class="teach-manager-fields"><label for="chapterSelect">Chapitre<select id="chapterSelect"><option value="">Choisir un chapitre…</option>${contentChapters.map(candidate => `<option value="${candidate.id}" ${candidate.id === selectedChapterId ? 'selected' : ''}>${esc(candidate.title)}</option>`).join('')}</select></label>
      <div class="teach-create-chapter"><label for="chapterTitle">Créer un chapitre<input id="chapterTitle" maxlength="180" placeholder="Ex. Symboles architecturaux"></label><button type="button" id="addChapter">Créer</button></div></div></div>
      ${chapter ? `<div class="teach-card teach-chapter-detail"><div class="teach-section-heading"><div><h3>${esc(chapter.title)}</h3></div><div class="teach-row"><button type="button" id="publishChapter" class="subtle">${chapter.published ? 'Masquer aux élèves' : 'Publier le chapitre'}</button><button type="button" id="deleteChapter" class="warn">Supprimer le chapitre</button></div></div>
      <details class="teach-rename"><summary>Modifier le nom du chapitre</summary><div class="teach-row"><label for="chapterRename">Nouveau nom</label><input id="chapterRename" maxlength="180" value="${esc(chapter.title)}"><button type="button" id="renameChapter">Enregistrer le nom</button></div></details>
      <div class="teach-manager-fields"><label for="lessonSelect">${tab === 'course' ? 'Leçons du chapitre' : tab === 'td' ? 'TD du chapitre' : 'TP du chapitre'}<select id="lessonSelect"><option value="">Choisir ${tab === 'course' ? 'une leçon' : tab === 'td' ? 'un TD' : 'un TP'}…</option>${relatedItems.map(item => `<option value="${item.id}" ${item.id === selectedItemId ? 'selected' : ''}>${esc(item.title)}</option>`).join('')}</select></label><button type="button" id="addItem">Ajouter ${tab === 'course' ? 'une leçon' : tab === 'td' ? 'un TD' : 'un TP'}</button></div>
      </div>` : ''}
      ${selectedItem ? `<div class="teach-card teach-item-detail"><div><h3>${esc(selectedItem.title)}</h3></div><div class="teach-row"><button type="button" id="previewSelectedItem" class="subtle">Voir le contenu</button><button type="button" id="editSelectedItem" class="subtle">Modifier</button><button type="button" id="publishSelectedItem" class="subtle">${selectedItem.published ? 'Masquer' : 'Publier et voir le PDF'}</button><button type="button" id="deleteSelectedItem" class="warn">Supprimer</button></div></div>` : ''}<div id="teachEditor"></div>`;
    body.querySelector('#addChapter').onclick = async () => {
      const title = body.querySelector('#chapterTitle').value.trim(); if (!title) return status('Saisissez le nom du chapitre.', true);
      if (title.toLocaleLowerCase('fr') === 'tp en atelier') return status('Ce nom est réservé à la rubrique Travaux pratiques.', true);
      const existing = contentChapters.find(candidate => candidate.title.trim().toLocaleLowerCase('fr') === title.toLocaleLowerCase('fr'));
      if (existing) { selectedChapterId = existing.id; selectedItemId = ''; renderContent(); return status('Ce chapitre existe déjà. Il est maintenant sélectionné.'); }
      try { const created = await api.rest('learning_chapters?select=id', {method:'POST', headers:{'Content-Type':'application/json',Prefer:'return=representation'}, body:JSON.stringify({class_id:classId,title,position:chapters.length})}); selectedChapterId = created[0].id; selectedItemId = ''; await loadClass(); status('Chapitre créé. Vous pouvez y ajouter plusieurs contenus.'); }
      catch (error) { status(error.message, true); }
    };
    body.querySelector('#chapterSelect').onchange = event => { selectedChapterId = event.target.value; selectedItemId = ''; renderContent(); };
    if (!chapter) return;
    body.querySelector('#publishChapter').onclick = () => update('learning_chapters', chapter.id, {published: !chapter.published});
    body.querySelector('#deleteChapter').onclick = () => deleteChapter(chapter.id);
    body.querySelector('#renameChapter').onclick = () => renameChapter(chapter.id);
    body.querySelector('#addItem').onclick = () => { selectedItemId = ''; editItem(null, chapter.id); };
    body.querySelector('#lessonSelect').onchange = event => { selectedItemId = event.target.value; renderContent(); };
    if (selectedItem) {
      body.querySelector('#previewSelectedItem').onclick = () => previewItem(selectedItem);
      body.querySelector('#editSelectedItem').onclick = () => editItem(selectedItem.id);
      body.querySelector('#publishSelectedItem').onclick = async () => {
        try {
          await api.rest('learning_items?id=eq.' + encodeURIComponent(selectedItem.id), {method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({published: !selectedItem.published})});
          await loadClass();
          if (!selectedItem.published) {
            await previewItem({...selectedItem,published:true});
            status('Contenu publié. Aperçu ouvert.');
          }
          else status('Contenu masqué aux élèves.');
        } catch (error) { status(error.message, true); }
      };
      body.querySelector('#deleteSelectedItem').onclick = () => deleteItem(selectedItem.id);
    }
  }
  async function renameChapter(id) {
    const chapter = chapters.find(candidate => candidate.id === id);
    const title = root.querySelector('#chapterRename')?.value.trim();
    if (!chapter || !title) return status('Saisissez un nom de chapitre.', true);
    if (chapters.some(candidate => candidate.id !== id && candidate.title.trim().toLocaleLowerCase('fr') === title.toLocaleLowerCase('fr'))) {
      return status('Un autre chapitre porte déjà ce nom.', true);
    }
    try {
      const changed = await api.rest('learning_chapters?id=eq.' + encodeURIComponent(id) + '&class_id=eq.' + encodeURIComponent(classId) + '&select=id', {
        method: 'PATCH', headers: {'Content-Type':'application/json', Prefer:'return=representation'}, body: JSON.stringify({title})
      });
      if (!Array.isArray(changed) || changed.length !== 1) throw new Error('La modification du chapitre n’a pas été confirmée.');
      await loadClass(); status('Nom du chapitre modifié.');
    } catch (error) { status(error.message, true); }
  }
  async function deleteChapter(id) {
    const chapter = chapters.find(candidate => candidate.id === id);
    if (!chapter || selectedChapterId !== id) return status('Chapitre introuvable. Actualisez la page.', true);
    const chapterItems = items.filter(item => item.chapter_id === id);
    let assets = [];
    try {
      for (let index = 0; index < chapterItems.length; index += 50) {
        const ids = chapterItems.slice(index, index + 50).map(item => item.id).join(',');
        const batch = await api.rest('learning_assets?item_id=in.(' + ids + ')&select=object_path');
        assets.push(...batch);
      }
    } catch (error) { return status('Impossible de vérifier les fichiers liés : ' + error.message, true); }
    const courseCount = chapterItems.filter(item => item.kind === 'course').length;
    const tdCount = chapterItems.filter(item => item.kind === 'td').length;
    const tpCount = chapterItems.filter(item => item.kind === 'tp').length;
    const message = `Supprimer définitivement le chapitre « ${chapter.title} » ?\n\nCela supprimera aussi ${courseCount} leçon(s), ${tdCount} TD, ${tpCount} TP et ${assets.length} fichier(s) joint(s). Cette opération est irréversible.`;
    if (!confirm(message)) return;
    try {
      const deleted = await api.rest('learning_chapters?id=eq.' + encodeURIComponent(id) + '&class_id=eq.' + encodeURIComponent(classId) + '&select=id', {
        method: 'DELETE', headers: {Prefer:'return=representation'}
      });
      if (!Array.isArray(deleted) || deleted.length !== 1) throw new Error('La suppression du chapitre n’a pas été confirmée par la base.');
      selectedChapterId = ''; selectedItemId = '';
      activeItem = null; editing = null; blocks = []; draftAssets = []; originalAssets = [];
      await reloadFresh();
      const paths = assets.map(asset => asset.object_path).filter(Boolean);
      if (paths.length) {
        try { await api.removeFiles(paths); }
        catch (error) { return status('Chapitre et contenus supprimés, mais le nettoyage des fichiers a échoué : ' + error.message, true); }
      }
      status('Chapitre et contenus associés supprimés.');
    } catch (error) { status(error.message, true); }
  }
  async function deleteItem(id) {
    const item = items.find(candidate => candidate.id === id && candidate.kind === tab);
    if (!item) return status('Contenu introuvable. Actualisez la page.', true);
    const linkedCount = item.kind === 'course' ? items.filter(candidate => candidate.kind === 'td' && candidate.linked_course_id === id).length : 0;
    const warning = linkedCount ? `\n${linkedCount} TD lié(s) seront conservés, mais leur liaison avec ce cours sera retirée.` : '';
    if (!confirm(`Supprimer définitivement « ${item.title} » et ses fichiers joints ?${warning}`)) return;
    try {
      const assets = await api.rest('learning_assets?item_id=eq.' + encodeURIComponent(id) + '&select=object_path');
      const deleted = await api.rest('learning_items?id=eq.' + encodeURIComponent(id) + '&kind=eq.' + encodeURIComponent(item.kind) + '&select=id', {
        method: 'DELETE', headers: { Prefer: 'return=representation' }
      });
      if (!Array.isArray(deleted) || deleted.length !== 1) throw new Error('La suppression n’a pas été confirmée par la base.');
      if (activeItem === id) { activeItem = null; editing = null; blocks = []; draftAssets = []; originalAssets = []; }
      if (selectedItemId === id) selectedItemId = '';
      await reloadFresh();
      const paths = assets.map(asset => asset.object_path).filter(Boolean);
      if (paths.length) {
        try { await api.removeFiles(paths); }
        catch (error) { return status('Contenu supprimé, mais le nettoyage des fichiers a échoué : ' + error.message, true); }
      }
      status('Contenu et fichiers joints supprimés.');
    } catch (error) { status(error.message, true); }
  }
  async function update(table, id, fields) {
    try { await api.rest(table + '?' + (table === 'student_profiles' ? 'user_id' : 'id') + '=eq.' + id, {method:'PATCH', headers:{'Content-Type':'application/json'}, body:JSON.stringify(fields)}); await loadClass(); status('Modification enregistrée.'); }
    catch (error) { status(error.message, true); }
  }
  async function editItem(id, chapterId) {
    editing = id ? items.find(i => i.id === id) : null;
    if (id && (!editing || editing.kind !== tab)) return status('Contenu introuvable. Actualisez la page.', true);
    if (id) {
      try {
        const full = await api.rest('learning_items?id=eq.' + encodeURIComponent(id) + '&select=blocks');
        if (!full.length) return status('Contenu introuvable. Actualisez la page.', true);
        editing = { ...editing, blocks: full[0].blocks || [] };
      } catch (error) { return status('Impossible de charger le contenu : ' + error.message, true); }
    }
    activeItem = editing?.id || null;
    blocks = structuredClone(editing?.blocks || []); draftAssets = []; draftRoles = [];
    try {
      originalAssets = id ? await api.rest('learning_assets?item_id=eq.' + encodeURIComponent(id) + '&select=id,object_path,file_name,mime_type,asset_role') : [];
    } catch (error) { return status('Impossible de charger les fichiers joints : ' + error.message, true); }
    const host = root.querySelector('#teachEditor');
    const courseOptions = items.filter(i => i.kind === 'course' && i.chapter_id === (editing?.chapter_id || chapterId));
    host.innerHTML = `<div class="teach-card teach-editor"><h2>${editing ? 'Modifier' : 'Créer'} : ${esc(kindNames[tab])}</h2><label>Titre <input id="itemTitle" maxlength="180" value="${esc(editing?.title || '')}" required></label>${tab === 'td' ? `<label>Cours lié <select id="linkedCourse"><option value="">Aucun</option>${courseOptions.map(i => `<option value="${i.id}" ${editing?.linked_course_id === i.id ? 'selected' : ''}>${esc(i.title)}</option>`).join('')}</select></label>` : ''}<div id="blockList"></div><div class="teach-row">${tab !== 'tp' ? '<button type="button" id="addText" class="subtle">＋ Texte / tableau</button><button type="button" id="addVideo" class="subtle">＋ Vidéo</button>' : ''}<button type="button" id="addFile" class="subtle">＋ ${tab === 'tp' ? 'PDF du TP' : 'Image ou document'}</button><input id="itemFile" type="file" accept="${tab === 'tp' ? '.pdf' : 'image/*,.pdf,.doc,.docx'}" hidden>${tab === 'tp' ? '<button type="button" id="addTechnical" class="subtle">＋ Dossier technique PDF</button><input id="technicalFile" type="file" accept=".pdf" hidden>' : ''}</div><div class="teach-row"><button type="button" id="previewDraft" class="subtle">Aperçu</button><button type="button" id="saveItem">Enregistrer</button><button type="button" id="cancelItem" class="subtle">Annuler</button></div><p class="teach-help">${tab === 'tp' ? 'Chaque PDF ajouté reste lié uniquement à ce TP.' : 'Publiez ensuite le chapitre et le contenu pour les rendre accessibles aux élèves.'}</p></div>`;
    if (tab !== 'tp') {
      const tip = document.createElement('p'); tip.className='teach-help';
      tip.textContent='Sélectionnez d’abord le texte, puis cliquez sur une couleur, une taille ou un autre outil de la palette.';
      host.querySelector('#blockList').before(tip);
    }
    host.querySelector('#cancelItem').onclick = () => host.replaceChildren();
    // Le formulaire est placé sous la liste des TP : on l'amène à l'écran (revue du 10/12/2026).
    host.scrollIntoView({ behavior: 'smooth', block: 'start' });
    host.querySelector('#itemTitle')?.focus({ preventScroll: true });
    host.querySelector('#saveItem').onclick = () => saveItem(editing?.chapter_id || chapterId);
    host.querySelector('#previewDraft').onclick = () => previewItem(null, true);
    host.querySelector('#addText')?.addEventListener('click', () => { captureBlocks(); blocks.push({type:'html',html:'<p>Votre texte…</p>'}); renderBlocks(); });
    host.querySelector('#addVideo')?.addEventListener('click', () => { captureBlocks(); blocks.push({type:'video',url:''}); renderBlocks(); });
    host.querySelector('#addFile').onclick = () => host.querySelector('#itemFile').click();
    host.querySelector('#itemFile').onchange = e => { const file = e.target.files[0]; if (file) { captureBlocks(); draftAssets.push(file); draftRoles.push('main'); blocks.push({type:'pending',index:draftAssets.length-1}); renderBlocks(); e.target.value=''; } };
    host.querySelector('#addTechnical')?.addEventListener('click', () => host.querySelector('#technicalFile').click());
    if (host.querySelector('#technicalFile')) host.querySelector('#technicalFile').onchange = e => { const file=e.target.files[0]; if (file) { captureBlocks(); draftAssets.push(file); draftRoles.push('technical'); blocks.push({type:'pending',index:draftAssets.length-1}); renderBlocks(); e.target.value=''; } };
    renderBlocks(); host.scrollIntoView({behavior:'smooth',block:'start'});
  }
  function captureBlocks() {
    root.querySelectorAll('[data-block-index]').forEach(node => {
      const index = Number(node.dataset.blockIndex);
      if (blocks[index]?.type === 'html') blocks[index].html = MelecContent.sanitize(node.querySelector('.teach-editable')?.innerHTML || '');
      if (blocks[index]?.type === 'video') blocks[index].url = node.querySelector('input')?.value || '';
      if (['asset','pending'].includes(blocks[index]?.type) && tab !== 'tp') {
        const title = node.querySelector('[data-asset-title]');
        const comment = node.querySelector('[data-asset-comment]');
        blocks[index].title = (title?.textContent || '').trim().slice(0,180);
        blocks[index].comment = (comment?.textContent || '').trim().slice(0,500);
        blocks[index].titleHtml = blocks[index].title ? MelecContent.sanitize(title?.innerHTML || '') : '';
        blocks[index].commentHtml = blocks[index].comment ? MelecContent.sanitize(comment?.innerHTML || '') : '';
        const width = Number(node.querySelector('[data-asset-width]')?.value);
        blocks[index].width = Number.isInteger(width) && width >= 25 && width <= 100 ? width : 100;
      }
    });
  }
  const blockSelections = new WeakMap();
  function rememberSelection() {
    const selection = window.getSelection();
    const anchor = selection?.anchorNode;
    const editable = (anchor?.nodeType === Node.ELEMENT_NODE ? anchor : anchor?.parentElement)?.closest('.teach-editable');
    const block = editable?.closest('[data-block-index]');
    if (block && selection.rangeCount && editable.contains(selection.getRangeAt(0).commonAncestorContainer)) {
      blockSelections.set(block, {editable,range:selection.getRangeAt(0).cloneRange()});
    }
  }
  document.addEventListener('selectionchange', rememberSelection);
  function formatSelection(command, value, control) {
    const block = control.closest('[data-block-index]');
    const saved = block && blockSelections.get(block);
    if (!saved || !saved.editable.isConnected || !block.contains(saved.editable) || !saved.editable.contains(saved.range.commonAncestorContainer)) return;
    const {editable,range} = saved;
    editable.focus();
    const selection = window.getSelection(); selection.removeAllRanges(); selection.addRange(range);
    document.execCommand(command, false, value);
    rememberSelection();
    captureBlocks();
  }
  function editorToolbar() {
    const commands = [['bold','Gras','G'],['italic','Italique','I'],['underline','Souligné','S'],['strikeThrough','Barré','S̶'],['subscript','Indice','x₂'],['superscript','Exposant','x²'],['insertUnorderedList','Puces','• Liste'],['insertOrderedList','Numérotation','1. Liste'],['outdent','Réduire le retrait','⇤'],['indent','Augmenter le retrait','⇥'],['justifyLeft','Aligner à gauche','☷'],['justifyCenter','Centrer','☰'],['justifyRight','Aligner à droite','☷'],['justifyFull','Justifier','▤']];
    const colors = ['#173450','#d12d32','#e47713','#147a45','#1669b3','#7b4bad'];
    const highlights = ['#fff08a','#ffb8bb','#c2f0ce','#bfe6ff','#e5d7ff'];
    return `<div class="teach-editor-toolbar" role="toolbar" aria-label="Mise en forme du texte"><label>Police<select data-format-select="fontName" aria-label="Police"><option value="">Police</option>${['Arial','Aptos','Calibri','Georgia','Times New Roman','Verdana','Tahoma','Trebuchet MS'].map(font => `<option value="${font}">${font}</option>`).join('')}</select></label><label>Taille<select data-format-select="fontSize" aria-label="Taille"><option value="">Taille</option>${[['1','10'],['2','12'],['3','14'],['4','16'],['5','18'],['6','24'],['7','32']].map(([value,label]) => `<option value="${value}">${label} pt</option>`).join('')}</select></label>${commands.map(([command,label,symbol]) => `<button type="button" data-format="${command}" title="${label}" aria-label="${label}">${symbol}</button>`).join('')}<div class="teach-color-group"><span>Texte</span>${colors.map(color => `<button type="button" class="teach-swatch" data-swatch="foreColor" data-value="${color}" style="--swatch:${color}" title="Texte ${color}" aria-label="Texte ${color}"></button>`).join('')}<input type="color" data-color="foreColor" value="#173450" aria-label="Autre couleur du texte"></div><div class="teach-color-group"><span>Surlignage</span>${highlights.map(color => `<button type="button" class="teach-swatch" data-swatch="hiliteColor" data-value="${color}" style="--swatch:${color}" title="Surlignage ${color}" aria-label="Surlignage ${color}"></button>`).join('')}<input type="color" data-color="hiliteColor" value="#fff08a" aria-label="Autre couleur de surlignage"></div><button type="button" data-table="1" title="Insérer un tableau">▦ Tableau</button></div>`;
  }
  function renderBlocks() {
    const list = root.querySelector('#blockList'); if (!list) return;
    const assetOptions = block => tab === 'tp' ? '' : `<div class="teach-asset-options"><p class="teach-help">Sélectionnez du texte dans le titre ou le commentaire, puis utilisez la palette.</p>${editorToolbar()}<div class="teach-asset-field"><label>Titre personnalisé (facultatif)</label><div data-asset-title class="teach-editable teach-asset-input" contenteditable="true" role="textbox" aria-label="Titre personnalisé" data-placeholder="Aucun titre affiché par défaut">${MelecContent.sanitize(block.titleHtml || esc(block.title || ''))}</div></div><div class="teach-asset-field"><label>Commentaire (facultatif)</label><div data-asset-comment class="teach-editable teach-asset-input teach-asset-comment" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Commentaire" data-placeholder="Commentaire sous le document">${MelecContent.sanitize(block.commentHtml || esc(block.comment || ''))}</div></div>${(block.type === 'pending' ? draftAssets[block.index]?.type : originalAssets.find(asset => asset.id === block.assetId)?.mime_type || '').startsWith('image/') ? `<div class="teach-asset-field"><label>Largeur de l’image : <output>${Number(block.width) || 100} %</output><input data-asset-width type="range" min="25" max="100" step="5" value="${Number(block.width) || 100}"></label></div>` : ''}</div>`;
    list.innerHTML = blocks.map((block,index) => `<div class="teach-block" data-block-index="${index}"><div class="teach-block-actions"><button type="button" data-up="${index}" class="subtle" aria-label="Monter">↑</button><button type="button" data-down="${index}" class="subtle" aria-label="Descendre">↓</button><button type="button" data-remove="${index}" class="warn">Retirer</button></div>${block.type === 'html' ? `${editorToolbar()}<div class="teach-editable" contenteditable="true" role="textbox" aria-label="Contenu du cours">${MelecContent.sanitize(block.html)}</div>` : block.type === 'video' ? `<label>Adresse YouTube ou Vimeo <input type="url" value="${esc(block.url)}" placeholder="https://..."></label>` : `<span>${tab === 'tp' ? (block.type === 'pending' ? draftRoles[block.index] : originalAssets.find(asset => asset.id === block.assetId)?.asset_role) === 'technical' ? 'Dossier technique · ' : 'Document du TP · ' : ''}${block.type === 'pending' ? esc(draftAssets[block.index]?.name || 'Fichier') : esc(originalAssets.find(asset => asset.id === block.assetId)?.file_name || 'Document joint')}</span>${assetOptions(block)}`}</div>`).join('');
    list.querySelectorAll('[data-asset-width]').forEach(input => input.oninput = () => { input.closest('label').querySelector('output').textContent = input.value + ' %'; });
    list.querySelectorAll('[data-up],[data-down],[data-remove]').forEach(btn => btn.onclick = () => { captureBlocks(); const n = Number(btn.dataset.up ?? btn.dataset.down ?? btn.dataset.remove); if (btn.dataset.remove != null) blocks.splice(n,1); else { const m = btn.dataset.up != null ? n-1 : n+1; if (m >= 0 && m < blocks.length) [blocks[n],blocks[m]] = [blocks[m],blocks[n]]; } renderBlocks(); });
    list.querySelectorAll('.teach-editable').forEach(editable => { editable.addEventListener('keyup',rememberSelection); editable.addEventListener('pointerup',rememberSelection); editable.addEventListener('touchend',rememberSelection); });
    list.querySelectorAll('[data-format]').forEach(btn => { btn.onmousedown = event => event.preventDefault(); btn.onclick = () => formatSelection(btn.dataset.format, undefined, btn); });
    list.querySelectorAll('[data-format-select]').forEach(select => select.onchange = () => { if (select.value) formatSelection(select.dataset.formatSelect, select.value, select); select.value = ''; });
    list.querySelectorAll('[data-color]').forEach(input => input.oninput = () => formatSelection(input.dataset.color, input.value, input));
    list.querySelectorAll('[data-swatch]').forEach(button => { button.onmousedown = event => event.preventDefault(); button.onclick = () => formatSelection(button.dataset.swatch,button.dataset.value,button); });
    list.querySelectorAll('[data-table]').forEach(btn => { btn.onmousedown = event => event.preventDefault(); btn.onclick = () => formatSelection('insertHTML', '<table><tbody><tr><td>Cellule 1</td><td>Cellule 2</td></tr><tr><td>Cellule 3</td><td>Cellule 4</td></tr></tbody></table><p></p>',btn); });
  }
  // Aperçu intégré : les PDF du TP s'affichent directement sous son titre, dans la même
  // visionneuse que les élèves (un document à la fois pour rester léger).
  async function toggleInlineTp(button) {
    const card = button.closest('.teach-tp-card');
    const wasOpen = Boolean(card?.querySelector('.teach-tp-inline'));
    if (inlineCleanup) { inlineCleanup(); inlineCleanup = null; }
    if (!card || wasOpen) return;
    const box = document.createElement('div'); box.className = 'teach-tp-inline';
    const choices = document.createElement('div'); choices.className = 'teach-row';
    const note = document.createElement('p'); note.className = 'teach-help'; note.setAttribute('role','status'); note.textContent = 'Chargement des documents…';
    const mount = document.createElement('div'); mount.className = 'teach-pdf-reader';
    box.append(choices,note,mount);
    card.querySelector('.teach-section-heading').after(box);
    let closed = false, reader = null, epoch = 0;
    button.textContent = 'Fermer l’aperçu'; button.setAttribute('aria-expanded','true');
    inlineCleanup = () => {
      closed = true; epoch++; reader?.(); reader = null; box.remove();
      if (button.isConnected) { button.textContent = 'Aperçu'; button.setAttribute('aria-expanded','false'); }
    };
    try {
      const assets = (await api.rest('learning_assets?item_id=eq.' + encodeURIComponent(card.dataset.tp) + '&select=id,object_path,file_name,mime_type,asset_role'))
        .filter(asset => asset.mime_type === 'application/pdf' || /\.pdf$/i.test(asset.file_name || ''))
        .sort((a,b) => (a.asset_role === 'technical') - (b.asset_role === 'technical'));
      if (closed) return;
      if (!assets.length) { note.textContent = 'Aucun PDF dans ce TP.'; return; }
      const show = async (asset, choice) => {
        const current = ++epoch;
        reader?.(); reader = null;
        choices.querySelectorAll('button').forEach(other => other.setAttribute('aria-pressed', String(other === choice)));
        note.textContent = 'Chargement… ' + asset.file_name;
        try {
          const blob = await api.download(asset.object_path, {retryTransient:true, onProgress:(received,total) => {
            if (total && current === epoch) note.textContent = 'Chargement… ' + Math.min(99, Math.floor(received * 100 / total)) + ' % · ' + asset.file_name;
          }});
          if (closed || current !== epoch) return;
          const cleanup = await MelecStudentPdf.render(blob, mount);
          if (closed || current !== epoch) { cleanup(); return; }
          reader = cleanup;
          note.textContent = (asset.asset_role === 'technical' ? 'Dossier technique' : 'Travaux pratiques') + ' · ' + asset.file_name;
        } catch (error) { if (current === epoch) note.textContent = 'PDF inaccessible : ' + error.message; }
      };
      assets.forEach((asset, index) => {
        const choice = document.createElement('button'); choice.type = 'button'; choice.className = 'subtle';
        choice.textContent = (asset.asset_role === 'technical' ? 'Dossier technique · ' : 'TP · ') + asset.file_name;
        choice.onclick = () => show(asset, choice);
        choices.append(choice);
        if (!index) show(asset, choice);
      });
    } catch (error) { if (!closed) note.textContent = 'Aperçu impossible : ' + error.message; }
  }

  async function previewItem(item, draft = false) {
    const epoch = ++previewEpoch;
    if (previewCleanup) { previewCleanup(); previewCleanup = null; }
    document.querySelector('#teachPreview')?.remove();
    const title = draft ? root.querySelector('#itemTitle')?.value.trim() || 'Sans titre' : item.title;
    let previewBlocks = draft ? (captureBlocks(), structuredClone(blocks)) : (await api.rest('learning_items?id=eq.' + encodeURIComponent(item.id) + '&select=blocks'))[0]?.blocks || [];
    let assets = draft ? [...originalAssets] : await api.rest('learning_assets?item_id=eq.' + encodeURIComponent(item.id) + '&select=id,object_path,file_name,mime_type,asset_role');
    if (epoch !== previewEpoch || root.classList.contains('hidden')) return;
    if (draft) previewBlocks = previewBlocks.map(block => {
      if (block.type !== 'pending') return block;
      const file = draftAssets[block.index];
      if (!file) return null;
      const id = 'draft-' + block.index;
      assets.push({id,file_name:file.name,mime_type:file.type || 'application/octet-stream',local_blob:file});
      return {type:'asset',assetId:id,title:block.title || '',titleHtml:block.titleHtml || '',comment:block.comment || '',commentHtml:block.commentHtml || '',width:block.width || 100};
    }).filter(Boolean);
    const assetMap = new Map(assets.map(asset => [asset.id,asset]));
    const isPdf = asset => asset && (asset.mime_type === 'application/pdf' || /\.pdf$/i.test(asset.file_name || ''));
    const pdfAssets = previewBlocks.filter(block => block.type === 'asset' && isPdf(assetMap.get(block.assetId))).map(block => ({asset:assetMap.get(block.assetId),block}));
    // Un PDF rattaché au contenu mais absent de sa liste de blocs (enregistrement interrompu…)
    // reste visible dans l'aperçu au lieu d'une page vide.
    const listed = new Set(pdfAssets.map(entry => entry.asset.id));
    assets.filter(asset => isPdf(asset) && !listed.has(asset.id)).forEach(asset => pdfAssets.push({asset,block:{title:asset.file_name}}));
    const otherBlocks = previewBlocks.filter(block => !(block.type === 'asset' && isPdf(assetMap.get(block.assetId))));
    const hasPrintable = otherBlocks.some(block => (block.type === 'html' && /[^\s\u00a0]/.test(String(block.html || '').replace(/<[^>]*>/g, '').replace(/&nbsp;|&#160;/gi, ''))) || block.type === 'table' ||
      (block.type === 'asset' && String(assetMap.get(block.assetId)?.mime_type || '').startsWith('image/')));
    const pane = document.createElement('section'); pane.id = 'teachPreview'; pane.className = 'teach-preview';
    pane.innerHTML = `<div class="teach-preview-actions"><strong>Aperçu · ${esc(kindNames[tab])} · ${esc(title)}</strong>${hasPrintable ? '<button type="button" id="printLesson">Imprimer le contenu</button>' : ''}<button type="button" id="closePreview">Fermer</button></div>${hasPrintable ? `<header><p>BAC PRO MELEC · ${esc(classes.find(entry => entry.id === classId)?.name || '')}</p><h1>${esc(title)}</h1></header>` : ''}<div class="teach-preview-content${pdfAssets.length ? ' teach-preview-with-pdf' : ''}"></div>`;
    document.body.append(pane);
    const pdfUrls = [], pdfReaders = new Map();
    const close = () => { previewEpoch++; if (previewCleanup) { previewCleanup(); previewCleanup = null; } pane.remove(); document.body.classList.remove('print-lesson'); };
    pane.querySelector('#closePreview').onclick = close;
    if (hasPrintable) pane.querySelector('#printLesson').onclick = async () => {
      await Promise.all([...pane.querySelectorAll('img')].map(image => image.decode?.().catch(() => {}) || Promise.resolve()));
      document.body.classList.add('print-lesson'); window.print();
    };
    try {
      const renderCleanup = await MelecContent.render(otherBlocks, pane.querySelector('.teach-preview-content'), assets);
      if (epoch !== previewEpoch || !pane.isConnected) { renderCleanup(); pane.remove(); return; }
      previewCleanup = () => { renderCleanup(); pdfReaders.forEach(cleanup => cleanup()); pdfReaders.clear(); pdfUrls.forEach(url => URL.revokeObjectURL(url)); };
      if (!pdfAssets.length && !otherBlocks.length) { const empty = document.createElement('p'); empty.className = 'teach-help'; empty.textContent = 'Aucun document à afficher pour ce contenu.'; pane.querySelector('.teach-preview-content').append(empty); }
      if (pdfAssets.length) {
        const section = document.createElement('section'); section.className = 'teach-pdf-attachments';
        let firstOpen = null;
        for (const {asset,block} of pdfAssets) {
          const card = document.createElement('article'); card.className = 'teach-pdf-card';
          if (block.titleHtml || block.title) { const name = document.createElement('div'); name.innerHTML = MelecContent.sanitize(block.titleHtml || esc(block.title)); card.append(name); }
          if (block.commentHtml || block.comment) { const comment = document.createElement('div'); comment.innerHTML = MelecContent.sanitize(block.commentHtml || esc(block.comment)); card.append(comment); }
          const actions = document.createElement('div'); actions.className = 'teach-row';
          const button = document.createElement('button'); button.type = 'button'; button.textContent = 'Afficher le PDF'; actions.append(button);
          card.append(actions); section.append(card);
          const showPdf = async () => {
            const existingFrame = card.querySelector('.teach-pdf-frame, .teach-pdf-reader');
            if (existingFrame) {
              pdfReaders.get(card)?.(); pdfReaders.delete(card);
              existingFrame.remove(); actions.querySelector('.teach-pdf-open')?.remove();
              button.textContent = 'Afficher le PDF'; button.setAttribute('aria-expanded','false');
              return;
            }
            button.disabled = true; button.textContent = 'Chargement…';
            try {
              const blob = asset.local_blob || await api.download(asset.object_path);
              if (epoch !== previewEpoch || !pane.isConnected) return;
              // Même visionneuse que les élèves : page entière, double page, plein écran, sans enregistrement ni impression.
              const mount = document.createElement('div'); mount.className='teach-pdf-reader'; card.append(mount);
              try { pdfReaders.set(card,await MelecStudentPdf.render(blob,mount)); }
              catch (error) { mount.remove(); throw error; }
              button.textContent = 'Réduire le PDF'; button.setAttribute('aria-expanded','true');
            } catch (error) { button.textContent = 'Réessayer'; status('PDF inaccessible : ' + error.message,true); }
            finally { button.disabled = false; }
          };
          button.onclick = showPdf;
          if (!firstOpen) firstOpen = showPdf;
        }
        pane.querySelector('.teach-preview-content').append(section);
        if (!hasPrintable && firstOpen) await firstOpen();
      }
    }
    catch (error) { close(); status('Aperçu impossible : ' + error.message, true); return; }
    pane.scrollIntoView({behavior:'smooth',block:'start'});
    return {hasPrintable,pdfCount:pdfAssets.length};
  }
  window.addEventListener('afterprint', () => document.body.classList.remove('print-lesson'));
  async function saveItem(chapterId) {
    const host = root.querySelector('#teachEditor'), title = host.querySelector('#itemTitle').value.trim();
    if (!title) return status('Saisissez un titre.', true);
    captureBlocks();
    if (tab === 'tp' && !blocks.some(block => block.type === 'pending' ? draftRoles[block.index] === 'main' : originalAssets.some(asset => asset.id === block.assetId && asset.asset_role === 'main'))) return status('Ajoutez au moins un PDF du TP.',true);
    if (blocks.some(b => b.type === 'video' && b.url && !MelecContent.videoUrl(b.url))) return status('Lien vidéo accepté : YouTube ou Vimeo en HTTPS.', true);
    const button = host.querySelector('#saveItem'); button.disabled = true;
    try {
      const payload = {chapter_id:chapterId,kind:tab,title,linked_course_id:tab === 'td' ? host.querySelector('#linkedCourse').value || null : null,blocks:blocks.filter(b => b.type !== 'pending'),updated_at:new Date().toISOString()};
      const keptAssetIds = new Set(payload.blocks.filter(block => block.type === 'asset').map(block => block.assetId));
      const removedAssets = originalAssets.filter(asset => !keptAssetIds.has(asset.id));
      let id = activeItem;
      if (id) await api.rest('learning_items?id=eq.' + id, {method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
      else { const created = await api.rest('learning_items?select=id', {method:'POST',headers:{'Content-Type':'application/json',Prefer:'return=representation'},body:JSON.stringify(payload)}); id = created[0].id; }
      const pendingBlocks = blocks.filter(b => b.type === 'pending');
      for (const block of pendingBlocks) {
        let file = draftAssets[block.index]; if (!file) continue;
        // PDF compressés automatiquement avant l'envoi : images allégées, texte et zones à remplir intacts.
        if (window.MelecPdfCompress) { file = await window.MelecPdfCompress.compress(file, message => status(message)); draftAssets[block.index] = file; }
        if (file.size > 20 * 1024 * 1024) throw new Error('« ' + file.name + ' » reste trop volumineux après compression (20 Mo maximum). Scindez le dossier en plusieurs PDF.');
        const path = id + '/' + crypto.randomUUID() + '-' + file.name.replace(/[^a-zA-Z0-9._-]/g,'_');
        await api.upload(path,file);
        const asset = await api.rest('learning_assets?select=id', {method:'POST',headers:{'Content-Type':'application/json',Prefer:'return=representation'},body:JSON.stringify({item_id:id,object_path:path,file_name:file.name,mime_type:file.type || 'application/octet-stream',asset_role:draftRoles[block.index] || 'main'})});
        payload.blocks.push({type:'asset',assetId:asset[0].id,title:block.title || '',titleHtml:block.titleHtml || '',comment:block.comment || '',commentHtml:block.commentHtml || '',width:block.width || 100});
      }
      if (pendingBlocks.length) await api.rest('learning_items?id=eq.' + id, {method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({blocks:payload.blocks})});
      for (const asset of removedAssets) {
        await api.rest('learning_assets?id=eq.' + encodeURIComponent(asset.id), {method:'DELETE'});
      }
      let cleanupError = null;
      if (removedAssets.length) {
        try { await api.removeFiles(removedAssets.map(asset => asset.object_path)); }
        catch (error) { cleanupError = error; }
      }
      const wasPublished = Boolean(editing?.published);
      selectedChapterId = chapterId;
      selectedItemId = id;
      activeItem = null; editing = null; originalAssets = [];
      await loadClass();
      status(cleanupError ? 'Contenu modifié, mais le nettoyage d’anciens fichiers a échoué : ' + cleanupError.message : wasPublished ? 'Contenu modifié.' : 'Contenu enregistré.', !!cleanupError);
    } catch (error) { status(error.message, true); button.disabled = false; }
  }
  // Codes d'inscription : un code par élève du registre de la classe, sans compte validé.
  // Seule l'empreinte est enregistrée ; les codes sont affichés une seule fois, pour l'impression.
  const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  function newSignupCode() {
    const bytes = crypto.getRandomValues(new Uint8Array(12));
    const chars = Array.from(bytes, b => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
    return chars.slice(0, 4) + '-' + chars.slice(4, 8) + '-' + chars.slice(8);
  }
  async function signupCodeHash(code) {
    const clean = String(code).toUpperCase().replace(/[^A-Z0-9]/g, '');
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(clean));
    return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
  }
  function renderSignupCodes(body, selected) {
    const card = body.querySelector('.teach-card');
    if (!card || !selected) return;
    const linked = new Set(students.filter(s => s.approved_at && s.roster_student_id).map(s => String(s.roster_student_id)));
    const roster = (state?.students || []).filter(entry => !entry._archived && normalized(entry.className) === normalized(selected.name) && !linked.has(String(entry.id)))
      .sort((a, b) => String(a.name).localeCompare(String(b.name), 'fr'));
    const box = document.createElement('div');
    box.className = 'teach-row teach-signup-codes';
    box.innerHTML = `<button type="button" id="printSignupCodes" class="subtle" ${roster.length ? '' : 'disabled'}>Codes d’inscription (${roster.length})</button><span class="teach-help">Un code par élève de ${esc(selected.name)} encore sans compte. Les codes déjà imprimés sont remplacés.</span>`;
    card.querySelector('h2').after(box);
    box.querySelector('#printSignupCodes').onclick = async () => {
      if (!confirm(`Créer un nouveau code d’inscription pour ${roster.length} élève(s) de ${selected.name} ?\n\nLes codes imprimés auparavant pour ces élèves ne fonctionneront plus.`)) return;
      const sheet = window.open('', '_blank');
      if (!sheet) return status('Autorisez l’ouverture de fenêtres pour imprimer les codes.', true);
      sheet.document.write('<p style="font-family:system-ui">Préparation des codes…</p>');
      try {
        const rows = roster.map(entry => ({ entry, code: newSignupCode() }));
        const payload = await Promise.all(rows.map(async row => ({ id: String(row.entry.id), hash: await signupCodeHash(row.code) })));
        const saved = await api.rest('rpc/melec_codes_inscription', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ codes: payload }) });
        if (saved !== rows.length) throw new Error('Codes enregistrés : ' + saved + ' sur ' + rows.length + '.');
        const site = location.origin + location.pathname.replace(/[^/]*$/, 'eleve.html');
        sheet.document.open();
        sheet.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Codes d’inscription ${esc(selected.name)}</title><style>body{font-family:system-ui,sans-serif;margin:16mm;color:#111}h1{font-size:18px;margin:0 0 4px}p{margin:0 0 12px;font-size:13px}.grille{display:grid;grid-template-columns:1fr 1fr;gap:8px}.fiche{border:1px dashed #777;padding:10px 12px;break-inside:avoid}.fiche strong{display:block;font-size:14px}.fiche small{display:block;color:#444;font-size:12px;margin-top:4px}.code{font:700 18px ui-monospace,Consolas,monospace;letter-spacing:.12em;margin-top:6px}@media print{button{display:none}}</style></head><body><button onclick="print()">Imprimer</button><h1>Codes d’inscription · ${esc(selected.name)}</h1><p>À découper et remettre à chaque élève. Inscription sur ${esc(site)} (onglet « Inscription »). Code personnel, à usage unique.</p><div class="grille">${rows.map(row => `<div class="fiche"><strong>${esc(row.entry.name)}</strong><small>Classe ${esc(selected.name)}</small><div class="code">${esc(row.code)}</div><small>Ne pas donner ce code à un camarade.</small></div>`).join('')}</div></body></html>`);
        sheet.document.close();
        status(rows.length + ' code(s) d’inscription créé(s) pour ' + selected.name + '.');
      } catch (error) {
        sheet.close();
        status('Codes non créés : ' + error.message, true);
      }
    };
  }
  // ───────── Accès élèves : un seul parcours ─────────
  // « Demandes à traiter » réunit TOUTES les demandes en attente (reconnues, nom inversé ou mal écrit,
  // inconnues, doublons). Chacune se valide en choisissant l'élève du registre, ou se bloque / se supprime.
  // « Comptes élèves » : codes d'inscription, élèves validés de la classe, comptes bloqués.
  function nameWords(value) {
    return String(value || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
      .split(/[^a-z0-9]+/).filter(Boolean);
  }
  // Même nom quel que soit l'ordre (NOM Prénom ou Prénom NOM) et la séparation (espace, tiret).
  function sameName(a, b) {
    const x = nameWords(a), y = nameWords(b);
    if (x.join('') && x.join('') === y.join('')) return true;
    return x.length > 0 && x.slice().sort().join(' ') === y.slice().sort().join(' ');
  }
  function profileName(s) { return `${s.last_name || ''} ${s.first_name || ''}`.trim(); }
  function linkedRosterIds(exceptUserId = '') {
    return new Set(students.filter(s => s.approved_at && !s.blocked_at && s.user_id !== exceptUserId && s.roster_student_id).map(s => String(s.roster_student_id)));
  }
  // Élèves du registre proposés pour une demande : même nom d'abord, puis noms proches, puis la classe demandée.
  function rosterChoices(profile) {
    const linked = linkedRosterIds(profile.user_id);
    const words = new Set(nameWords(profileName(profile)));
    const roster = (state?.students || []).filter(entry => entry && entry.id != null && !entry._archived);
    const same = [], close = [], sameClass = [];
    for (const entry of roster) {
      if (sameName(entry.name, profileName(profile))) same.push(entry);
      else if (nameWords(entry.name).some(w => w.length > 2 && words.has(w))) close.push(entry);
      else if (normalized(entry.className) === normalized(profile.requested_class)) sameClass.push(entry);
    }
    const byName = (a, b) => String(a.name).localeCompare(String(b.name), 'fr');
    const sameRequested = list => list.sort((a, b) => (normalized(b.className) === normalized(profile.requested_class)) - (normalized(a.className) === normalized(profile.requested_class)) || byName(a, b));
    return { same: sameRequested(same), close: sameRequested(close), sameClass: sameClass.sort(byName), linked };
  }
  function classExists(name) { return classes.some(c => normalized(c.name) === normalized(name)); }
  function requestState(profile) {
    const { same } = rosterChoices(profile);
    const twin = duplicateOf(profile);
    if (twin) return { key: 'twin', label: 'Doublon', text: `Cet élève a déjà un compte validé (${twin.email || 'adresse inconnue'}). Demandez-lui quelle adresse il utilise.`, twin };
    if (same.length === 1 && !classExists(same[0].className)) return { key: 'class', label: 'Classe à créer', text: `La classe ${same[0].className} du registre n’existe pas encore dans l’application : ajoutez-la avant de valider.` };
    if (same.length === 1) return { key: 'ok', label: 'Reconnu dans le registre', text: normalized(same[0].className) === normalized(profile.requested_class) ? `${same[0].name} · ${same[0].className}` : `${same[0].name} · inscrit en ${same[0].className} (classe demandée : ${profile.requested_class || '?'})` };
    if (same.length > 1) return { key: 'check', label: 'Homonymes', text: 'Plusieurs élèves du registre portent ce nom : choisissez le bon.' };
    return { key: 'check', label: 'À vérifier', text: 'Nom introuvable tel quel dans le registre (faute de frappe, nom incomplet ou élève absent). Choisissez l’élève dans la liste, ou bloquez la demande.' };
  }
  function pendingRequests() { return students.filter(s => !s.approved_at && !s.blocked_at); }
  function requestCard(s) {
    const info = requestState(s);
    const { same, close, sameClass, linked } = rosterChoices(s);
    const preselect = String(info.twin?.roster_student_id || (same.length === 1 ? same[0].id : ''));
    const opt = entry => `<option value="${esc(entry.id)}"${String(entry.id) === preselect ? ' selected' : ''}${linked.has(String(entry.id)) ? ' data-linked="1"' : ''}>${esc(entry.name)} · ${esc(entry.className)}${linked.has(String(entry.id)) ? ' (déjà un compte)' : ''}</option>`;
    const groups = [['Même nom', same], ['Noms proches', close], [`Autres élèves de ${s.requested_class || 'la classe demandée'}`, sameClass]]
      .filter(([, list]) => list.length).map(([label, list]) => `<optgroup label="${esc(label)}">${list.map(opt).join('')}</optgroup>`).join('');
    const when = d => d ? new Date(d).toLocaleDateString('fr-FR') : '?';
    return `<article class="acces-demande" data-state="${info.key}" data-request="${esc(s.user_id)}">
      <div class="acces-demande-qui"><strong>${esc(profileName(s))}</strong><small>${esc(s.email || '')}</small><small>Classe demandée : ${esc(s.requested_class || '?')} · demande du ${when(s.created_at)}</small></div>
      <p class="acces-etat"><span class="acces-pastille">${esc(info.label)}</span> ${esc(info.text)}</p>
      <label class="acces-choix">Élève du registre<select data-roster-student="${esc(s.user_id)}"><option value="">Choisir l’élève…</option>${groups}</select></label>
      <div class="acces-actions"><button type="button" data-approve="${esc(s.user_id)}" class="acces-valider">${info.twin ? 'Garder ce nouveau compte' : 'Valider l’accès'}</button><button type="button" data-resend-confirmation="${esc(s.user_id)}" class="subtle">Renvoyer le courriel</button><button type="button" data-block="${esc(s.user_id)}" class="subtle">Bloquer</button><button type="button" data-delete-account="${esc(s.user_id)}" class="warn">Supprimer</button></div>
    </article>`;
  }
  async function approveRequest(userId, rosterId, button) {
    const profile = students.find(s => s.user_id === userId);
    if (!profile) return;
    if (!rosterId) return status('Choisissez l’élève du registre avant de valider.', true);
    const entry = (state?.students || []).find(e => String(e.id) === String(rosterId));
    if (!entry) return status('Élève introuvable dans le registre.', true);
    if (!classExists(entry.className)) return status(`Ajoutez d’abord la classe ${entry.className} à l’application.`, true);
    const twin = duplicateOf(profile);
    const other = students.find(s => s.user_id !== userId && s.approved_at && !s.blocked_at && String(s.roster_student_id) === String(rosterId));
    const differs = !sameName(entry.name, profileName(profile));
    const lines = [`Donner l’accès à ${profileName(profile)} (${profile.email}) ?`, `Élève du registre : ${entry.name} · ${entry.className}.`];
    if (differs) lines.push('', `Le nom saisi par l’élève est différent de celui du registre. Validez seulement si vous êtes sûr que c’est bien lui.`);
    if (other) lines.push('', `${entry.name} a déjà un compte validé (${other.email}). Ce compte perdra son accès ; les évaluations sont conservées.`);
    if (!confirm(lines.join('\n'))) return;
    button.disabled = true;
    try {
      const previous = other || twin;
      if (previous) await api.invoke('melec-access', { action: 'revoke', studentId: previous.user_id });
      try { await api.invoke('melec-access', { action: 'approve', studentId: userId, rosterId: String(rosterId), confirmIdentity: differs }); }
      catch (error) {
        if (previous) await api.invoke('melec-access', { action: 'approve', studentId: previous.user_id, rosterId: String(previous.roster_student_id || rosterId) }).catch(() => {});
        throw error;
      }
      await reloadFresh();
      status(`${profileName(profile)} est validé(e) dans ${entry.className}. Cochez-le maintenant dans « TP en atelier » pour lui attribuer un TP.`);
    } catch (error) {
      status(/non concordante/i.test(error.message) ? 'Le serveur refuse ce rattachement (nom différent du registre). La mise à jour du serveur est nécessaire : prévenez l’administrateur du site.' : error.message, true);
      button.disabled = false;
    }
  }
  function bindAccountButtons(body) {
    body.querySelectorAll('[data-approve]').forEach(btn => btn.onclick = () => approveRequest(btn.dataset.approve, body.querySelector(`[data-roster-student="${btn.dataset.approve}"]`)?.value, btn));
    body.querySelectorAll('[data-block]').forEach(btn => btn.onclick = async () => { if (!confirm('Bloquer cette demande ? L’élève ne pourra pas se connecter. Vous pourrez la retrouver dans « Comptes élèves ».')) return; btn.disabled = true; try { await api.invoke('melec-access', { action: 'block', studentId: btn.dataset.block }); await reloadFresh(); status('Demande bloquée.'); } catch (error) { status(error.message, true); btn.disabled = false; } });
    body.querySelectorAll('[data-unlock]').forEach(btn => btn.onclick = async () => { if (!confirm('Débloquer cet élève ?')) return; btn.disabled = true; try { await api.invoke('melec-access', { action: 'unlock', studentId: btn.dataset.unlock }); await reloadFresh(); status('Compte débloqué : l’élève peut se reconnecter. S’il a oublié son mot de passe, utilisez « Renvoyer le courriel ».'); } catch (error) { status(error.message, true); btn.disabled = false; } });
    body.querySelectorAll('[data-revoke]').forEach(btn => btn.onclick = async () => { if (!confirm('Retirer immédiatement l’accès de cet élève ? Ses évaluations et ses TP sont conservés.')) return; btn.disabled = true; try { await api.invoke('melec-access', { action: 'revoke', studentId: btn.dataset.revoke }); await reloadFresh(); status('Accès retiré.'); } catch (error) { status(error.message, true); btn.disabled = false; } });
    body.querySelectorAll('[data-resend-confirmation]').forEach(btn => btn.onclick = async () => {
      if (!confirm('Envoyer un courriel à l’adresse affichée ?\n\nÉlève déjà confirmé : lien pour choisir un nouveau mot de passe, puis connexion directe (son accès reste validé).\nAdresse non confirmée : nouveau courriel de confirmation.')) return;
      btn.disabled = true;
      try { const result = await api.invoke('melec-access', { action: 'resend_confirmation', studentId: btn.dataset.resendConfirmation }); status(result.message || 'Courriel envoyé.'); }
      catch (error) { status(error.message, true); }
      finally { btn.disabled = false; }
    });
    body.querySelectorAll('[data-delete-account]').forEach(btn => btn.onclick = async () => {
      if (!confirm('Supprimer ce compte de connexion ? L’élève du registre et ses évaluations restent conservés. La suppression est refusée si des travaux TP dépendent du compte (retirez alors l’accès).')) return;
      btn.disabled = true;
      try {
        const profile = students.find(s => s.user_id === btn.dataset.deleteAccount);
        const unknown = profile && !profile.approved_at && !rosterChoices(profile).same.length;
        await api.invoke('melec-access', { action: unknown ? 'delete_unknown' : 'delete_account', studentId: btn.dataset.deleteAccount });
        await reloadFresh(); status('Compte supprimé ; élève du registre et évaluations conservés.');
      } catch (error) { status(error.message, true); btn.disabled = false; }
    });
  }
  function renderStudents() {
    const body = root.querySelector('#teachBody');
    const pending = pendingRequests();
    const selected = classes.find(c => c.id === classId);
    // La classe choisie en haut passe en premier ; les autres demandes restent visibles en dessous.
    const order = s => selected && (normalized(s.requested_class) === normalized(selected.name) || rosterChoices(s).same.some(e => normalized(e.className) === normalized(selected.name))) ? 0 : 1;
    const list = pending.slice().sort((a, b) => order(a) - order(b) || profileName(a).localeCompare(profileName(b), 'fr'));
    body.innerHTML = `<div class="teach-card acces-carte"><h2>Demandes à traiter (${pending.length})</h2>
      <p class="teach-help">Toutes les demandes en attente sont ici, quelle que soit la classe. Pour chacune : vérifiez l’élève proposé (ou choisissez-le), puis « Valider l’accès ». L’élève validé apparaît aussitôt dans « TP en atelier » pour recevoir ses TP. Un élève qui a saisi son code d’inscription est validé tout seul et n’apparaît pas ici.</p>
      <div class="acces-demandes">${list.map(requestCard).join('') || '<p class="acces-vide">Aucune demande en attente. Tout est à jour.</p>'}</div></div>`;
    bindAccountButtons(body);
  }
  function renderAccounts() {
    const body = root.querySelector('#teachBody');
    const selected = classes.find(c => c.id === classId);
    const approved = students.filter(s => s.approved_at && !s.blocked_at && (!selected || s.class_id === selected.id)).sort((a, b) => profileName(a).localeCompare(profileName(b), 'fr'));
    const blocked = students.filter(s => s.blocked_at).sort((a, b) => profileName(a).localeCompare(profileName(b), 'fr'));
    const className = id => classes.find(c => c.id === id)?.name || '';
    const row = (s, actions) => `<div class="acces-compte"><div class="acces-demande-qui"><strong>${esc(profileName(s))}</strong><small>${esc(s.email || '')}${!selected && s.class_id ? ' · ' + esc(className(s.class_id)) : ''}${s.access_until ? ' · accès jusqu’au ' + esc(new Date(s.access_until).toLocaleString('fr-FR')) : ''}</small></div><div class="acces-actions">${actions}</div></div>`;
    body.innerHTML = `<div class="teach-card acces-carte"><h2>Comptes élèves${selected ? ' · ' + esc(selected.name) : ''}</h2>
      ${selected ? '' : '<p class="teach-help">Choisissez une classe en haut de la page pour imprimer ses codes d’inscription. Sans classe choisie, tous les élèves validés sont listés.</p>'}
      <details class="acces-groupe" open><summary>Élèves validés (${approved.length})</summary><div class="acces-liste">${approved.map(s => row(s, `<button type="button" data-unlock="${esc(s.user_id)}" class="subtle">Débloquer</button><button type="button" data-resend-confirmation="${esc(s.user_id)}" class="subtle">Renvoyer le courriel</button><button type="button" data-revoke="${esc(s.user_id)}" class="warn">Retirer l’accès</button>`)).join('') || '<p class="acces-vide">Aucun élève validé dans cette classe.</p>'}</div></details>
      <details class="acces-groupe"${blocked.length ? ' open' : ''}><summary>Demandes bloquées (${blocked.length})</summary><div class="acces-liste">${blocked.map(s => row(s, `<button type="button" data-delete-account="${esc(s.user_id)}" class="warn">Supprimer le compte</button>`)).join('') || '<p class="acces-vide">Aucune demande bloquée.</p>'}</div></details></div>`;
    renderSignupCodes(body, selected);
    bindAccountButtons(body);
  }
  // Nettoyage de fin d'année : TP de la classe, comptes élèves, fichiers sans TP. Tout est définitif.
  async function renderCleanup() {
    const body = root.querySelector('#teachBody');
    const className = classes.find(c => c.id === classId)?.name || '';
    body.innerHTML = `<div class="teach-card teach-cleanup"><h2>Nettoyage de la base</h2>
      <p class="teach-help">Pour garder la base légère en fin d’année ou après une erreur. <strong>Toute suppression est définitive</strong> : téléchargez d’abord les PDF complétés à conserver (Travaux pratiques → réponses des élèves). Les évaluations, notes et le registre des élèves ne sont pas touchés par ces deux étapes : pour tout effacer d’une classe en fin d’année, utilisez la purge complète plus bas.</p>
      <div id="cleanTp"><h3>1. TP ${className ? 'de ' + esc(className) : ''}</h3><p class="teach-help">${classId ? 'Chargement…' : 'Choisissez la classe en haut de la page.'}</p></div>
      <div id="cleanAccounts"><h3>2. Comptes élèves</h3><p class="teach-help">Chargement…</p></div></div>
      <div class="teach-card teach-cleanup purge-classe" id="cleanPurge"></div>`;
    window.MelecPurge?.render(body.querySelector('#cleanPurge'), { className, status,
      after: () => reloadFresh() });
    const typed = what => window.prompt(`${what}\n\nCette suppression est DÉFINITIVE. Tapez SUPPRIMER pour confirmer.`) === 'SUPPRIMER';
    const section = (id, html) => { const node = body.querySelector(id); if (node) node.innerHTML = html; return node; };
    const checkedIds = node => [...node.querySelectorAll('input[data-clean]:checked')].map(input => input.dataset.clean);
    const tools = name => `<div class="teach-row"><button type="button" class="subtle" data-all="${name}">Tout cocher</button><button type="button" class="subtle" data-none="${name}">Tout décocher</button><button type="button" class="warn" data-go="${name}">Supprimer la sélection</button></div>`;
    const wire = (node, run) => {
      node.querySelector('[data-all]')?.addEventListener('click', () => node.querySelectorAll('input[data-clean]').forEach(i => { i.checked = true; }));
      node.querySelector('[data-none]')?.addEventListener('click', () => node.querySelectorAll('input[data-clean]').forEach(i => { i.checked = false; }));
      node.querySelector('[data-go]')?.addEventListener('click', async event => {
        const ids = checkedIds(node);
        if (!ids.length) return status('Cochez au moins un élément.', true);
        event.currentTarget.disabled = true;
        try { await run(ids); } catch (error) { status(error.message, true); }
        if (tab === 'cleanup') renderCleanup();
      });
    };
    // 1. TP de la classe (avec leurs fichiers, attributions et réponses).
    if (classId) {
      try {
        const tps = items.filter(item => item.kind === 'tp');
        const ids = tps.map(item => item.id);
        const [assignments, responses] = ids.length ? await Promise.all([
          api.rest('tp_assignments?tp_id=in.(' + ids.join(',') + ')&select=tp_id'),
          api.rest('tp_document_responses?tp_id=in.(' + ids.join(',') + ')&select=tp_id')
        ]) : [[], []];
        const node = section('#cleanTp', `<h3>1. TP de ${esc(className)}</h3>${tps.length ? `<p class="teach-help">Supprime le TP, son PDF, les élèves associés et leurs réponses.</p>${tools('tp')}<div class="teach-clean-list">${tps.map(item => `<label class="teach-clean-row"><input type="checkbox" data-clean="${item.id}"> <strong>${esc(item.title)}</strong> <span class="teach-help">${assignments.filter(a => a.tp_id === item.id).length} élève(s) · ${responses.filter(r => r.tp_id === item.id).length} réponse(s)</span></label>`).join('')}</div>` : '<p class="teach-help">Aucun TP dans cette classe.</p>'}`);
        if (node && tps.length) wire(node, async selected => {
          const names = tps.filter(item => selected.includes(item.id)).map(item => '« ' + item.title + ' »').join(', ');
          if (!typed(`Supprimer ${selected.length} TP : ${names}, avec leurs PDF, attributions et réponses des élèves ?`)) return;
          let done = 0; const paths = [];
          for (const id of selected) {
            const assets = await api.rest('learning_assets?item_id=eq.' + encodeURIComponent(id) + '&select=object_path');
            const deleted = await api.rest('learning_items?id=eq.' + encodeURIComponent(id) + '&kind=eq.tp&select=id', { method: 'DELETE', headers: { Prefer: 'return=representation' } });
            if (Array.isArray(deleted) && deleted.length === 1) { done++; paths.push(...assets.map(a => a.object_path).filter(Boolean)); }
          }
          if (paths.length) await api.removeFiles(paths);
          await reloadFresh();
          status(`${done} TP supprimé(s) définitivement, avec ${paths.length} fichier(s).`);
        });
      } catch (error) { section('#cleanTp', `<h3>1. TP</h3><p class="teach-help">Liste indisponible : ${esc(error.message)}</p>`); }
    }
    // 2. Comptes élèves : non validés / refusés, et comptes validés de la classe choisie (fin de cursus).
    try {
      if (Date.now() - studentsLoadedAt > 15000) { students = await api.rest('student_profiles?select=*&order=last_name.asc,first_name.asc'); studentsLoadedAt = Date.now(); }
      const unapproved = students.filter(s => !s.approved_at);
      const ofClass = classId ? students.filter(s => s.approved_at && s.class_id === classId) : [];
      const row = s => `<label class="teach-clean-row"><input type="checkbox" data-clean="${s.user_id}"> <strong>${esc(s.last_name || '')} ${esc(s.first_name || '')}</strong> <span class="teach-help">${esc(s.email || '')}${s.blocked_at ? ' · refusé' : s.approved_at ? '' : ' · non validé'}</span></label>`;
      const node = section('#cleanAccounts', `<h3>2. Comptes élèves</h3><p class="teach-help">Supprime le compte de connexion uniquement : l’élève et ses évaluations restent dans le registre. Un compte qui a encore des TP associés est refusé : supprimez d’abord ses TP (étape 1).</p>${unapproved.length || ofClass.length ? `${tools('accounts')}<div class="teach-clean-list">${unapproved.length ? '<p class="teach-help"><strong>Non validés ou refusés</strong></p>' + unapproved.map(row).join('') : ''}${ofClass.length ? `<p class="teach-help"><strong>Validés en ${esc(className)}</strong> (fin de cursus)</p>` + ofClass.map(row).join('') : ''}</div>` : '<p class="teach-help">Aucun compte à nettoyer' + (classId ? '' : ' (choisissez une classe pour voir ses comptes validés)') + '.</p>'}`);
      if (node && (unapproved.length || ofClass.length)) wire(node, async selected => {
        if (!typed(`Supprimer ${selected.length} compte(s) de connexion élève ?`)) return;
        let done = 0; const refused = [];
        for (const studentId of selected) {
          try { await api.invoke('melec-access', { action: 'delete_account', studentId }); done++; }
          catch (error) { const s = students.find(x => x.user_id === studentId); refused.push(`${s?.last_name || ''} ${s?.first_name || ''} (${error.message})`); }
        }
        studentsLoadedAt = 0; students = await api.rest('student_profiles?select=*&order=last_name.asc,first_name.asc'); studentsLoadedAt = Date.now();
        status(`${done} compte(s) supprimé(s).` + (refused.length ? ' Refusés : ' + refused.join(' ; ') : ''), Boolean(refused.length));
      });
    } catch (error) { section('#cleanAccounts', `<h3>2. Comptes élèves</h3><p class="teach-help">Liste indisponible : ${esc(error.message)}</p>`); }
  }
  function renderMessages() {
    root.querySelector('#teachBody').innerHTML = `<div class="teach-card"><h2>Messages du formulaire</h2>${messages.map(m => `<article class="teach-message"><strong>${esc(m.last_name)} ${esc(m.first_name)}</strong> · ${esc(m.class_name)}<small class="teach-meta">${esc(m.email)} · ${esc(new Date(m.created_at).toLocaleString('fr-FR'))}</small><p>${esc(m.comment)}</p></article>`).join('') || '<p>Aucun message.</p>'}</div>`;
  }
  // Pastille sur le menu « Accès élèves » (et sur son groupe) : nombre de demandes en attente.
  function setAccessBadge(count) {
    document.querySelectorAll('.nav[data-view="access"]').forEach(node => {
      let badge = node.querySelector('.acces-compteur');
      const group = node.closest('.nav-group')?.querySelector('.nav-group-btn');
      let groupBadge = group?.querySelector('.acces-compteur');
      if (!count) { badge?.remove(); groupBadge?.remove(); return; }
      if (group && !groupBadge) { groupBadge = document.createElement('b'); groupBadge.className = 'acces-compteur'; group.append(groupBadge); }
      if (groupBadge) { groupBadge.textContent = count; groupBadge.title = count + ' demande(s) d’accès en attente'; }
      if (!badge) { badge = document.createElement('b'); badge.className = 'acces-compteur'; node.append(badge); }
      badge.textContent = count; badge.title = count + ' demande(s) d’accès en attente';
    });
  }
  // Dès l'ouverture de l'espace enseignant : une seule petite requête pour afficher la pastille,
  // sans attendre que l'enseignant ouvre « Accès élèves ».
  setTimeout(async () => {
    if (!sessionKey() || loadedSession) return;
    try {
      const rows = await api.rest('student_profiles?approved_at=is.null&blocked_at=is.null&select=user_id');
      if (!loadedSession && Array.isArray(rows)) setAccessBadge(rows.length);
    } catch { /* pas encore connecté ou Authenticator à valider : la pastille viendra plus tard */ }
  }, 4000);
  window.addEventListener('melec-reset-selection', () => {
    classId = ''; tab = 'tp'; selectedChapterId = ''; selectedItemId = '';
    selectedTpId = ''; requestClassId = ''; editing = null; activeItem = null;
    previewEpoch++;
    if (previewCleanup) { previewCleanup(); previewCleanup = null; }
    document.querySelector('#teachPreview')?.remove();
    if (root.querySelector('#teachClass')) render();
  });
  // Rappel de purge programmée : ouvre « Accès élèves → Nettoyage » sur la classe concernée.
  window.MelecTeaching = {
    async openCleanup(className) {
      tab = 'cleanup'; selectedItemId = ''; editing = null;
      show('access');
      const norm = v => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
      for (let i = 0; i < 40 && !classes.length; i++) await new Promise(r => setTimeout(r, 250));
      const target = classes.find(c => norm(c.name) === norm(className));
      if (target && target.id !== classId) { classId = target.id; requestClassId = classId; selectedChapterId = ''; selectedTpId = ''; await loadClass().catch(err => status(err.message, true)); }
      if (tab === 'cleanup') render();
      setTimeout(() => root.querySelector('#cleanPurge')?.scrollIntoView({ block: 'start' }), 300);
    }
  };
  if (['#teaching', '#access', '#quotes', '#careers'].includes(location.hash)) setTimeout(() => show(location.hash.slice(1)), 0);
})();
