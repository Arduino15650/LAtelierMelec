/* L'Atelier MELEC · Correcteur local des CV et lettres (Grammalecte, dans le navigateur).
   Tourne dans un Worker : aucun texte ne quitte le poste de l'élève.
   Grammalecte 2.3.0 (GPL v3, https://grammalecte.net) : fichiers construits sans modification
   dans vendor/grammalecte-2.3.0/ (voir LISEZ_MOI.txt de ce dossier).
   Message reçu  : { id, texts: [chaîne, …] }
   Message rendu : { id, results: [[{ start, end, kind, rule, message, suggestions }], …] } ou { id, error } */
'use strict';
const BASE = 'vendor/grammalecte-2.3.0/';
let ready = false, spell = null;

function load() {
  if (ready) return;
  importScripts(...['graphspell/helpers.js', 'graphspell/str_transform.js', 'graphspell/char_player.js', 'graphspell/lexgraph_fr.js',
    'graphspell/ibdawg.js', 'graphspell/spellchecker.js', 'text.js', 'graphspell/tokenizer.js', 'fr/conj.js', 'fr/mfsp.js',
    'fr/phonet.js', 'fr/cregex.js', 'fr/gc_options.js', 'fr/gc_functions.js', 'fr/gc_rules.js', 'fr/gc_rules_graph.js', 'fr/gc_engine.js'].map(f => BASE + f));
  /* global helpers, conj, phonet, mfsp, gc_engine */
  conj.init(helpers.loadFile(BASE + 'fr/conj_data.json'));
  phonet.init(helpers.loadFile(BASE + 'fr/phonet_data.json'));
  mfsp.init(helpers.loadFile(BASE + 'fr/mfsp_data.json'));
  gc_engine.load('JavaScript', 'aHSL', BASE + 'graphspell/_dictionaries');
  spell = gc_engine.getSpellChecker();
  if (!spell) throw new Error('dictionnaire introuvable');
  // Réglages pour des CV et lettres saisis au clavier : pas de remarques de typographie fine
  // (apostrophe courbe, tirets des listes « - », format des nombres), que la mise en page gère déjà.
  gc_engine.setOptions(new Map([['apos', false], ['typo', false], ['eepi', false], ['num', false], ['html', false], ['md', false]]));
  ready = true;
}

// Mots de métier et sigles fréquents dans les CV de Bac Pro MELEC, absents du dictionnaire général.
const METIER = new Set(['MELEC', 'PFMP', 'CCF', 'BEP', 'CAP', 'BTS', 'SST', 'PSC1', 'B1V', 'B2V', 'BR', 'BC', 'B0', 'H0', 'H0V', 'BS', 'BE',
  'ICTA', 'IRVE', 'VMC', 'KNX', 'GTB', 'GTC', 'TGBT', 'NF', 'C15-100', 'C18-510', 'CACES', 'Europass', 'Pronote', 'Excel', 'Word', 'PowerPoint',
  'AutoCAD', 'SolidWorks', 'Schneider', 'Legrand', 'Hager', 'domotique', 'Arduino', 'Raspberry', 'LinkedIn', 'Indeed']);

// « Ces » en début de phrase → « C’est », pas « C’EST » : la proposition garde la casse du mot écrit.
function sameCase(wrong, sugg) {
  const capitalized = /^\p{Lu}[\p{Ll}’'-]+$/u.test(wrong);
  return capitalized && sugg.length > 1 && sugg === sugg.toUpperCase() ? sugg.charAt(0) + sugg.slice(1).toLowerCase() : sugg;
}

const DIPLOME = /(^|[^\p{L}])(bac|bts|cap|bep|cqp|mc)([^\p{L}]|$)/iu;

function check(textValue) {
  const out = [];
  const text = String(textValue || '');
  let offset = 0;
  for (const raw of text.split('\n')) {
    const nfc = raw.normalize('NFC'), para = nfc.length === raw.length ? nfc : raw;
    if (para.trim()) {
      const grammar = gc_engine.parse(para, 'FR', false, null, false) || [];
      const taken = [];
      for (const e of grammar) {
        // « 1re Bac Pro », « première Bac Pro » : tournure consacrée des diplômes, pas une faute d'accord.
        if (e.sType === 'gn' && DIPLOME.test(para.slice(e.nStart, e.nEnd) + ' ' + (e.sMessage || ''))) continue;
        taken.push([e.nStart, e.nEnd]);
        out.push({ start: offset + e.nStart, end: offset + e.nEnd, kind: e.sType, rule: e.sRuleId || e.sLineId || '', message: e.sMessage || '', suggestions: (e.aSuggestions || []).slice(0, 5).map(x => sameCase(para.slice(e.nStart, e.nEnd), x)) });
      }
      for (const t of spell.parseParagraph(para)) {
        if (METIER.has(t.sValue) || METIER.has(t.sValue.toUpperCase())) continue;
        if (taken.some(([a, b]) => t.nStart < b && t.nEnd > a)) continue;
        const sugg = [];
        for (const group of spell.suggest(t.sValue, 6)) for (const s of group) if (!sugg.includes(s)) sugg.push(s);
        out.push({ start: offset + t.nStart, end: offset + t.nEnd, kind: 'spell', rule: 'spell', message: 'Mot inconnu du dictionnaire : vérifiez l’orthographe.', suggestions: sugg.slice(0, 4) });
      }
    }
    offset += raw.length + 1;
  }
  return out.sort((a, b) => a.start - b.start);
}

self.onmessage = event => {
  const { id, texts } = event.data || {};
  try {
    load();
    self.postMessage({ id, results: (texts || []).map(check) });
  } catch (error) {
    self.postMessage({ id, error: String(error && error.message || error) });
  }
};
