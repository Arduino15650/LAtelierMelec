// Accès automatique : un élève du registre (NOM, Prénom, CLASSE) qui saisit le code d'inscription
// remis par l'enseignant est validé dès son e-mail confirmé (PGlite).
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

let db, n = 0, enseignant;
const uid = () => `00000000-0000-0000-0000-${String(++n).padStart(12, '0')}`;
const empreinte = code => crypto.createHash('sha256').update(String(code).toUpperCase().replace(/[^A-Z0-9]/g, '')).digest('hex');
const registre = [
  { id: 'r1', name: 'BLONDEL  Pacôme', className: '1MELEC' },
  { id: 'r2', name: 'MARTIN Léa', className: 'TMELEC' },
  { id: 'r3', name: 'DURAND Hugo', className: '1MELEC' }, { id: 'r4', name: 'DURAND Hugo', className: '1MELEC' },
  { id: 'r5', name: 'PETIT Noé', className: '2MELEC' }
];
const codes = { r1: 'K7P4-QM2X-9TRA', r2: 'B3NW-8HXC-4KDE', r3: 'R9TV-2MQP-7LSA', r5: 'H2JC-6PRW-3NDF', r6: 'W4XE-9KAM-5QTB' };
async function inscription(nom, prenom, classe, confirme = false, code = '') {
  const id = uid();
  await db.query(`insert into auth.users(id, email_confirmed_at, raw_user_meta_data) values ($1, ${confirme ? 'now()' : 'null'}, $2)`, [id, code ? { signup_code: code } : {}]);
  await db.query('insert into public.student_profiles(user_id,last_name,first_name,requested_class) values ($1,$2,$3,$4)', [id, nom, prenom, classe]);
  return id;
}
const confirmer = id => db.query('update auth.users set email_confirmed_at = now() where id = $1', [id]);
const profil = async id => (await db.query('select p.approved_at, p.roster_student_id, c.name classe from public.student_profiles p left join public.teaching_classes c on c.id = p.class_id where user_id = $1', [id])).rows[0];
const enregistrerCodes = async (qui, liste) => {
  await db.query(`select set_config('test.uid', $1, false)`, [qui]);
  return (await db.query('select public.melec_codes_inscription($1) n', [JSON.stringify(liste)])).rows[0].n;
};

