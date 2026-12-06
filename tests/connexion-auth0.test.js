// Connexion avec Auth0 (fournisseur « custom:auth0 » de Supabase Auth) : départ PKCE et retour avec le code.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');

const original = fs.readFileSync(path.join(__dirname, '..', 'portal-api.js'), 'utf8');
// Les tests portent sur la connexion activée, quel que soit l'état du bouton dans le site publié.
const source = original.replace(/const AUTH0_ENABLED = (true|false);/, 'const AUTH0_ENABLED = true;');

function monter({ code = source, search = '', hash = '', stocke = {}, reponse = { ok: true, status: 200, body: {} } } = {}) {
  const store = new Map(Object.entries(stocke));
  const appels = [], remplacements = [], navigations = [];
  const context = {
    window: {}, atob: s => Buffer.from(s, 'base64').toString('binary'), btoa: s => Buffer.from(s, 'binary').toString('base64'),
    crypto: webcrypto, TextEncoder, Uint8Array, String,
    sessionStorage: { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) },
    location: { hash, search, origin: 'https://latelier.melec-addict.fr', pathname: '/eleve.html', assign: url => navigations.push(url) },
    history: { replaceState: (a, b, url) => remplacements.push(url) },
    URLSearchParams, Date, Promise, AbortController, setTimeout, clearTimeout, JSON, Math, Number,
    fetch: async (url, options = {}) => {
      appels.push({ url, options });
      return { ok: reponse.ok, status: reponse.status, json: async () => reponse.body };
    }
  };
  vm.createContext(context);
  vm.runInContext(code, context);
  return { api: context.window.MelecPortal, store, appels, remplacements, navigations };
}

test('départ : redirection vers Supabase avec le fournisseur custom:auth0 et un défi PKCE', async () => {
  const { api, store, navigations } = monter();
  await api.signInWithAuth0('eleve.html');
  assert.equal(navigations.length, 1);
  const url = new URL(navigations[0]);
  assert.equal(url.origin + url.pathname, 'https://bcvhuziwdwaorkxqsrch.supabase.co/auth/v1/authorize');
  assert.equal(url.searchParams.get('provider'), 'custom:auth0');
  assert.equal(url.searchParams.get('redirect_to'), 'https://latelier.melec-addict.fr/eleve.html');
  assert.equal(url.searchParams.get('code_challenge_method'), 's256');
  const verifier = store.get('melec-auth0-pkce-v1');
  assert.ok(verifier && verifier.length >= 43);
  const attendu = Buffer.from(await webcrypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))).toString('base64url');
  assert.equal(url.searchParams.get('code_challenge'), attendu);
});

test('retour : le code est échangé et la session Supabase est enregistrée', async () => {
  const { api, store, appels, remplacements } = monter({
    search: '?code=abc', stocke: { 'melec-auth0-pkce-v1': 'verif' },
    reponse: { ok: true, status: 200, body: { access_token: 'a', refresh_token: 'r', expires_in: 3600, user: { id: 'u1' } } }
  });
  await api.oauthReady;
  assert.equal(api.auth0Error(), null);
  assert.equal(appels.length, 1);
  assert.match(appels[0].url, /\/auth\/v1\/token\?grant_type=pkce$/);
  assert.deepEqual(JSON.parse(appels[0].options.body), { auth_code: 'abc', code_verifier: 'verif' });
  const session = JSON.parse(store.get('melec-cloud-session-v1'));
  assert.equal(session.access_token, 'a');
  assert.ok(session.expires_at > Date.now() / 1000);
  assert.equal(store.has('melec-auth0-pkce-v1'), false);
  assert.deepEqual(remplacements, ['/eleve.html']);
});

test('retour en erreur : message en français, aucune session', async () => {
  const { api, store, appels } = monter({ search: '?error=access_denied&error_description=denied', stocke: { 'melec-auth0-pkce-v1': 'v' } });
  await api.oauthReady;
  assert.match(api.auth0Error().message, /annulée ou refusée/);
  assert.equal(appels.length, 0);
  assert.equal(store.has('melec-cloud-session-v1'), false);
});

test('retour sans vérificateur (autre onglet) : connexion refusée proprement', async () => {
  const { api, appels } = monter({ search: '?code=abc' });
  await api.oauthReady;
  assert.match(api.auth0Error().message, /interrompue/);
  assert.equal(appels.length, 0);
});

test('page ouverte normalement : rien à faire', async () => {
  const { api, appels } = monter();
  assert.equal(await api.oauthReady, null);
  assert.equal(api.auth0Error(), null);
  assert.equal(appels.length, 0);
});

test('connexion désactivée : bouton masqué et aucune redirection', async () => {
  const desactive = original.replace(/const AUTH0_ENABLED = (true|false);/, 'const AUTH0_ENABLED = false;');
  const { api, navigations } = monter({ code: desactive });
  assert.equal(api.auth0Enabled, false);
  await assert.rejects(api.signInWithAuth0('eleve.html'), /pas encore activée/);
  assert.equal(navigations.length, 0);
});
