// Accès élèves : session partagée entre onglets et « Mot de passe oublié ».
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'portal-api.js'), 'utf8');

function onglet(session, reponse) {
  const appels = [];
  let stocke = JSON.stringify(session);
  const context = {
    window: {}, atob: s => Buffer.from(s, 'base64').toString('binary'), BroadcastChannel: Canal,
    sessionStorage: { getItem: () => stocke, setItem: (k, v) => { stocke = v; }, removeItem() { stocke = null; } },
    location: { hash: '', pathname: '/eleve.html', search: '', origin: 'https://latelier.example' }, history: { replaceState() {} },
    URLSearchParams, Date, Promise, AbortController, setTimeout, clearTimeout, JSON,
    fetch: async (url, options) => { appels.push({ url, body: options && options.body }); return { ok: true, status: 200, json: async () => reponse }; }
  };
  vm.createContext(context);
  vm.runInContext(source, context);
  return { api: context.window.MelecPortal, appels, session: () => JSON.parse(stocke) };
}
const canaux = [];
class Canal extends BroadcastChannel { constructor(n) { super(n); canaux.push(this); } }
test.after(() => canaux.forEach(c => c.close()));
const pause = ms => new Promise(r => setTimeout(r, ms));

test('un onglet qui renouvelle la session la transmet aux autres onglets', async () => {
  const expiree = { access_token: 'a1', refresh_token: 'r1', expires_at: Math.floor(Date.now() / 1000) - 10 };
  const neuve = { access_token: 'a2', refresh_token: 'r2', expires_at: Math.floor(Date.now() / 1000) + 3600 };
  const a = onglet(expiree, neuve), b = onglet(expiree, neuve);
  assert.equal(await a.api.token(), 'a2');
  await pause(50);
  assert.equal(b.session().refresh_token, 'r2');
  assert.equal(await b.api.token(), 'a2');
  assert.equal(b.appels.length, 0, 'le second onglet ne réutilise pas l’ancien jeton');
});

test('« Mot de passe oublié » renvoie vers la page élève', async () => {
  const a = onglet(null, {});
  await a.api.recoverPassword('  Eleve@Lycee.FR ');
  assert.match(a.appels[0].url, /\/auth\/v1\/recover\?redirect_to=https%3A%2F%2Flatelier\.example%2Feleve\.html$/);
  assert.equal(JSON.parse(a.appels[0].body).email, 'eleve@lycee.fr');
});
