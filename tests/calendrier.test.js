// Un clic n'importe où dans un champ date ouvre le calendrier (showPicker), sauf champ bloqué.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const racine = path.join(__dirname, '..');
const code = fs.readFileSync(path.join(racine, 'calendrier.js'), 'utf8');

function charger() {
  const ecouteurs = [];
  const document = {
    head: { appendChild() {} },
    createElement: () => ({}),
    addEventListener: (type, fn, capture) => ecouteurs.push({ type, fn, capture })
  };
  vm.runInNewContext(code, { window: {}, document });
  return ecouteurs;
}

function champ(type, options = {}) {
  const c = { tagName: 'INPUT', type, disabled: false, readOnly: false, ouvert: 0, ...options };
  c.getAttribute = () => type;
  c.showPicker = () => { c.ouvert++; if (options.refuse) throw new Error('refusé'); };
  return c;
}

test('le clic sur un champ date ouvre le calendrier', () => {
  const [ecouteur] = charger();
  assert.equal(ecouteur.type, 'click');
  assert.equal(ecouteur.capture, true);
  const c = champ('date');
  ecouteur.fn({ target: c });
  assert.equal(c.ouvert, 1);
});

test('champ désactivé, en lecture seule ou texte : rien ne s’ouvre', () => {
  const [ecouteur] = charger();
  for (const c of [champ('date', { disabled: true }), champ('date', { readOnly: true }), champ('text')]) {
    ecouteur.fn({ target: c });
    assert.equal(c.ouvert, 0);
  }
});

test('un refus du navigateur ne casse rien', () => {
  const [ecouteur] = charger();
  assert.doesNotThrow(() => ecouteur.fn({ target: champ('date', { refuse: true }) }));
  const sansPicker = champ('date'); delete sansPicker.showPicker;
  assert.doesNotThrow(() => ecouteur.fn({ target: sansPicker }));
});

test('les trois pages chargent calendrier.js', () => {
  for (const page of ['index.html', 'enseignant.html', 'eleve.html']) {
    assert.match(fs.readFileSync(path.join(racine, page), 'utf8'), /<script src="calendrier\.js[^"]*"><\/script>/);
  }
});
