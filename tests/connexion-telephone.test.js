// Connexion : messages en français et mot de passe tapé sur un iPhone ou un iPad (ponctuation intelligente).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'portal-api.js'), 'utf8');
function monter(repondre) {
  const envois = [];
  const context = {
    window: {}, atob: s => Buffer.from(s, 'base64').toString('binary'),
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    location: { hash: '', pathname: '/enseignant', search: '' }, history: { replaceState() {} },
    URLSearchParams, Date, Promise, AbortController, setTimeout, clearTimeout, JSON,
    fetch: async (url, options) => { const corps = JSON.parse(options.body); envois.push(corps); return repondre(corps); }
  };
  vm.createContext(context);
  vm.runInContext(source, context);
  return { api: context.window.MelecPortal, envois };
}
const json = (status, body) => ({ ok: status < 400, status, json: async () => body });
const refus = () => json(400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
const session = { access_token: 'a.b.c', refresh_token: 'r', expires_in: 3600 };

test('mot de passe refusé : message en français, code d’origine conservé, un seul essai', async () => {
  const { api, envois } = monter(refus);
  const erreur = await api.signIn('prof@exemple.test', 'secret-simple', '').catch(e => e);
  assert.match(erreur.message, /Adresse e-mail ou mot de passe incorrect/);
  assert.equal(erreur.code, 'invalid_credentials');
  assert.equal(envois.length, 1);
});

test('apostrophe et tiret du clavier iPhone : nouvel essai en ponctuation simple', async () => {
  const { api, envois } = monter(corps => corps.password === "l'atelier-MELEC" ? json(200, session) : refus());
  await api.signIn('prof@exemple.test', 'l’atelier—MELEC', '');
  assert.deepEqual(envois.map(e => e.password), ['l’atelier—MELEC', "l'atelier-MELEC"]);
});

test('adresse e-mail mise en minuscules et sans espaces', async () => {
  const { api, envois } = monter(() => json(200, session));
  await api.signIn('  Prof.Dupont@Exemple.TEST ', 'x', '');
  assert.equal(envois[0].email, 'prof.dupont@exemple.test');
});

test('ancien serveur sans code : le texte anglais est reconnu et traduit', async () => {
  const { api } = monter(() => json(400, { error: 'invalid_grant', error_description: 'Invalid login credentials' }));
  const erreur = await api.signIn('prof@exemple.test', 'x', '').catch(e => e);
  assert.match(erreur.message, /mot de passe incorrect/);
  assert.equal(erreur.code, 'invalid_credentials');
});
