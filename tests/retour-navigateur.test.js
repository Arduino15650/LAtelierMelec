'use strict';
// Espace enseignant : le bouton « précédent » du navigateur (ou le geste retour du téléphone)
// réaffiche la rubrique précédente au lieu de quitter l'espace.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function monter() {
  const classes = new Set();
  const classList = { contains: c => classes.has(c), toggle: (c, on) => (on ?? !classes.has(c)) ? classes.add(c) : classes.delete(c), add: c => classes.add(c), remove: c => classes.delete(c) };
  const vues = new Set(['activitiesView', 'studentsView', 'resultsView', 'suiviView', 'teachingView']);
  const listeners = {};
  const url = new URL('https://latelier.melec-addict.fr/enseignant');
  const entrees = [url.href]; let pos = 0;
  const location = { get href() { return url.href; }, get hash() { return url.hash; }, get pathname() { return url.pathname; }, get search() { return url.search; } };
  const history = {
    state: null,
    replaceState(s, _t, u) { url.href = new URL(u, url).href; entrees[pos] = url.href; },
    pushState(s, _t, u) { url.href = new URL(u, url).href; entrees.splice(pos + 1); entrees.push(url.href); pos++; },
    back() { if (pos > 0) { pos--; url.href = entrees[pos]; (listeners.popstate || []).forEach(f => f({})); } },
    forward() { if (pos < entrees.length - 1) { pos++; url.href = entrees[pos]; (listeners.popstate || []).forEach(f => f({})); } }
  };
  const affiche = [];
  const button = { removeAttribute() {}, setAttribute() {}, addEventListener() {} };
  const context = {
    location, history,
    document: { body: { classList }, getElementById: id => id === 'appBackButton' ? button : (vues.has(id) ? {} : null), querySelector: () => null, addEventListener(t, f) { (listeners['doc:' + t] ||= []).push(f); } },
    MutationObserver: class { observe() {} },
    scrollTo() {},
    addEventListener(t, f) { (listeners[t] ||= []).push(f); }
  };
  context.window = context;
  // Comme home.js : chaque rubrique remplace l'adresse (#vue) sans créer d'entrée d'historique.
  context.show = name => { affiche.push(name); history.replaceState(null, '', location.pathname + (name === 'home' ? '' : '#' + name)); };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'retour.js'), 'utf8'), context);
  return { context, history, affiche, entrees: () => entrees.length, cliquer: cible => (listeners['doc:click'] || []).forEach(f => f({ target: cible })) };
}

test('chaque rubrique ouverte crée une entrée et le retour navigateur la réaffiche', () => {
  const { context, history, affiche, entrees } = monter();
  context.show('students');
  context.show('results');
  assert.strictEqual(entrees(), 3);
  history.back();
  assert.strictEqual(affiche.at(-1), 'students');
  assert.strictEqual(context.location.hash, '#students');
  history.back();
  assert.strictEqual(affiche.at(-1), 'home');
});

test('le retour navigateur ne crée pas de nouvelle entrée et consomme l’étape du bouton « Retour »', () => {
  const { context, history, entrees } = monter();
  context.show('students');
  context.show('results');
  assert.strictEqual(context.MelecRetour.size, 2);
  history.back();
  assert.strictEqual(entrees(), 3);
  assert.strictEqual(context.MelecRetour.size, 1);
});

test('adresse inconnue ou espace verrouillé : rien n’est affiché', () => {
  const { context, history, affiche } = monter();
  context.show('students');
  context.history.replaceState(null, '', '/enseignant#access_token=x');
  context.show('results');
  const avant = affiche.length;
  history.back();
  assert.strictEqual(affiche.length, avant);
  context.document.body.classList.add('cloud-locked');
  history.back();
  assert.strictEqual(affiche.length, avant);
});

test('après « suivant » puis le bouton « Retour » du site, on revient à la rubrique précédente', () => {
  const { context, history, affiche } = monter();
  context.show('students');
  context.show('results');
  history.back();
  history.forward();
  assert.strictEqual(affiche.at(-1), 'results');
  assert.strictEqual(context.MelecRetour.size, 2);
  context.MelecRetour.back();
  assert.strictEqual(affiche.at(-1), 'students');
});

test('retour navigateur depuis l’accueil vers une rubrique : le bouton « Retour » du site reste disponible', () => {
  const { context, history } = monter();
  context.show('students');
  context.show('home');
  history.back();
  assert.strictEqual(context.location.hash, '#students');
  assert.strictEqual(context.MelecRetour.size, 1);
});

// Onglets internes (Magasin, espace élève…) : « Retour » rouvre l'onglet précédent.
function onglets(noms) {
  const groupe = { boutons: [] };
  for (const nom of noms) {
    const attrs = {};
    const b = {
      id: nom, textContent: nom, classList: { contains: c => c === 'active' && groupe.actif === b },
      getAttribute: a => attrs[a] ?? null, hasAttribute: a => a in attrs, isConnected: true,
      closest: sel => sel.includes('teach-tabs') ? groupe : (sel.includes('su-tabs') ? null : b),
      click: null
    };
    groupe.boutons.push(b);
  }
  groupe.querySelectorAll = () => groupe.boutons;
  groupe.actif = groupe.boutons[0];
  return groupe;
}

test('changer d’onglet crée une étape ; « Retour » rouvre l’onglet précédent', () => {
  const { context, cliquer } = monter();
  const g = onglets(['Magasin', 'Inventaires']);
  for (const b of g.boutons) b.click = () => { cliquer(b); g.actif = b; };
  g.boutons[1].click();
  assert.strictEqual(context.MelecRetour.size, 1);
  context.MelecRetour.back();
  assert.strictEqual(g.actif.id, 'Magasin');
  assert.strictEqual(context.MelecRetour.size, 0);
});

test('logo, titre ou pastille « Accueil » : l’historique est gardé et « Retour » ramène à la page quittée', () => {
  const { context, affiche, entrees } = monter();
  context.show('students');
  context.show('results');
  context.show('home');
  // Une entrée de plus dans l'historique du navigateur, rien n'est remplacé ni effacé.
  assert.strictEqual(entrees(), 4);
  assert.ok(context.MelecRetour.size > 0);
  assert.ok(context.document.body.classList.contains('retour-actif'));
  context.MelecRetour.back();
  assert.strictEqual(affiche.at(-1), 'results');
  context.MelecRetour.back();
  assert.strictEqual(affiche.at(-1), 'students');
});

test('le retour navigateur depuis l’accueil atteint par le logo réaffiche la page quittée', () => {
  const { context, history, affiche } = monter();
  context.show('students');
  context.show('home');
  history.back();
  assert.strictEqual(affiche.at(-1), 'students');
  assert.strictEqual(context.location.hash, '#students');
});
