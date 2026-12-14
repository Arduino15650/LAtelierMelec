// Correcteur local des CV et lettres (correcteur-worker.js + Grammalecte) : le moteur tourne tel qu'il
// tourne dans le navigateur (importScripts, chargement synchrone des données) et trouve les fautes
// typiques des élèves, avec des positions exactes dans le texte d'origine.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');

function worker() {
  const sent = [];
  const ctx = {
    console: { log() {}, error() {}, warn() {}, time() {}, timeEnd() {} },
    postMessage: message => sent.push(message),
    XMLHttpRequest: class { open(method, url) { this.url = url; } overrideMimeType() {} send() { this.responseText = fs.readFileSync(path.join(root, this.url), 'utf8'); } }
  };
  ctx.self = ctx;
  ctx.importScripts = (...files) => { for (const file of files) vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), ctx, { filename: file }); };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(root, 'correcteur-worker.js'), 'utf8'), ctx);
  ctx.self.postMessage = ctx.postMessage;
  return { check: texts => { ctx.self.onmessage({ data: { id: 1, texts } }); return sent.pop(); } };
}

test('correcteur local : fautes typiques trouvées, avec la bonne correction', () => {
  const w = worker();
  const texte = 'Je suis rigoureu, j\'ai fais un stage ou j\'ai apris a câbler des tableaux électrique.\nLes élève on travaillé. Ces un métier que j\'aime.';
  const answer = w.check([texte]);
  assert.ifError(answer.error);
  const found = answer.results[0].map(e => [texte.slice(e.start, e.end), e.suggestions[0]]);
  const has = (wrong, fix) => assert.ok(found.some(([w, s]) => w === wrong && s === fix), wrong + ' → ' + fix + ' attendu dans ' + JSON.stringify(found));
  has('rigoureu', 'rigoureux');
  has('fais', 'fait');
  has('apris', 'appris');
  has('a', 'à');
  has('câbler', 'câblé');
  has('électrique', 'électriques');
  has('élève', 'élèves');
  has('Ces', 'C’est');
  // Typographie fine désactivée : ni apostrophe droite ni tiret de liste signalés.
  assert.ok(!found.some(([w]) => w === 'j\''), 'apostrophe droite non signalée');
});

test('correcteur local : texte juste, sigles du métier et listes « - » acceptés', () => {
  const w = worker();
  const texte = '- Câblage de 12 tableaux de logements neufs en PFMP.\n- Habilitation électrique B1V et BR, formation SST.\nJe souhaite progresser dans la domotique.';
  const answer = w.check([texte, '']);
  assert.ifError(answer.error);
  assert.deepEqual(answer.results[0].map(e => texte.slice(e.start, e.end)), []);
  assert.deepEqual(answer.results[1], []);
});

test('correcteur local : chargé seulement par la page élève, rien envoyé au réseau', () => {
  const code = fs.readFileSync(path.join(root, 'correcteur-worker.js'), 'utf8');
  assert.doesNotMatch(code, /fetch\(|XMLHttpRequest|sendBeacon/);
  const outils = fs.readFileSync(path.join(root, 'outils.js'), 'utf8');
  assert.match(outils, /new Worker\('correcteur-worker\.js'\)/);
  assert.ok(fs.existsSync(path.join(root, 'vendor/grammalecte-2.3.0/LICENSE.txt')), 'licence GPL fournie');
});

test('correcteur local : « 1re Bac Pro » et « première Bac Pro » ne sont pas des fautes', () => {
  const w = worker();
  const texte = 'Élève en 1re Bac Pro MELEC. Je suis en première Bac Pro et je prépare un BTS.';
  const answer = w.check([texte]);
  assert.deepEqual(answer.results[0].map(e => texte.slice(e.start, e.end)), []);
});