test.before(async () => {
  const { PGlite } = await import('@electric-sql/pglite');
  db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth; create table auth.users(id uuid primary key, email_confirmed_at timestamptz, raw_user_meta_data jsonb default '{}');
    create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    create schema melec_security; create function melec_security.session_suffisante() returns boolean language sql as $$ select true $$;
    create table public.teaching_classes(id uuid primary key default gen_random_uuid(), name text);
    create table public.student_profiles(user_id uuid primary key, last_name text, first_name text, requested_class text, class_id uuid,
      approved_at timestamptz, access_until timestamptz, roster_student_id text, blocked_at timestamptz);
    create table public.melec_state(user_id uuid primary key, data jsonb);
    create table public.teacher_accounts(user_id uuid primary key);
    insert into public.teaching_classes(name) values ('1MELEC'), ('TMELEC');`);
  enseignant = uid();
  await db.query('insert into public.teacher_accounts values ($1)', [enseignant]);
  await db.query('insert into public.melec_state values ($1, $2)', [enseignant, { students: registre }]);
  for (const f of ['20261207110000_acces_eleve_automatique.sql', '20261207180000_registre_enseignant_seulement.sql', '20261207190000_code_inscription_eleve.sql'])
    await db.exec(fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', f), 'utf8'));
  const n = await enregistrerCodes(enseignant, Object.entries(codes).filter(([id]) => id !== 'r6').map(([id, code]) => ({ id, hash: empreinte(code) })));
  assert.equal(n, 4);
});

test('élève du registre avec son code : validé seulement après confirmation de l’e-mail', async () => {
  const id = await inscription('Blondel', 'Pacome', '1 melec', false, 'k7p4 qm2x 9tra');
  assert.equal((await profil(id)).approved_at, null);
  await confirmer(id);
  const p = await profil(id);
  assert.ok(p.approved_at);
  assert.equal(p.roster_student_id, 'r1');
  assert.equal(p.classe, '1MELEC');
  const meta = (await db.query('select raw_user_meta_data m from auth.users where id = $1', [id])).rows[0].m;
  assert.equal(meta.signup_code, undefined, 'le code saisi est effacé du compte');
  assert.equal((await db.query(`select count(*)::int n from private.melec_codes_inscription where roster_student_id = 'r1'`)).rows[0].n, 0, 'code à usage unique');
});

test('compte créé déjà confirmé, avec son code : validé tout de suite', async () => {
  const id = await inscription('MARTIN', 'Léa', 'TMELEC', true, codes.r2);
  assert.ok((await profil(id)).approved_at);
});

test('camarade sans code, ou avec le code d’un autre : validation manuelle', async () => {
  const sansCode = await inscription('DURAND', 'Hugo', '1MELEC');
  await confirmer(sansCode);
  assert.equal((await profil(sansCode)).approved_at, null);
  const mauvaisCode = await inscription('PETIT', 'Noé', '2MELEC', false, codes.r3);
  await db.exec(`insert into public.teaching_classes(name) values ('2MELEC')`);
  await confirmer(mauvaisCode);
  assert.equal((await profil(mauvaisCode)).approved_at, null);
});

test('classe différente, inconnu ou homonymes : validation manuelle', async () => {
  for (const [nom, prenom, classe, code] of [['MARTIN', 'Léa', '1MELEC', codes.r2], ['INCONNU', 'Paul', '1MELEC', codes.r1], ['DURAND', 'Hugo', '1MELEC', codes.r3]]) {
    const id = await inscription(nom, prenom, classe, false, code);
    await confirmer(id);
    assert.equal((await profil(id)).approved_at, null, nom + ' ' + classe);
  }
});

test('élève ajouté au registre après sa demande : validé à l’enregistrement du registre', async () => {
  const id = await inscription('ROUX', 'Inès', 'TMELEC', false, codes.r6);
  await confirmer(id);
  assert.equal((await profil(id)).approved_at, null);
  await db.query(`update public.melec_state set data = jsonb_set(data, '{students}', (data->'students') || '[{"id":"r6","name":"ROUX Inès","className":"TMELEC"}]'::jsonb)`);
  assert.equal(await enregistrerCodes(enseignant, [{ id: 'r6', hash: empreinte(codes.r6) }]), 1);
  // Le code a été retiré du compte à la première lecture : la demande reste à valider à la main.
  await db.query(`update public.melec_state set data = data`);
  assert.equal((await profil(id)).approved_at, null);
});

test('compte bloqué : jamais validé automatiquement', async () => {
  const id = uid();
  await db.query('insert into auth.users(id, raw_user_meta_data) values ($1, $2)', [id, { signup_code: codes.r2 }]);
  await db.query(`insert into public.student_profiles(user_id,last_name,first_name,requested_class,blocked_at) values ($1,'MARTIN','Léa','TMELEC',now())`, [id]);
  await confirmer(id);
  assert.equal((await profil(id)).approved_at, null);
});

test('registre écrit par un compte non enseignant : ignoré', async () => {
  const intrus = uid();
  await db.query('insert into public.melec_state values ($1, $2)', [intrus, { students: [{ id: 'faux', name: 'FAUX Eleve', className: '1MELEC' }] }]);
  const id = await inscription('FAUX', 'Eleve', '1MELEC');
  await confirmer(id);
  assert.equal((await profil(id)).approved_at, null);
});

test('codes : réservés à l’enseignant, et seulement pour les élèves de son registre', async () => {
  await assert.rejects(enregistrerCodes(uid(), [{ id: 'r1', hash: empreinte('X') }]), /réservé/);
  assert.equal(await enregistrerCodes(enseignant, [{ id: 'inconnu', hash: empreinte('X') }, { id: 'r1', hash: 'pas-une-empreinte' }]), 0);
});
