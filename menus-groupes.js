// Menus déroulants de la barre enseignant : ouverture au clic, fermeture au choix d'une rubrique,
// en cliquant ailleurs ou avec Échap ; le menu qui contient la page ouverte reste en couleur.
// Un seul menu ouvert à la fois : ouvrir un menu ferme les autres, « Mon compte » compris.
(function () {
  'use strict';
  const nav = document.getElementById('teacherPrimaryNav');
  if (!nav) return;
  const groups = [...nav.querySelectorAll('.nav-group')];
  const compte = document.querySelector('.cloud-menu');
  const fermerCompte = () => compte?.removeAttribute('open');
  const close = except => groups.forEach(g => { if (g !== except) { g.classList.remove('open'); g.querySelector('.nav-group-btn').setAttribute('aria-expanded', 'false'); } });
  groups.forEach(group => {
    const button = group.querySelector('.nav-group-btn');
    button.addEventListener('click', event => {
      event.stopPropagation();
      const open = !group.classList.contains('open');
      close(group);
      fermerCompte();
      group.classList.toggle('open', open);
      button.setAttribute('aria-expanded', String(open));
      if (open) group.querySelector('.nav:not([hidden])')?.focus();
    });
    group.querySelector('.nav-group-panel').addEventListener('click', event => { if (event.target.closest('.nav')) close(); });
  });
  compte?.addEventListener('toggle', () => { if (compte.open) close(); });
  document.addEventListener('click', event => {
    if (!event.target.closest('.nav-group')) close();
    if (compte?.open && !event.target.closest('.cloud-menu')) fermerCompte();
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    if (compte?.open) { fermerCompte(); compte.querySelector('summary').focus(); return; }
    const open = groups.find(g => g.classList.contains('open'));
    if (open) { close(); open.querySelector('.nav-group-btn').focus(); }
  });
  const mark = () => groups.forEach(g => g.classList.toggle('has-active', !!g.querySelector('.nav.active')));
  new MutationObserver(mark).observe(nav, { subtree: true, attributes: true, attributeFilter: ['class'] });
  mark();
})();
