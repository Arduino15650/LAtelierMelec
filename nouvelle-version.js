// Nouvelle version du site (11/12/2026) : une page restée ouverte (onglet en arrière-plan, retour
// arrière du navigateur, poste laissé allumé) continue d'afficher l'ancienne version après une
// mise en ligne : anciens textes, anciens fonds, anciens styles, et les menus chargés à la demande
// (Devis, Outils, Audience) ne s'ouvrent plus car leurs anciens fichiers n'existent plus.
// Ce script compare la version de la page à celle publiée (version.json, écrit par scripts/build.mjs) :
// au retour sur l'onglet, au retour arrière et toutes les 5 minutes quand la page est visible.
// - Accueil : rechargement direct (rien à perdre), sauf si un message de contact est en cours.
// - Espaces enseignant et élève : bandeau « Mettre à jour » (une saisie en cours n'est jamais perdue).
(function () {
  'use strict';
  var meta = document.querySelector('meta[name="melec-version"]');
  var courante = meta && meta.content;
  if (!courante || courante === 'dev' || location.protocol === 'file:' || window.top !== window) return;
  var accueil = /(^|\/)(index\.html)?$/.test(location.pathname);
  var dernier = 0, enCours = false, bandeau = null;

  function saisieEnCours() {
    var champs = document.querySelectorAll('#contactForm input:not([type=hidden]), #contactForm textarea');
    for (var i = 0; i < champs.length; i++) if (champs[i].value && champs[i].name !== 'website') return true;
    return false;
  }
  function afficher() {
    if (bandeau) return;
    bandeau = document.createElement('div');
    bandeau.className = 'melec-maj';
    bandeau.setAttribute('role', 'status');
    bandeau.innerHTML = '<span>Le site a été mis à jour.</span>' +
      '<button type="button">Afficher la nouvelle version</button>';
    bandeau.querySelector('button').addEventListener('click', function () { location.reload(); });
    document.body.appendChild(bandeau);
  }
  function verifier(force) {
    var maintenant = Date.now();
    if (enCours || (!force && maintenant - dernier < 60000)) return Promise.resolve(false);
    enCours = true; dernier = maintenant;
    return fetch('./version.json?t=' + maintenant, { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        var nouvelle = !!(d && d.version && d.version !== courante);
        if (nouvelle) {
          if (accueil && !saisieEnCours()) location.reload();
          else afficher();
        }
        return nouvelle;
      })
      .catch(function () { return false; })
      .finally(function () { enCours = false; });
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) verifier(false); });
  window.addEventListener('focus', function () { verifier(false); });
  window.addEventListener('online', function () { verifier(true); });
  // Page restituée par le retour arrière du navigateur : elle peut dater d'avant la mise en ligne.
  window.addEventListener('pageshow', function (e) { if (e.persisted) verifier(true); });
  setInterval(function () { if (!document.hidden) verifier(false); }, 5 * 60000);
  window.MelecVersion = { verifier: verifier, courante: courante };
})();
