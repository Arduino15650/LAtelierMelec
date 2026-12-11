// Bouton « Retour » en haut de page, commun aux espaces enseignant et élève.
//
// Règles :
//  - il ramène à la page ou à l'étape précédente, jamais à l'accueil du site ;
//  - il apparaît dès qu'une étape précédente existe, y compris sur l'accueil de l'espace atteint par le logo,
//    le titre ou la pastille « Accueil » : il ramène alors à la page quittée ;
//  - revenir soi-même à la page d'origine (lien « Annuler », « ← Retour à… ») consomme l'étape.
// Enseignant : bouton « ← Retour » de la barre haute. Élève : même bouton, dans l'en-tête.
// Les autres modules alimentent l'historique avec window.MelecRetour (push / arrived / reset).
(function () {
  'use strict';
  if (window.MelecRetour) return;
  const page = location.pathname.split('/').pop() || 'index.html';
  const teacher = page.startsWith('enseignant'), student = page.startsWith('eleve');

  const stack = [];
  let restoring = false;
  // body.retour-actif affiche le bouton (la feuille melec-interactions.css s'en charge).
  const sync = () => {
    const show = stack.length > 0 && !document.body.classList.contains('cloud-locked');
    if (document.body.classList.contains('retour-actif') !== show) document.body.classList.toggle('retour-actif', show);
  };
  const api = {
    // origin : identifiant de la page quittée ; undo : fonction qui y ramène.
    push(origin, undo) { if (restoring) return; stack.push({ origin, undo }); if (stack.length > 40) stack.shift(); sync(); },
    // La page d'origine de la dernière étape est atteinte autrement : l'étape est consommée.
    arrived(key) { if (restoring) return true; const top = stack[stack.length - 1]; if (top && top.origin === key) { stack.pop(); sync(); return true; } return false; },
    reset() { stack.length = 0; sync(); },
    back() {
      const step = stack.pop(); sync();
      if (!step) return;
      restoring = true;
      try { step.undo(); } finally { restoring = false; }
      window.scrollTo({ top: 0 });
    },
    get size() { return stack.length; },
    get pile() { return stack.map(s => s.origin); }
  };
  window.MelecRetour = api;
  if (!teacher && !student) return; // Accueil du site : aucune page précédente, pas de bouton.

  let button = document.getElementById('appBackButton');
  if (button) {
    // L'ancien comportement (retour à la rubrique précédente, puis à l'accueil) est remplacé.
    button.removeAttribute('onclick');
    button.removeAttribute('hidden');
  } else {
    // Espace élève : même bouton, placé dans l'en-tête.
    button = document.createElement('button');
    button.id = 'appBackButton';
    button.type = 'button';
    button.className = 'app-back-button';
    button.innerHTML = '← <span>Retour</span>';
    (document.querySelector('.portal-header') || document.body).prepend(button);
  }
  button.setAttribute('aria-label', 'Revenir à l’étape précédente');
  button.title = 'Revenir à l’étape précédente';
  button.addEventListener('click', event => { event.stopImmediatePropagation(); api.back(); }, true);

  // Connexion ou déconnexion : l'historique repart de zéro.
  let locked = document.body.classList.contains('cloud-locked');
  new MutationObserver(() => {
    const now = document.body.classList.contains('cloud-locked');
    if (now !== locked) { locked = now; stack.length = 0; }
    sync();
  }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  sync();

  // Onglets internes (SUIVI&PFMP, Magasin, onglets de l'espace élève…) : passer d'un onglet à l'autre
  // est aussi une étape ; « Retour » rouvre l'onglet précédent au lieu de quitter la page.
  // SUIVI&PFMP (.su-tabs) gère déjà ses propres étapes.
  const TAB_GROUPS = '.teach-tabs, .portal-tabs, [role="tablist"]:not(.su-tabs)';
  const isActive = b => b.classList.contains('active') || b.getAttribute('aria-selected') === 'true' || (b.hasAttribute('aria-current') && b.getAttribute('aria-current') !== 'false');
  const tabKey = b => 'onglet:' + (b.id || b.textContent.trim());
  document.addEventListener('click', event => {
    const tab = event.target.closest?.('button, a[href^="#"], [role="tab"]');
    const group = tab?.closest(TAB_GROUPS);
    if (!group || tab.closest('.su-tabs') || tab.hasAttribute('aria-expanded') || tab.id === 'appBackButton') return;
    if (api.arrived(tabKey(tab))) return;
    const previous = [...group.querySelectorAll('button, a[href^="#"], [role="tab"]')].find(b => b !== tab && isActive(b) && !b.hasAttribute('aria-expanded'));
    if (!previous || isActive(tab)) return;
    api.push(tabKey(previous), () => { if (previous.isConnected) previous.click(); });
  }, true);

  if (teacher) {
    // Chaque changement de page (capsule, menu, lien interne) mémorise la page quittée, accueil enseignant compris.
    // Revenir sur l'accueil enseignant (logo, titre, pastille Accueil) garde l'historique : « Retour » ramène à la page quittée.
    // Le bouton ne quitte jamais l'espace : il ne ramène pas à l'accueil du site.
    window.addEventListener('melec-reset-selection', () => api.reset());
    let editorOpen = false;
    const current = () => editorOpen ? 'editor' : (location.hash.slice(1) || 'home');
    const baseShow = window.show;
    // Bouton « précédent » du navigateur ou geste retour du téléphone : chaque rubrique ouverte
    // crée une entrée d'historique, et revenir en arrière réaffiche la rubrique de l'adresse.
    let fromBrowser = false;
    let shown = location.hash.slice(1) || 'home';
    const knownView = name => name === 'home' || !!document.getElementById(name + 'View') || name === 'quotes' || name === 'access' || name === 'careers';
    if (typeof baseShow === 'function') {
      window.show = function (name) {
        const from = current();
        const before = location.href;
        if (name === 'home') { if (!restoring && from !== 'home' && from !== 'editor') api.push(from, () => window.show(from)); }
        else if (!restoring && name !== from && !api.arrived(name) && from !== 'editor') api.push(from, () => window.show(from));
        editorOpen = false;
        shown = name;
        const result = baseShow.apply(this, arguments);
        const after = location.href;
        if (!fromBrowser && after !== before) {
          history.replaceState(history.state, '', before);
          history.pushState({ melecVue: name }, '', after);
        }
        return result;
      };
      window.addEventListener('popstate', () => {
        if (document.body.classList.contains('cloud-locked')) return;
        const name = location.hash.slice(1) || 'home';
        if (!knownView(name)) return;
        // L'adresse a déjà changé : l'étape du bouton « Retour » qui menait ici est consommée ;
        // en allant vers l'avant (bouton « suivant »), la rubrique quittée devient l'étape précédente.
        const from = shown;
        if (!api.arrived(name) && from !== name) api.push(from, () => window.show(from));
        fromBrowser = true;
        try { window.show(name); } finally { fromBrowser = false; }
      });
    }
    const baseRaw = window.showRaw;
    if (typeof baseRaw === 'function') {
      window.showRaw = function (name) {
        if (name === 'editor' && !editorOpen) {
          const from = current();
          if (!restoring) api.push(from, () => window.show(from));
          editorOpen = true;
        }
        return baseRaw.apply(this, arguments);
      };
    }
  }

  if (student) {
    // Inscription ou contact ouverts depuis la connexion : retour à la connexion.
    const login = document.getElementById('studentLoginTab');
    for (const id of ['studentSignupTab', 'studentContactTab']) {
      document.getElementById(id)?.addEventListener('click', () => {
        if (!api.size) api.push('login', () => login?.click());
      });
    }
    login?.addEventListener('click', () => api.arrived('login'));
    // Connexion réussie ou déconnexion : plus d'étape précédente.
    document.getElementById('studentLogout')?.addEventListener('click', () => api.reset());
    const dashboard = document.getElementById('studentDashboard');
    if (dashboard) new MutationObserver(() => api.reset()).observe(dashboard, { attributes: true, attributeFilter: ['hidden'] });
  }
})();
