// Mes outils : lecture d'un CV ou d'une lettre importés (PDF, Word) par l'élève.
const test = require('node:test');
const assert = require('node:assert/strict');
const I = require('../outils-import.js');

const L = (t, o = {}) => ({ text: t, size: o.s || 11, bold: !!o.b, gap: !!o.g, x: o.x || 0 });

test('un CV classique est découpé en identité, rubriques et éléments datés', () => {
  const cv = I.parseCv([
    L('Lucas MARTIN', { s: 24, b: true }), L('Élève en terminale Bac Pro MELEC – recherche apprentissage'),
    L('06 12 34 56 78 | lucas.martin@gmail.com | 12 rue des Lilas, 76000 Rouen'), L('17 ans · Permis B en cours'),
    L('PROFIL', { b: true, g: true }), L('Élève sérieux et motivé, je souhaite poursuivre en BTS Électrotechnique'), L('en alternance dans une entreprise du secteur tertiaire.'),
    L('EXPÉRIENCES PROFESSIONNELLES', { b: true, g: true }),
    L('Électricien stagiaire (PFMP)', { b: true }), L('SPIE Industrie – Le Havre'), L('Janvier 2025 - Février 2025'), L('• Câblage d’armoires électriques'), L('• Mise en service de variateurs'),
    L('Septembre 2024 – Octobre 2024 Stage d’électricien bâtiment', { b: true, g: true }), L('Dupont Électricité, Rouen'), L('- Pose de gaines et tirage de câbles'),
    L('FORMATION', { b: true, g: true }), L('2023 – 2026 Bac Pro MELEC'), L('Lycée Colbert | Le Petit-Quevilly'), L('2023 Diplôme national du brevet'), L('Collège Jean Moulin, Rouen'),
    L('COMPÉTENCES', { b: true, g: true }), L('• Lecture de schémas • Câblage • Consignation'), L('• Domotique KNX'),
    L('LANGUES', { b: true, g: true }), L('Anglais : B1'), L('Espagnol (notions)'), L('Français : langue maternelle'),
    L("CENTRES D'INTÉRÊT", { b: true, g: true }), L('Football en club, Jeux vidéo, Bricolage électronique'),
    L('Qualités', { b: true, g: true }), L('Rigueur · Ponctualité · Esprit d’équipe')
  ]);
  assert.deepEqual([cv.person.first, cv.person.last, cv.person.email, cv.person.phone, cv.person.city], ['Lucas', 'MARTIN', 'lucas.martin@gmail.com', '06 12 34 56 78', '76000 Rouen']);
  assert.match(cv.sections.profil.text, /^Élève sérieux.*tertiaire\.$/);
  const [a, b] = cv.sections.experiences.items;
  assert.deepEqual([a.title, a.org, a.place, a.start, a.end], ['Électricien stagiaire (PFMP)', 'SPIE Industrie', 'Le Havre', 'janvier 2025', 'février 2025']);
  assert.equal(a.desc, '- Câblage d’armoires électriques\n- Mise en service de variateurs');
  assert.deepEqual([b.title, b.org, b.place], ['Stage d’électricien bâtiment', 'Dupont Électricité', 'Rouen']);
  assert.deepEqual(cv.sections.formation.items.map(i => i.title), ['Bac Pro MELEC', 'Diplôme national du brevet']);
  assert.deepEqual(cv.sections.competences.levels.map(l => l.label), ['Lecture de schémas', 'Câblage', 'Consignation', 'Domotique KNX']);
  assert.deepEqual(cv.sections.permis.tags, ['Permis B en cours']);
  assert.deepEqual(cv.sections.langues.levels.map(l => [l.label, l.level]), [['Anglais', 3], ['Espagnol', 2], ['Français', 5]]);
  assert.deepEqual(cv.sections.savoiretre.tags, ['Rigueur', 'Ponctualité', 'Esprit d’équipe']);
  assert.deepEqual(cv.sections.interets.tags, ['Football en club', 'Jeux vidéo', 'Bricolage électronique']);
});

