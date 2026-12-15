(function () {
  'use strict';

  const DATA_KEY = 'melec-evaluation-v1';
  const DATA_OWNER_KEY = 'melec-evaluation-owner-v1';
  const REVISION_PREFIX = 'melec-evaluation-revision-v1-';
  const SESSION_KEY = 'melec-cloud-session-v1';
  const ORIGINAL_KEY = 'melec-original-before-cloud-v1';
  const PENDING_PREFIX = 'melec-cloud-pending-v1-';
  const byId = id => document.getElementById(id);
  const gate = byId('cloudGate');
  const gateStatus = byId('cloudGateStatus');
  const retryButton = byId('cloudRetrySession');
  const toolbar = document.querySelector('.cloud-toolbar');
  const syncStatus = byId('cloudSyncStatus');
  let session = null;
  let userId = '';
  let revision = 0;
  let ready = false;
  let sending = false;
  let refreshing = false;
  let conflicted = false;
  let timer = null;
  let serial = 0;
  // Collègue de l'équipe magasin sans compte enseignant : la page n'ouvre que le magasin.
  let teamMode = false;
  // Onglet mis en pause parce que l'espace a été ouvert dans un autre onglet du même navigateur.
  let paused = false;
  const originalSave = save;
  const tabId = Math.random().toString(36).slice(2);
  const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('melec-espace-enseignant') : null;

  function status(message, error) {
    syncStatus.textContent = message;
    syncStatus.classList.toggle('cloud-sync-error', !!error);
  }
  function gateMessage(message, kind) {
    gateStatus.textContent = message;
    gateStatus.className = 'cloud-status' + (kind ? ' ' + kind : '');
  }
  function lock() {
    ready = false;
    document.body.classList.add('cloud-locked');
    gate.hidden = false;
    toolbar.hidden = true;
  }
  function unlock() {
    ready = true;
    gate.hidden = true;
    toolbar.hidden = false;
    document.body.classList.remove('cloud-locked');
    document.documentElement.classList.remove('cloud-resuming');
    retryButton.hidden = true;
    status('Synchronisé');
    // Un seul onglet actif à la fois : les autres onglets de ce compte se mettent en pause.
    if (channel && userId) channel.postMessage({ type: 'actif', userId, tabId });
  }
  // Deux onglets qui modifient chacun leur copie créaient deux versions différentes et bloquaient l'espace :
  // l'onglet le plus ancien se met en pause dès qu'un autre onglet ouvre l'espace.
  function pause() {
    if (paused) return;
    paused = true;
    clearTimeout(timer);
    lock();
    byId('cloudLoginPane').hidden = true;
    byId('cloudImportPane').hidden = true;
    byId('cloudConflict').hidden = true;
    byId('cloudUseHere').hidden = false;
    gateMessage('Votre espace est ouvert dans un autre onglet. Cet onglet est en pause pour ne pas créer deux versions différentes de vos données.');
  }
  if (channel) channel.onmessage = event => {
    const message = event.data || {};
    if (message.type === 'actif' && message.tabId !== tabId && message.userId && message.userId === userId && !conflicted) pause();
  };
  // Deux versions existent (copie de ce poste non envoyée, et version en ligne plus récente) :
  // la personne choisit celle à garder ; l'autre est d'abord téléchargée dans un fichier de secours.
  function showConflict() {
    conflicted = true;
    clearTimeout(timer);
    lock();
    document.documentElement.classList.remove('cloud-resuming');
    byId('cloudLoginPane').hidden = true;
    byId('cloudImportPane').hidden = true;
    byId('cloudConflict').hidden = false;
    byId('cloudSignOutGate').hidden = false;
    gateMessage('Deux versions de vos données existent : celle enregistrée en ligne et celle de ce poste, qui n’a pas pu être envoyée. Choisissez celle à garder : l’autre sera d’abord enregistrée dans un fichier de secours.', 'error');
  }
  function downloadBackup(data, origin) {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'latelier-secours-' + origin + '-' + new Date().toISOString().slice(0, 16).replace(/[T:]/g, '-') + '.json';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  }
  async function keepCloud() {
    const pending = readPending();
    if (pending) downloadBackup(pending.data, 'ce-poste');
    try {
      localStorage.removeItem(pendingKey());
      localStorage.removeItem(REVISION_PREFIX + userId);
    } catch { /* la version en ligne est relue de toute façon */ }
    conflicted = false;
    byId('cloudConflict').hidden = true;
    byId('cloudSignOutGate').hidden = true;
    await begin();
  }
  async function keepLocal() {
    const pending = readPending();
    if (!pending) return keepCloud();
    if (!confirm('Remplacer la version en ligne par celle de ce poste ? La version en ligne sera d’abord enregistrée dans un fichier de secours.')) return;
    gateMessage('Enregistrement de la version de ce poste…');
    const row = await cloudRow();
    if (!row) throw new Error('Sauvegarde cloud introuvable.');
    downloadBackup(row.data, 'en-ligne');
    const current = Number(row.revision);
    const rows = await api('melec_state?user_id=eq.' + encodeURIComponent(userId) + '&revision=eq.' + current + '&select=revision', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
      body: JSON.stringify({ data: pending.data, revision: current + 1, updated_at: new Date().toISOString() })
    });
    if (!rows || rows.length !== 1) throw new Error('La version en ligne vient encore de changer. Choisissez à nouveau.');
    revision = Number(rows[0].revision);
    try { localStorage.removeItem(pendingKey()); } catch { /* déjà enregistrée en ligne */ }
    conflicted = false;
    byId('cloudConflict').hidden = true;
    byId('cloudSignOutGate').hidden = true;
    installData(pending.data);
    unlock();
  }
  function pendingKey() { return PENDING_PREFIX + userId; }
  function readPending() {
    try { return JSON.parse(localStorage.getItem(pendingKey()) || 'null'); }
    catch { return null; }
  }
  function parseState(raw) {
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object' || Array.isArray(data) ||
        (data.activities !== undefined && !Array.isArray(data.activities)) ||
        (data.students !== undefined && !Array.isArray(data.students))) {
      throw new Error('Le fichier ne contient pas une sauvegarde L’Atelier MELEC valide.');
    }
    return data;
  }
  function preserveOriginal() {
    const raw = localStorage.getItem(DATA_KEY);
    if (raw && !localStorage.getItem(ORIGINAL_KEY)) {
      localStorage.setItem(ORIGINAL_KEY, raw);
    }
  }
  function installData(data) {
    preserveOriginal();
    localStorage.setItem(DATA_KEY, JSON.stringify(data));
    localStorage.setItem(DATA_OWNER_KEY, userId);
    localStorage.setItem(REVISION_PREFIX + userId, String(revision));
    state = load();
    if (typeof renderHome === 'function') renderHome();
    show('home');
  }
  function saveSession(value) {
    session = value;
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(value));
  }
  function clearSession() {
    session = null;
    sessionStorage.removeItem(SESSION_KEY);
  }
  async function api(path, options = {}) {
    return window.MelecPortal.rest(path, options);
  }
  async function identify() {
    // Identifiant lu dans la session : une requête réseau de moins à chaque connexion.
    const id = await window.MelecPortal.userId();
    if (!id) throw new Error('Compte non reconnu.');
    userId = id;
    session = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null');
  }
  async function cloudRow() {
    const rows = await api('melec_state?user_id=eq.' + encodeURIComponent(userId) + '&select=data,revision');
    return rows && rows[0] || null;
  }
  async function cloudRevision() {
    const rows = await api('melec_state?user_id=eq.' + encodeURIComponent(userId) + '&select=revision');
    return rows && rows[0] || null;
  }
  async function ensureTeacher() {
    const rows = await api('teacher_accounts?user_id=eq.' + encodeURIComponent(userId) + '&select=user_id');
    if (!rows || rows.length !== 1) {
      throw new Error('Accès réservé à l’enseignant. Utilisez l’espace élève si vous êtes inscrit comme élève.');
    }
  }
  // Collègue sans compte enseignant (équipe magasin ou évaluateur PFMP) : le rôle est vérifié par la
  // base (adresse autorisée + Authenticator) ; seuls les menus correspondants restent accessibles.
  async function enterTeamMode() {
    const probe = name => api('rpc/' + name, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).then(() => true, () => false);
    const [store, suivi] = await Promise.all([probe('store_version'), probe('suivi_version')]);
    if (!store && !suivi) return false;
    teamMode = true;
    document.body.classList.add('team-mode');
    document.body.classList.toggle('team-store', store);
    document.body.classList.toggle('team-suivi', suivi);
    const allowed = new Set([...(store ? ['magasin', 'admin'] : []), ...(suivi ? ['suivi'] : [])]);
    const home = suivi && !store ? 'suivi' : 'magasin';
    const baseShow = window.show;
    window.show = name => baseShow(allowed.has(name) ? name : home);
    window.resetToHome = () => window.show(home);
    unlock();
    status(store && suivi ? 'Équipe magasin · SUIVI&PFMP' : store ? 'Équipe magasin' : 'SUIVI&PFMP');
    window.show(home);
    return true;
  }
  function showImport() {
    document.documentElement.classList.remove('cloud-resuming');
    byId('cloudLoginPane').hidden = true;
    byId('cloudImportPane').hidden = false;
    byId('cloudSignOutGate').hidden = false;
    gateMessage('Choisissez la source de vos données. Aucun import automatique.');
  }
  async function begin() {
    lock();
    gateMessage('Connexion et vérification des données…');
    await identify();
    // Double authentification : si un Authenticator est activé, le code est exigé avant tout accès aux données.
    if (window.MelecMfa) {
      // Authenticator obligatoire pour l'enseignant et l'équipe magasin : activation guidée s'il n'en a pas encore.
      await window.MelecMfa.requireSecondFactor(gateMessage, () => ensureTeacher().then(() => true,
        () => api('rpc/store_member_check', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).then(Boolean, () => false)));
      session = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null');
      gateMessage('Connexion et vérification des données…');
    }
    // Lire d'abord la petite révision ; la sauvegarde complète n'est nécessaire que si elle a changé.
    const [teacher, remote] = await Promise.all([ensureTeacher().then(() => null, error => error), cloudRevision()]);
    if (teacher) {
      if (await enterTeamMode()) return;
      const refus = new Error('Accès réservé à l’enseignant et à l’équipe du magasin. Utilisez l’espace élève si vous êtes inscrit comme élève.');
      refus.compteNonEnseignant = true;
      throw refus;
    }
    if (!remote) {
      showImport();
      return;
    }
    revision = Number(remote.revision);
    const pending = readPending();
    if (pending) {
      if (pending.revision !== revision) {
        showConflict();
        return;
      }
      installData(pending.data);
      unlock();
      status('Modifications en attente d’envoi…');
      scheduleUpload();
      return;
    }
    if (localStorage.getItem(DATA_OWNER_KEY) === userId &&
        localStorage.getItem(REVISION_PREFIX + userId) === String(revision)) {
      try {
        const cached = localStorage.getItem(DATA_KEY);
        if (cached) { installData(parseState(cached)); unlock(); return; }
      } catch { /* cache absent ou invalide : relire la sauvegarde cloud */ }
    }
    gateMessage('Chargement des données actualisées…');
    const row = await cloudRow();
    if (!row) throw new Error('Sauvegarde cloud introuvable.');
    installData(row.data);
    unlock();
  }
  async function createFirstData(data) {
    const actions = [byId('cloudImportFile'), byId('cloudImportLocal'), byId('cloudStartEmpty')];
    actions.forEach(button => button.disabled = true);
    try {
      gateMessage('Envoi sécurisé de la sauvegarde…');
      parseState(JSON.stringify(data));
      const rows = await api('melec_state?select=revision', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
        body: JSON.stringify({ user_id: userId, data })
      });
      revision = Number(rows[0].revision);
      installData(data);
      unlock();
    } catch (error) {
      gateMessage(error.message, 'error');
    } finally {
      actions.forEach(button => button.disabled = false);
    }
  }
  function scheduleUpload() {
    clearTimeout(timer);
    timer = setTimeout(upload, 700);
  }
  async function upload() {
    if (!ready || sending || conflicted || teamMode) return;
    const pending = readPending();
    if (!pending) return;
    if (pending.revision !== revision) {
      showConflict();
      return;
    }
    sending = true;
    const startedSerial = serial;
    status('Enregistrement…');
    try {
      const rows = await api('melec_state?user_id=eq.' + encodeURIComponent(userId) +
        '&revision=eq.' + revision + '&select=revision', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
        body: JSON.stringify({ data: pending.data, revision: revision + 1,
          updated_at: new Date().toISOString() })
      });
      if (!rows || rows.length !== 1) {
        showConflict();
        return;
      }
      revision = Number(rows[0].revision);
      try { localStorage.setItem(REVISION_PREFIX + userId, String(revision)); } catch { /* la copie cloud reste la référence */ }
      if (serial === startedSerial) {
        localStorage.removeItem(pendingKey());
        status('Synchronisé');
      } else {
        const next = readPending();
        if (next) localStorage.setItem(pendingKey(), JSON.stringify({ data: next.data, revision }));
        status('Nouvelles modifications en attente…');
      }
    } catch (error) {
      status('En attente : ' + error.message, true);
    } finally {
      sending = false;
      if (readPending() && !conflicted) setTimeout(upload, 5000);
    }
  }
  async function refreshFromCloud() {
    if (!ready || sending || conflicted || refreshing || teamMode) return;
    if (!document.querySelector('#editorView.hidden')) {
      status('Terminez ou annulez l’activité en cours avant d’actualiser.', true);
      return;
    }
    if (readPending()) { scheduleUpload(); return; }
    // Saisie en cours dans un champ : l'actualisation attend, pour ne pas faire perdre le curseur.
    const typing = document.activeElement;
    if (typing && /^(INPUT|TEXTAREA|SELECT)$/.test(typing.tagName) && !typing.closest('#cloudGate') && !typing.disabled) return;
    refreshing = true;
    try {
      const latest = await cloudRevision();
      if (!latest) throw new Error('Données cloud introuvables.');
      if (Number(latest.revision) <= revision) { status('Synchronisé'); return; }
      const row = await cloudRow();
      if (!row) throw new Error('Données cloud introuvables.');
      if (Number(row.revision) > revision) {
        revision = Number(row.revision);
        installData(row.data);
        status('Données actualisées');
      }
    } catch (error) { status('Actualisation impossible : ' + error.message, true); }
    finally { refreshing = false; }
  }
  save = function () {
    try { if (userId) localStorage.removeItem(REVISION_PREFIX + userId); } catch { /* ne pas bloquer la sauvegarde */ }
    if (teamMode || paused) return;
    if (!ready || !userId) { originalSave(); return; }
    // Une seule sérialisation de l'état : même contenu que originalSave() puis
    // JSON.stringify({ data: state, revision }), deux fois moins de calcul à chaque clic.
    const json = JSON.stringify(state);
    localStorage.setItem(DATA_KEY, json);
    try {
      serial++;
      localStorage.setItem(pendingKey(), '{"data":' + json + ',"revision":' + JSON.stringify(revision) + '}');
      status(conflicted ? 'Conflit : données locales préservées.' : 'Modifications en attente…', conflicted);
      if (!conflicted) scheduleUpload();
    } catch (error) {
      status('Stockage local indisponible. Vérifiez l’espace libre.', true);
    }
  };

  byId('cloudLoginForm').addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector('button[type=submit]');
    button.disabled = true;
    gateMessage('Connexion…');
    try {
      const value = await window.MelecPortal.signIn(byId('cloudEmail').value.trim(), byId('cloudPassword').value);
      byId('cloudPassword').value = '';
      saveSession(value);
      await begin();
    } catch (error) {
      gateMessage(error.message, 'error');
    }
    finally { button.disabled = false; }
  });
  // Inscription d'un collègue de l'équipe magasin (adresse autorisée par l'administrateur).
  const teamSignup = byId('teamSignup'), teamForm = byId('teamSignupForm');
  teamForm?.addEventListener('submit', async event => {
    event.preventDefault();
    const button = teamForm.querySelector('button[type=submit]');
    if (byId('teamPassword').value !== byId('teamPassword2').value) return gateMessage('Les deux mots de passe sont différents.', 'error');
    button.disabled = true;
    gateMessage('Création du compte…');
    try {
      await window.MelecPortal.signUp({ accountType: 'team', email: byId('teamEmail').value.trim(), password: byId('teamPassword').value,
        lastName: byId('teamLastName').value.trim(), firstName: byId('teamFirstName').value.trim() });
      teamForm.reset();
      teamSignup.open = false;
      gateMessage('Compte créé. Confirmez votre adresse depuis l’e-mail reçu, puis connectez-vous ci-dessus : l’Authenticator vous sera demandé.', 'success');
    } catch (error) {
      gateMessage(error.message, 'error');
    } finally { button.disabled = false; }
  });
  byId('cloudImportFile').addEventListener('click', async () => {
    const file = byId('cloudBackupFile').files[0];
    if (!file) return gateMessage('Choisissez d’abord votre fichier de sauvegarde JSON.', 'error');
    try { await createFirstData(parseState(await file.text())); }
    catch (error) { gateMessage(error.message, 'error'); }
  });
  byId('cloudImportLocal').addEventListener('click', async () => {
    const raw = localStorage.getItem(DATA_KEY);
    if (!raw) return gateMessage('Aucune donnée trouvée dans ce navigateur. Choisissez votre fichier JSON.', 'error');
    try { await createFirstData(parseState(raw)); }
    catch (error) { gateMessage(error.message, 'error'); }
  });
  byId('cloudStartEmpty').addEventListener('click', () => {
    if (confirm('Commencer avec une base vide ? Votre sauvegarde existante ne sera pas importée.')) {
      createFirstData({ activities: [], students: [] });
    }
  });
  byId('cloudSyncNow').addEventListener('click', () => {
    // Ne pas quitter un éditeur ouvert : il peut contenir des modifications non sauvegardées.
    if (document.querySelector('#editorView.hidden')) window.resetToHome?.();
    refreshFromCloud();
  });
  function signOut(force) {
    if (!force && readPending()) return alert('Des modifications ne sont pas encore synchronisées. Attendez la confirmation « Synchronisé ».');
    // Poste partagé de l'atelier : le carnet (noms et notes des élèves) ne reste pas dans le navigateur
    // après la déconnexion. Tout est synchronisé, la copie cloud reste la référence et sera relue à la connexion.
    // Déconnexion forcée (conflit ou modifications non envoyées) : rien n'est effacé, pour ne rien perdre.
    if (!force) {
      try {
        localStorage.removeItem(DATA_KEY);
        localStorage.removeItem(DATA_OWNER_KEY);
        localStorage.removeItem(ORIGINAL_KEY); // ancienne copie locale d'avant la synchronisation
        if (userId) localStorage.removeItem(REVISION_PREFIX + userId);
      } catch { /* stockage indisponible : la déconnexion continue */ }
    }
    clearSession();
    // Annuaire PFMP : module chargé à la demande ; s'il n'a pas été ouvert, on efface quand même sa copie locale.
    if (window.MelecPfmpForget) window.MelecPfmpForget();
    else { try { indexedDB.deleteDatabase('melec-pfmp'); } catch { /* rien à effacer */ } }
    userId = '';
    revision = 0;
    conflicted = false;
    // Déconnexion : retour immédiat à l'accueil du site, y compris depuis l'écran de connexion.
    ready = false;
    window.location.replace('./index.html');
  }
  byId('cloudSignOut').addEventListener('click', () => signOut(false));
  byId('cloudSignOutGate').addEventListener('click', () => signOut(true));
  const conflictError = error => gateMessage(error.message, 'error');
  byId('cloudKeepCloud').addEventListener('click', () => keepCloud().catch(conflictError));
  byId('cloudKeepLocal').addEventListener('click', () => keepLocal().catch(conflictError));
  byId('cloudUseHere').addEventListener('click', () => window.location.reload());
  retryButton.addEventListener('click', () => {retryButton.hidden = true;begin().catch(handleResumeError);});
  function handleResumeError(error) {
    document.documentElement.classList.remove('cloud-resuming');
    const invalid = window.MelecPortal.sessionRejected(error);
    if (invalid) {
      clearSession(); window.MelecPortal.forget();
      byId('cloudLoginPane').hidden = false;
      retryButton.hidden = true;
      gateMessage('La session a réellement expiré. Reconnectez-vous ; vos brouillons locaux sont conservés.', 'error');
      return;
    }
    if (error && error.compteNonEnseignant) {
      // Session valide mais d'un compte qui n'est pas enseignant (souvent le compte élève ouvert dans le même
      // navigateur) : réessayer ne servirait à rien. On propose de se connecter avec le compte enseignant.
      byId('cloudLoginPane').hidden = false;
      retryButton.hidden = true;
      byId('cloudSignOutGate').hidden = true;
      gateMessage('Ce navigateur est connecté avec un compte qui n’est pas enseignant (par exemple un compte élève). Connectez-vous avec le compte enseignant ; l’espace élève reste accessible depuis l’accueil.', 'error');
      return;
    }
    byId('cloudLoginPane').hidden = true;
    retryButton.hidden = false;
    gateMessage('Connexion momentanément indisponible : ' + error.message + ' Réessayez sans effacer votre session.', 'error');
  }
  window.addEventListener('online', () => { if (ready) upload(); });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && ready) refreshFromCloud();
  });
  setInterval(() => {
    if (!document.hidden && ready && document.querySelector('#editorView.hidden')) refreshFromCloud();
  }, 30000);
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (raw) {
      session = JSON.parse(raw);
      begin().catch(handleResumeError);
    }
  } catch { clearSession(); document.documentElement.classList.remove('cloud-resuming'); }
})();
