// Retours à la ligne maîtrisés (08/12/2026) : une phrase faite d'éléments séparés par « · »
// passe à la ligne entre deux éléments entiers, jamais au milieu d'un élément, et le « · »
// reste avec l'élément qui le précède (pas de séparateur orphelin en début de ligne).
// Un nombre reste aussi collé au mot qui le suit (« 5 activités », « 0 % »).
(function () {
  var SEP = /\s+·\s+/;
  var IGNORE = 'SCRIPT,STYLE,TEXTAREA,INPUT,SELECT,OPTION,CODE,PRE,svg';
  function insecables(texte) {
    // nombre + mot ou symbole qui suit, et « = » ou « : » entre deux termes courts
    return texte.replace(/(\d)\s+(?=[\p{L}%€/])/gu, '$1 ').replace(/\s+([=:÷×/])\s+/g, ' $1 ');
  }
  function traiter(racine) {
    var marcheur = document.createTreeWalker(racine, NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) {
        var p = n.parentElement;
        if (!p || p.closest(IGNORE) || p.closest('[data-coupures]') || p.isContentEditable) return NodeFilter.FILTER_REJECT;
        return /\S/.test(n.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      }
    });
    var noeuds = [];
    while (marcheur.nextNode()) noeuds.push(marcheur.currentNode);
    noeuds.forEach(function (n) {
      var t = n.nodeValue;
      if (SEP.test(t)) {
        var morceaux = t.split(SEP);
        var frag = document.createDocumentFragment();
        morceaux.forEach(function (m, i) {
          var s = document.createElement('span');
          s.className = 'seg';
          s.setAttribute('data-coupures', '');
          s.textContent = insecables(m) + (i < morceaux.length - 1 ? ' ·' : '');
          frag.appendChild(s);
          if (i < morceaux.length - 1) frag.appendChild(document.createTextNode(' '));
        });
        n.parentNode.replaceChild(frag, n);
      } else {
        var u = insecables(t);
        if (u !== t) n.nodeValue = u;
      }
    });
  }
  var style = document.createElement('style');
  style.textContent = '.seg{display:inline-block;max-width:100%;text-indent:0}';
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
    traiter(document.body);
    new MutationObserver(function (liste) {
      liste.forEach(function (m) {
        if (m.type === 'characterData') { if (m.target.parentElement) plusTard(m.target.parentElement); }
        else m.addedNodes.forEach(function (n) { plusTard(n.nodeType === 1 ? n : n.parentElement || document.body); });
      });
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', demarrer); else demarrer();
})();