test('mise en page en colonnes : nom en bas de lecture, titre sur deux lignes, éléments coupés en fin de ligne', () => {
  const cv = I.parseCv([
    L('ines.moreau@gmail.com', { s: 8.6, g: true }),
    L('COMPÉTENCES', { s: 10.1, g: true }), L('TECHNIQUES', { s: 10.1 }), L('Câblage de tableaux', { s: 9, g: true }),
    L('HABILITATIONS', { s: 10.1, g: true }), L('Sauveteur secouriste du travail', { s: 9.3, g: true }), L('(SST)', { s: 9.3 }),
    L('LANGUES', { s: 10.1, g: true }), L('Français', { s: 9, g: true }), L('Langue maternelle', { s: 8.2, x: .19 }), L('Anglais', { s: 9, g: true }), L('A2', { s: 8.2, x: .29 }),
    L('PERMIS ET MOBILITÉ', { s: 10.1, g: true }), L('Permis AM', { s: 9.3, g: true }), L('Mobile sur l’agglomération en', { s: 9.3 }), L('transports', { s: 9.3 }),
    L('INÈS MOREAU', { s: 24, g: true, x: .38 }), L('Élève en 1re Bac Pro MELEC', { s: 10.9, x: .38 }), L('recherche PFMP de 6 semaines', { s: 10.9, x: .38 }),
    L('FORMATION', { s: 10.1, g: true, x: .4 }),
    L('Bac Pro MELEC', { s: 9.7, g: true, x: .38 }), L('2025 – en cours', { s: 8.6, x: .86 }), L('Lycée professionnel · Rouen', { s: 9, x: .38 }),
    L('Diplôme national du brevet', { s: 9.7, g: true, x: .38 }), L('2025', { s: 8.6, x: .92 }), L('Collège · Rouen', { s: 9, x: .38 })
  ]);
  assert.deepEqual([cv.person.first, cv.person.last], ['Inès', 'MOREAU']);
  assert.equal(cv.person.title, 'Élève en 1re Bac Pro MELEC · recherche PFMP de 6 semaines');
  assert.deepEqual(cv.sections.competences.levels.map(l => l.label), ['Câblage de tableaux']);
  assert.deepEqual(cv.sections.habilitations.tags, ['Sauveteur secouriste du travail (SST)']);
  assert.deepEqual(cv.sections.permis.tags, ['Permis AM', 'Mobile sur l’agglomération en transports']);
  assert.deepEqual(cv.sections.langues.levels.map(l => [l.label, l.level, l.detail]), [['Français', 5, 'Langue maternelle'], ['Anglais', 2, 'A2']]);
  assert.deepEqual(cv.sections.formation.items.map(i => [i.title, i.org, i.place, i.start, i.end]),
    [['Bac Pro MELEC', 'Lycée professionnel', 'Rouen', '2025', 'en cours'], ['Diplôme national du brevet', 'Collège', 'Rouen', '2025', '']]);
});

test('une lettre est découpée en expéditeur, destinataire, objet et paragraphes', () => {
  const lm = I.parseLetter([
    L('Lina TEST'), L('6 rue Saint Hélier'), L('76360 Barentin'), L('06 12 34 56 78'), L('lina.test@gmail.com'),
    L('Normandie Énergies Services', { g: true, x: .6 }), L('Service des ressources humaines', { x: .6 }), L('12 rue des Docks', { x: .6 }), L('76600 Le Havre', { x: .6 }),
    L('Barentin, le 11 décembre 2026', { g: true, x: .6 }),
    L('Objet : Demande de stage (PFMP) du 4 mai au 12 juin', { g: true }),
    L('Madame, Monsieur,', { g: true }),
    L('Élève en première Bac Pro MELEC, je recherche une entreprise d’accueil pour ma période de formation.', { g: true }),
    L('Votre entreprise réalise des installations électriques de qualité, c’est l’environnement idéal pour progresser.', { g: true }),
    L('Lors de ma première PFMP, j’ai câblé huit tableaux.', { g: true }), L('Je suis titulaire des habilitations B1V et BR.'),
    L('Je serais heureux de vous rencontrer lors d’un entretien à la date qui vous conviendra.', { g: true }),
    L('Je vous prie d’agréer, Madame, Monsieur, l’expression de mes salutations distinguées.', { g: true }),
    L('Lina TEST', { g: true }), L('Pièce jointe : CV', { g: true })
  ]);
  assert.deepEqual([lm.person.first, lm.person.last, lm.person.city], ['Lina', 'TEST', '76360 Barentin']);
  assert.deepEqual([lm.recipient.company, lm.recipient.service, lm.recipient.city], ['Normandie Énergies Services', 'Service des ressources humaines', '76600 Le Havre']);
  assert.equal(lm.object, 'Demande de stage (PFMP) du 4 mai au 12 juin');
  assert.deepEqual([lm.place, lm.date, lm.pj], ['Barentin', '11 décembre 2026', 'Pièce jointe : CV']);
  assert.equal(lm.blocks.appel, 'Madame, Monsieur,');
  assert.match(lm.blocks.accroche, /^Élève en première/);
  assert.match(lm.blocks.vous, /^Votre entreprise/);
  assert.equal(lm.blocks.moi, 'Lors de ma première PFMP, j’ai câblé huit tableaux. Je suis titulaire des habilitations B1V et BR.');
  assert.match(lm.blocks.conclusion, /entretien/);
  assert.match(lm.blocks.politesse, /salutations distinguées\.$/);
});

test('les coordonnées sont reconnues séparément sur une même ligne', () => {
  const c = I.contactParts([{ text: 'lucas@exemple.fr – 06 12 34 56 78 – 12 rue des Lilas, 76000 Rouen' }]);
  assert.equal(c.email, 'lucas@exemple.fr');
  assert.equal(c.phone, '06 12 34 56 78');
});
