// Mes outils : traduction complète d'un CV ou d'une lettre, sans toucher à la mise en forme.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const T = require('../outils-traduction.js');

const window = {};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'outils-rendu.js'), 'utf8'), { window, Intl, Math, Number, String, Array, Date, JSON, Object, Set });
const R = window.MelecOutilsRendu;
const fake = { seen: [], async translate(s) { this.seen.push(s); return 'EN(' + s + ')'; } };

test('les dates et la mention « en cours » sont converties sans traducteur', () => {
  assert.equal(T.convertDate('nov. 2025', 'en'), 'Nov. 2025');
  assert.equal(T.convertDate('juin 2025', 'es'), 'junio 2025');
  assert.equal(T.convertDate('en cours', 'en'), 'present');
  assert.equal(T.convertDate('Depuis sept. 2024', 'en'), 'Since Sept. 2024');
  assert.equal(T.convertDate('12/03/2008', 'en'), '12/03/2008');
});

test('un CV est traduit en entier, la mise en forme et les noms propres restent identiques', async () => {
  const cv = R.newCv({ first: 'Lucas', last: 'Martin' });
  Object.assign(cv, { theme: 'pro', layout: 'lateral', accent: '#123456', headFont: 'times' });
  cv.person.title = 'Électricien en devenir';
  cv.sections.profil.text = 'Élève sérieux.\n\nJe cherche un stage.';
  cv.sections.experiences.items = [{ id: 'a', title: 'Stagiaire', org: 'Dupont Électricité', place: 'Rouen', start: 'nov. 2025', end: 'déc. 2025', desc: '- Câblage de tableaux\n- Pose de gaines' }];
  cv.sections.savoiretre.tags = ['Rigueur', 'Écoute'];
  cv.sections.liens.tags = ['https://exemple.fr'];
  fake.seen = [];
  const out = R.clean('cv', await T.translateDoc('cv', cv, 'en', fake));
  assert.equal(out.lang, 'en');
  for (const k of ['theme', 'layout', 'accent', 'headFont']) assert.equal(out[k], cv[k]);
  assert.deepEqual(out.order, cv.order);
  assert.equal(out.person.first, 'Lucas');
  assert.equal(out.person.title, 'EN(Électricien en devenir)');
  assert.equal(out.sections.profil.text, 'EN(Élève sérieux.)\n\nEN(Je cherche un stage.)');
  const it = out.sections.experiences.items[0];
  assert.equal(it.org, 'Dupont Électricité');
  assert.equal(it.place, 'Rouen');
  assert.equal(it.start, 'Nov. 2025');
  assert.equal(it.desc, '- EN(Câblage de tableaux)\n- EN(Pose de gaines)');
  assert.deepEqual(out.sections.savoiretre.tags, ['Thoroughness', 'EN(Écoute)']);
  assert.deepEqual(out.sections.liens.tags, ['https://exemple.fr']);
  assert.equal(out.sections.formation.items[0].title, 'Vocational Baccalaureate MELEC (Electrical trades and connected environments)');
  assert.equal(out.sections.langues.levels[0].label, 'French');
  assert.equal(out.sections.langues.levels[1].detail, 'A2');
  assert.ok(!fake.seen.includes('Lucas'));
});

test('une lettre est traduite en entier, adresses et entreprise inchangées', async () => {
  const lm = R.newLetter({ first: 'Lina', last: 'Roy' });
  lm.recipient = { company: 'Normandie Énergies', contact: 'Madame Durand', service: 'Ressources humaines', address: '6 rue X', city: '76000 Rouen', country: 'France' };
  lm.object = 'Candidature pour un stage';
  lm.blocks.appel.text = 'Madame, Monsieur,';
  lm.blocks.moi.text = 'Lors de mon stage, j’ai câblé des tableaux.';
  lm.blocks.politesse.text = 'Je vous prie d’agréer, Madame, Monsieur, l’expression de mes salutations distinguées.';
  const out = R.clean('lm', await T.translateDoc('lm', lm, 'en', fake));
  assert.equal(out.recipient.company, 'Normandie Énergies');
  assert.equal(out.recipient.address, '6 rue X');
  assert.equal(out.recipient.service, 'EN(Ressources humaines)');
  assert.equal(out.object, 'EN(Candidature pour un stage)');
  assert.equal(out.blocks.appel.text, 'Dear Sir or Madam,');
  assert.equal(out.blocks.politesse.text, 'Yours faithfully,');
  assert.equal(out.pj, 'Enclosure: CV');
  assert.equal(out.layout, lm.layout);
});

test('sans traducteur dans le navigateur, le message explique quoi faire', async () => {
  await assert.rejects(() => T.browserEngine('en'), /Google Chrome à jour/);
});
