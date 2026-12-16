// Retours à la ligne maîtrisés (08/12/2026) : une phrase faite d'éléments séparés par « · »
// passe à la ligne entre deux éléments entiers, jamais au milieu d'un élément, et le « · »
// reste collé à l'élément qui le précède : jamais en début de ligne.
// Les deux derniers mots d'un texte restent ensemble et un mot composé court ne se coupe pas.
// Un nombre reste aussi collé au mot qui le suit (« 5 activités », « 0 % »).
(function () {
  var SEP = /\s+·\s+/;
  var IGNORE = 'SCRIPT,STYLE,TEXTAREA,INPUT,SELECT,OPTION,CODE,PRE,svg';
  function insecables(texte, sansVeuve) {
    var NB = '\u00a0';
    var t = texte
      .replace(/(\d)\s+(?=[\p{L}%€/])/gu, '$1' + NB)
      .replace(/\s+([=:÷×])\s+/g, NB + '$1' + NB)
      // « / » reste collé au mot qui le précède, la ligne peut se couper après (« Ajouter / exporter »
      // ne forme plus un seul bloc trop large pour un bouton étroit, coupé au milieu d'un mot).
      .replace(/\s+\/\s+/g, NB + '/ ')
      .replace(/«[ \t]+/g, '«' + NB)
      .replace(/[ \t]+([•—–])[ \t]+/g, ' $1' + NB)
      .replace(/[ \t]+([»;!?])/g, NB + '$1')
      .replace(/(^|[\s(«])([\p{L}’']{1,12})-(?=[\p{L}]{1,12}(?:$|[\s,.;:!?)»]))/gu, '$1$2\u2011');
    // jamais un mot seul en dernière ligne : les deux derniers mots restent ensemble (s'ils sont courts)
    var m = sansVeuve ? null : t.match(/^([\s\S]*\S)[ \t]+(\S+)\s*$/);
    if (m) { var mots = m[1].trim().split(/[ \t]+/); var avant = (mots[mots.length - 1] || '').split(NB).pop(); if ((mots.length >= 2 ? (avant + m[2]).length <= 24 : (avant + m[2]).length <= 15)) t = m[1] + NB + t.slice(m[1].length).replace(/^[ \t]+/, ''); }
    return t;
  }
  function bloc(n) { var el = n.parentElement; while (el && el.parentElement && getComputedStyle(el).display === 'inline') el = el.parentElement; return el; }
  // le dernier groupe insécable du texte est-il coupé de force ou sort-il de son bloc ?
  function force(n, el) {
    var t = n.nodeValue || '', fin = t.replace(/\s+$/, '').length, debut = t.slice(0, fin).search(/[^ \t\n\r]+$/);
    if (debut < 0 || !el || el.clientWidth === 0) return false;
    var rg = document.createRange(); rg.setStart(n, debut); rg.setEnd(n, fin);
    var rs = Array.prototype.filter.call(rg.getClientRects(), function (r) { return r.width > 0; });
    if (!rs.length) return false;
    var hauts = {}, nb = 0; rs.forEach(function (r) { var k = Math.round(r.top); if (!hauts[k]) { hauts[k] = 1; nb++; } });
    if (nb > 1) return true;
    var cs = getComputedStyle(el), b = el.getBoundingClientRect();
    var droite = b.right - parseFloat(cs.borderRightWidth) - parseFloat(cs.paddingRight);
    var gauche = b.left + parseFloat(cs.borderLeftWidth) + parseFloat(cs.paddingLeft);
    return rs[rs.length - 1].right > droite + 1 || rs[0].left < gauche - 1;
  }
  // collage des deux derniers mots revu à chaque largeur : retiré s'il force une coupure ou un débordement
  var suivis = new Set(), versions = new WeakMap(), observateur = null;
  function ajuster(liste) {
    var actifs = [];
    liste.forEach(function (n) { var v = versions.get(n); if (!v || !n.isConnected || (n.nodeValue !== v.avec && n.nodeValue !== v.sans && n.nodeValue !== v.orig)) { suivis.delete(n); return; } if (n.nodeValue !== v.avec) n.nodeValue = v.avec; actifs.push(n); });
    actifs.filter(function (n) { return force(n, bloc(n)); }).forEach(function (n) { n.nodeValue = versions.get(n).sans; });
    if (observateur) observateur.takeRecords();
  }
  function traiter(racine) {
    var marcheur = document.createTreeWalker(racine, NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) {
        var p = n.parentElement;
        if (!p || p.closest(IGNORE) || p.closest('[data-coupures]') || p.isContentEditable) return NodeFilter.FILTER_REJECT;
        return /\S/.test(n.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      }
    });
    var noeuds = [], nouveaux = [];
    while (marcheur.nextNode()) noeuds.push(marcheur.currentNode);
    noeuds.forEach(function (n) {
      var t = n.nodeValue;
      if (SEP.test(t)) {
        var morceaux = t.split(SEP);
        var frag = document.createDocumentFragment();
        morceaux.forEach(function (m, i) {
          var s = document.createElement('span');
          // un élément long (une phrase) se coupe normalement ; le « · » reste collé à la fin de l'élément qui le précède (jamais en début de ligne, règle du 11/12/2026)
          s.className = m.length > 28 ? 'seg seg-long' : 'seg';
          s.setAttribute('data-coupures', '');
          s.textContent = insecables(m) + (i < morceaux.length - 1 ? '\u00a0·' : '');
          frag.appendChild(s);
          if (i < morceaux.length - 1) frag.appendChild(document.createTextNode(' '));
        });
        n.parentNode.replaceChild(frag, n);
      } else {
        var v0 = versions.get(n);
        if (v0 && (t === v0.avec || t === v0.sans)) return; // déjà traité par ce script
        var u = insecables(t), sv = insecables(t, true);
        if (u !== sv) { versions.set(n, { avec: u, sans: sv, orig: t }); suivis.add(n); nouveaux.push(n); }
        else { versions.delete(n); suivis.delete(n); if (u !== t) n.nodeValue = u; }
      }
    });
    ajuster(nouveaux);
  }
  var style = document.createElement('style');
  style.textContent = '.seg{display:inline-block;max-width:100%;text-indent:0}.seg.seg-long{display:inline}';
  document.head.appendChild(style);
  var aTraiter = new Set(), attente = null;
  function plusTard(cible) {
    aTraiter.add(cible);
    if (attente) return;
    attente = setTimeout(function () {
      attente = null;
      var cibles = Array.from(aTraiter); aTraiter.clear();
      cibles.forEach(function (c) { if (c.isConnected) traiter(c); });
    }, 120);
  }
  function demarrer() {
    observateur = new MutationObserver(function (liste) {
      liste.forEach(function (m) {
        if (m.type === 'characterData') { if (m.target.parentElement) plusTard(m.target.parentElement); }
        else m.addedNodes.forEach(function (n) { plusTard(n.nodeType === 1 ? n : n.parentElement || document.body); });
      });
    });
    traiter(document.body);
    observateur.observe(document.body, { childList: true, subtree: true, characterData: true });
    var largeur = window.innerWidth, image = null;
    function planifier() {
      if (image) return; // revu avant l'affichage suivant : aucun mot coupé visible
      image = requestAnimationFrame(function () { image = null; ajuster(Array.from(suivis)); });
    }
    window.addEventListener('resize', function () {
      if (window.innerWidth === largeur) return;
      largeur = window.innerWidth;
      planifier();
    });
    // une carte qui change de taille en douceur : on revoit le collage une fois l'animation finie
    document.addEventListener('transitionend', planifier, true);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { ajuster(Array.from(suivis)); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', demarrer); else demarrer();
})();
