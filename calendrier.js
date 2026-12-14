/* Calendrier des champs date : un clic n'importe où dans le champ ouvre le sélecteur.
 *
 * Sur ordinateur, Chrome et Edge n'ouvrent le calendrier d'un champ <input type="date">
 * que si l'on vise la petite icône à droite ; un clic sur « jj/mm/aaaa » ne fait que
 * placer le curseur. Ce script ouvre le calendrier quel que soit l'endroit cliqué, pour
 * tous les champs date du site, y compris ceux ajoutés plus tard (fiche d'évaluation,
 * activités, SUIVI, PFMP, devis, purge de classe…).
 * Repli : si le navigateur ne connaît pas showPicker() ou le refuse, rien ne change et la
 * saisie au clavier comme l'icône restent utilisables.
 */
(function () {
  'use strict';
  if (window.__melecCalendrier) return;
  window.__melecCalendrier = true;

  var TYPES = { date: 1, 'datetime-local': 1, month: 1, week: 1, time: 1 };

  function champCalendrier(cible) {
    if (!cible || cible.tagName !== 'INPUT') return null;
    var type = (cible.getAttribute('type') || '').toLowerCase();
    if (!TYPES[type] || cible.type !== type) return null;
    if (cible.disabled || cible.readOnly) return null;
    return cible;
  }

  document.addEventListener('click', function (e) {
    var champ = champCalendrier(e.target);
    if (!champ || typeof champ.showPicker !== 'function') return;
    try { champ.showPicker(); } catch (_) { /* ouvert déjà, ou refusé : on laisse faire le navigateur */ }
  }, true);

  // La main indique que tout le champ est cliquable.
  var style = document.createElement('style');
  style.id = 'melec-calendrier';
  style.textContent = 'input[type="date"]:not(:disabled):not([readonly]),input[type="datetime-local"]:not(:disabled):not([readonly]),input[type="month"]:not(:disabled):not([readonly]),input[type="week"]:not(:disabled):not([readonly]),input[type="time"]:not(:disabled):not([readonly]){cursor:pointer}';
  (document.head || document.documentElement).appendChild(style);
}());
