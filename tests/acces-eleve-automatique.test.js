// Accès automatique : un élève du registre (NOM, Prénom, CLASSE) est validé dès son e-mail confirmé (PGlite).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let db, n = 0;
const uid = () => `00000000-0000-0000-0000-${String(++n).padStart(12, '0')}`;
const registre = [
  { id: 'r1', name: 'BLONDEL  Pacôme', className: '1MELEC' },
  { id: 'r2', name: 'MARTIN Léa', className: 'TMELEC' },
  { id: 'r3', name: 'DURAND Hugo', className: '1MELEC' }, { id: 'r4', name: 'DURAND Hugo', className: '1MELEC' },
  { id: 'r5', name: 'PETIT Noé', className: '2MELEC' }
];
async function inscription(nom, prenom, classe, confirme = false) {
  const id = uid();
  await db.query(`insert into auth.users(id, email_confirmed_at) values ($1, ${confirme ? 'now()' : 'null'})`, [id]);
  await db.query('insert into public.student_profiles(user_id,last_name,first_name,requested_class) values ($1,$2,$3,$4)', [id, nom, prenom, classe]);
  return id;
}
const confirmer = id => db.query('update auth.users set email_confirmed_at = now() where id = $1', [id]);
const profil = async id => (await db.query('select p.approved_at, p.roster_student_id, c.name classe from public.student_profiles p left join public.teaching_classes c on c.id = p.class_id where user_id = $1', [id])).rows[0];

test.before(async () => {
  const { PGlite } = await import('@electric-sql/pglite');
  db = new PGlite();
  await db.exec(`
    create schema auth; create table auth.users(id uuid primary key, email_confirmed_at timestamptz);
    create table public.teaching_classes(id uuid primary key default gen_random_uuid(), name text);
    create table public.student_profiles(user_id uuid primary key, last_name text, first_name text, requested_class text, class_id uuid,
      approved_at timestamptz, access_until timestamptz, roster_student_id text, blocked_at timestamptz);
    create table public.melec_state(user_id uuid primary key, data jsonb);
    create table public.teacher_accounts(user_id uuid primary key);
    insert into public.teaching_classes(name) values ('1MELEC'), ('TMELEC');`);
  const enseignant = uid();
  await db.query('insert into public.teacher_accounts values ($1)', [enseignant]);
  await db.query('insert into public.melec_state values ($1, $2)', [enseignant, { students: registre }]);
  for (const f of ['20261207110000_acces_eleve_automatique.sql', '20261207180000_registre_enseignant_seulement.sql'])
    await db.exec(fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', f), 'utf8'));
});

test('élève du registre : validé seulement après confirmation de l’e-mail', async () => {
  const id = await inscription('Blondel', 'Pacome', '1 melec');
  assert.equal((await profil(id)).approved_at, null);
  await confirmer(id);
  const p = await profil(id);
  assert.ok(p.approved_at);
  assert.equal(p.roster_student_id, 'r1');
  assert.equal(p.classe, '1MELEC');
});

test('compte créé déjà confirmé : validé tout de suite', async () => {
  const id = await inscription('MARTIN', 'Léa', 'TMELEC', true);
  assert.ok((await profil(id)).approved_at);
});

test('classe différente, inconnu ou homonymes : validation manuelle', async () => {
  for (const [nom, prenom, classe] of [['MARTIN', 'Léa', '1MELEC'], ['INCONNU', 'Paul', '1MELEC'], ['DURAND', 'Hugo', '1MELEC']]) {
    const id = await inscription(nom, prenom, classe);
    await confirmer(id);
    assert.equal((await profil(id)).approved_at, null, nom + ' ' + classe);
  }
});

test('élève déjà associé à un compte validé (doublon) : validation manuelle', async () => {
  const id = await inscription('BLONDEL', 'Pacôme', '1MELEC');
  await confirmer(id);
  assert.equal((await profil(id)).approved_at, null);
});

test('classe absente puis élève ajouté au registre : validé à l’enregistrement du registre', async () => {
  const id = await inscription('PETIT', 'Noé', '2MELEC');
  await confirmer(id);
  assert.equal((await profil(id)).approved_at, null, 'classe 2MELEC pas encore créée');
  await db.exec(`insert into public.teaching_classes(name) values ('2MELEC')`);
  const autre = await inscription('ROUX', 'Inès', 'TMELEC');
  await confirmer(autre);
  await db.query(`update public.melec_state set data = jsonb_set(data, '{students}', (data->'students') || '[{"id":"r6","name":"ROUX Inès","className":"TMELEC"}]'::jsonb)`);
  assert.ok((await profil(id)).approved_at);
  assert.equal((await profil(autre)).roster_student_id, 'r6');
});

test('compte bloqué : jamais validé automatiquement', async () => {
  const id = uid();
  await db.query('insert into auth.users(id) values ($1)', [id]);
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
