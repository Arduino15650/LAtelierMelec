// Conflit de sauvegarde enseignant (cloud-sync.js) : plus de blocage sans issue,
// et un seul onglet actif à la fois dans un même navigateur.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'cloud-sync.js'), 'utf8');
const KEY = 'melec-evaluation-v1';
const PENDING = 'melec-cloud-pending-v1-u1';

function stockage(initial = {}) {
  const m = new Map(Object.entries(initial));
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), m };
}
const attendre = async () => { for (let i = 0; i < 6; i++) await new Promise(r => setImmediate(r)); };

async function monter({ revisionDistante = 5, pendingRevision = 4, canal } = {}) {
  const els = new Map();
  const ecouteurs = new Map();
  const appels = [];
  const telechargements = [];
  const distant = { activities: [{ id: 'a1', title: 'Version en ligne' }], students: [] };
  const localData = { activities: [{ id: 'a1', title: 'Version du poste' }], students: [] };
  const element = id => ({ id, hidden: true, textContent: '', className: '', value: '', disabled: false,
    classList: { add() {}, remove() {}, toggle() {} },
    addEventListener: (type, fn) => ecouteurs.set(id + ':' + type, fn), querySelector: () => element('x') });
  const initial = { [KEY]: JSON.stringify(localData), 'melec-evaluation-owner-v1': 'u1' };
  if (pendingRevision !== null) initial[PENDING] = JSON.stringify({ data: localData, revision: pendingRevision });
  const local = stockage(initial);
  const session = stockage({ 'melec-cloud-session-v1': JSON.stringify({ access_token: 't' }) });
  let rev = revisionDistante;
  const context = {
    localStorage: local, sessionStorage: session, console, Blob: class { constructor(parts) { this.parts = parts; } },
    URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} },
    BroadcastChannel: canal,
    document: {
      getElementById: id => { if (!els.has(id)) els.set(id, element(id)); return els.get(id); },
      querySelector: () => element('q'),
      createElement: () => ({ click() { telechargements.push(this.download); }, remove() {} }),
      body: { classList: { add() {}, remove() {} }, append() {} }, documentElement: { classList: { add() {}, remove() {} } },
      addEventListener() {}, hidden: false
    },
    window: {
      addEventListener() {}, location: { replace() {}, reload() {} },
      MelecPortal: {
        userId: async () => 'u1',
        rest: async (chemin, options = {}) => {
          appels.push({ chemin, methode: options.method || 'GET', corps: options.body });
          if (chemin.startsWith('teacher_accounts')) return [{ user_id: 'u1' }];
          if (chemin.includes('select=data,revision')) return [{ data: distant, revision: rev }];
          if (chemin.includes('select=revision') && !options.method) return [{ revision: rev }];
          if (options.method === 'PATCH') { if (!chemin.includes('revision=eq.' + rev)) return []; rev += 1; return [{ revision: rev }]; }
          return [];
        }
      }
    },
    setTimeout: () => 0, clearTimeout() {}, setInterval() {},
    alert() {}, confirm: () => true,
    state: localData, show() {}, renderHome() {},
    load: () => JSON.parse(local.getItem(KEY)),
    save: () => local.setItem(KEY, JSON.stringify(context.state))
  };
  vm.createContext(context);
  vm.runInContext(source, context);
  await attendre();
  return { context, local, appels, els, ecouteurs, telechargements, gate: () => els.get('cloudGateStatus').textContent };
}

test('conflit à la reconnexion : deux choix proposés au lieu de « contactez-nous »', async () => {
  const { els, gate } = await monter();
  assert.equal(els.get('cloudConflict').hidden, false);
  assert.match(gate(), /Choisissez celle à garder/);
  assert.doesNotMatch(gate(), /contactez/);
});

test('garder la version en ligne : copie du poste téléchargée, file vidée, version en ligne installée', async () => {
  const { ecouteurs, local, telechargements, els } = await monter();
  await ecouteurs.get('cloudKeepCloud:click')();
  await attendre();
  assert.equal(telechargements.length, 1);
  assert.match(telechargements[0], /^latelier-secours-ce-poste-/);
  assert.equal(local.getItem(PENDING), null);
  assert.equal(JSON.parse(local.getItem(KEY)).activities[0].title, 'Version en ligne');
  assert.equal(els.get('cloudConflict').hidden, true);
});

test('garder la version du poste : version en ligne téléchargée puis remplacée à sa révision actuelle', async () => {
  const { ecouteurs, local, telechargements, appels } = await monter();
  await ecouteurs.get('cloudKeepLocal:click')();
  await attendre();
  assert.match(telechargements[0], /^latelier-secours-en-ligne-/);
  const patch = appels.find(a => a.methode === 'PATCH');
  assert.ok(patch.chemin.includes('revision=eq.5'));
  assert.equal(JSON.parse(patch.corps).data.activities[0].title, 'Version du poste');
  assert.equal(JSON.parse(patch.corps).revision, 6);
  assert.equal(local.getItem(PENDING), null);
});

test('un autre onglet ouvre l’espace : cet onglet se met en pause et n’enregistre plus', async () => {
  const canaux = [];
  class Canal { constructor() { canaux.push(this); } postMessage(m) { this.envoye = m; } }
  const { context, els, local } = await monter({ revisionDistante: 4, pendingRevision: null, canal: Canal });
  assert.equal(canaux[0].envoye.type, 'actif', 'onglet ouvert annoncé');
  canaux[0].onmessage({ data: { type: 'actif', userId: 'u1', tabId: 'autre' } });
  assert.equal(els.get('cloudUseHere').hidden, false);
  context.state.activities[0].title = 'Modif dans un onglet en pause';
  context.save();
  assert.equal(local.getItem(PENDING), null, 'aucune version concurrente créée');
});
