// Purge complète d'une classe : inventaire, sauvegarde, confirmation et suppression limitée à la classe (PGlite).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let db, n = 0;
const uid = () => `00000000-0000-0000-0000-${String(++n).padStart(12, '0')}`;
const prof = uid(), autreProf = uid();
const tmelec = uid(), premiere = uid();
const eleves = {};
const appel = async (qui, ...args) => {
  await db.query(`select set_config('test.uid', $1, false)`, [qui]);
  return (await db.query('select public.melec_purge_classe($1, $2, $3) r', args)).rows[0].r;
};
const compte = async table => Number((await db.query(`select count(*) n from ${table}`)).rows[0].n);

test.before(async () => {
  const { PGlite } = await import('@electric-sql/pglite');
  db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth; create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz, raw_user_meta_data jsonb default '{}');
    create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    create schema melec_security; create function melec_security.session_suffisante() returns boolean language sql as $$ select current_setting('test.aal', true) is distinct from 'aal1' $$;
    create schema private;
    create function private.melec_normalise(valeur text) returns text language sql immutable as $$
      select lower(regexp_replace(regexp_replace(normalize(coalesce(valeur, ''), NFD), '[\\u0300-\\u036f]', '', 'g'), '[^a-zA-Z0-9]', '', 'g')) $$;
    create table private.melec_codes_inscription(roster_student_id text primary key, code_hash text);
    create table public.teacher_accounts(user_id uuid primary key);
    create table public.teaching_classes(id uuid primary key, name text);
    create table public.melec_state(user_id uuid primary key, data jsonb);
    create table public.student_profiles(user_id uuid primary key references auth.users(id) on delete cascade, last_name text, first_name text,
      requested_class text, class_id uuid, approved_at timestamptz, roster_student_id text, blocked_at timestamptz);
    create table public.learning_items(id uuid primary key, class_id uuid, kind text, title text);
    create table public.tp_assignments(id uuid primary key default gen_random_uuid(), tp_id uuid, student_id uuid references public.student_profiles(user_id));
    create table public.tp_document_responses(student_id uuid references public.student_profiles(user_id), asset_id uuid, tp_id uuid, answers jsonb);
    create table public.student_quotes(id uuid primary key default gen_random_uuid(), student_id uuid references auth.users(id) on delete cascade);
    create table public.student_career_docs(id uuid primary key default gen_random_uuid(), student_id uuid references auth.users(id) on delete cascade, data jsonb default '{}');
    create table public.pfmp_reports(id uuid primary key default gen_random_uuid(), student_id uuid references auth.users(id) on delete cascade);
    create table public.pfmp_reservations(company_id uuid primary key default gen_random_uuid(), student_id uuid references auth.users(id) on delete cascade, report_id uuid references public.pfmp_reports(id) on delete cascade);
    create table public.pfmp_followups(student_id uuid primary key references auth.users(id) on delete cascade);
    create table public.store_counts(id uuid primary key default gen_random_uuid(), student_id uuid references auth.users(id) on delete cascade);
    create table public.contact_messages(id serial primary key, class_name text, comment text);`);
  await db.query('insert into public.teacher_accounts values ($1), ($2)', [prof, autreProf]);
  await db.query('insert into public.teaching_classes values ($1, $2), ($3, $4)', [tmelec, 'TMELEC', premiere, '1MELEC']);
  await db.query('insert into public.melec_state values ($1, $2)', [prof, { students: [
    { id: 'r1', name: 'MARTIN Léa', className: 'TMELEC' }, { id: 'r2', name: 'DURAND Hugo', className: 'T MELEC' },
    { id: 'r3', name: 'PETIT Noé', className: '1MELEC' }] }]);
  const eleve = async (cle, classe, roster, demande, valide = true) => {
    const id = eleves[cle] = uid();
    await db.query('insert into auth.users(id, email) values ($1, $2)', [id, cle + '@exemple.fr']);
    await db.query('insert into public.student_profiles values ($1, $2, $3, $4, $5, $6, $7, null)', [id, cle, 'X', demande, classe, valide ? new Date() : null, roster]);
    await db.query('insert into public.tp_assignments(tp_id, student_id) values ($1, $2)', [uid(), id]);
    await db.query('insert into public.tp_document_responses values ($1, $2, $3, $4)', [id, uid(), uid(), {}]);
    await db.query('insert into public.student_quotes(student_id) values ($1)', [id]);
    await db.query('insert into public.student_career_docs(student_id) values ($1), ($1)', [id]);
    const r = (await db.query('insert into public.pfmp_reports(student_id) values ($1) returning id', [id])).rows[0].id;
    await db.query('insert into public.pfmp_reservations(student_id, report_id) values ($1, $2)', [id, r]);
    await db.query('insert into public.pfmp_followups values ($1)', [id]);
    await db.query('insert into public.store_counts(student_id) values ($1)', [id]);
  };
  await eleve('martin', tmelec, 'r1', 'TMELEC');
  await eleve('durand', null, 'r2', 'Terminale');          // relié par le registre seulement
  await eleve('demande', null, null, 't-melec', false);    // demande non validée pour cette classe
  await eleve('petit', premiere, 'r3', '1MELEC');          // autre classe : jamais touché
  await db.query('insert into private.melec_codes_inscription values ($1, $2), ($3, $4)', ['r1', 'a', 'r3', 'b']);
  await db.query(`insert into public.contact_messages(class_name, comment) values ('TMELEC', 'x'), ('1MELEC', 'y')`);
  await db.query('insert into public.learning_items values ($1, $2, $3, $4)', [uid(), tmelec, 'tp', 'TP CCF tableau']);
  await db.exec(fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', '20261211200000_purge_classe.sql'), 'utf8'));
});

test('réservée à l’enseignant avec Authenticator validé', async () => {
  await assert.rejects(appel(eleves.martin, 'TMELEC', 'inventaire', ''), /réservée/);
  await db.query(`select set_config('test.aal', 'aal1', false)`);
  await assert.rejects(appel(prof, 'TMELEC', 'inventaire', ''), /réservée/);
  await db.query(`select set_config('test.aal', '', false)`);
});

test('inventaire : compte sans rien supprimer, élèves de la classe seulement', async () => {
  const bilan = await appel(prof, 'tmelec', 'inventaire', '');
  assert.equal(bilan.comptes, 3);
  assert.equal(bilan.eleves_registre, 2);
  assert.equal(bilan.cv_lettres, 6);
  assert.equal(bilan.inventaires_magasin, 3);
  assert.equal(bilan.messages, 1);
  assert.equal(bilan.codes_inscription, 1);
  assert.equal(await compte('auth.users'), 4);
});

test('sauvegarde : copie complète avec les adresses', async () => {
  const copie = await appel(prof, 'TMELEC', 'sauvegarde', '');
  assert.equal(copie.comptes.length, 3);
  assert.ok(copie.comptes.every(c => c.email.endsWith('@exemple.fr')));
  assert.equal(copie.devis.length, 3);
  assert.equal(copie.messages.length, 1);
  assert.equal(await compte('public.student_quotes'), 4);
});

test('purge refusée sans le nom exact de la classe', async () => {
  await assert.rejects(appel(prof, 'TMELEC', 'purger', '1MELEC'), /Confirmation incorrecte/);
  await assert.rejects(appel(prof, 'TMELEC', 'purger', ''), /Confirmation incorrecte/);
  assert.equal(await compte('auth.users'), 4);
});

test('purge : tout ce qui concerne les élèves de la classe disparaît, le reste est intact', async () => {
  const bilan = await appel(prof, 'TMELEC', 'purger', 'TMELEC');
  assert.equal(bilan.comptes, 3);
  const restants = (await db.query('select id from auth.users')).rows.map(r => r.id);
  assert.deepEqual(restants, [eleves.petit]);
  for (const t of ['public.student_profiles', 'public.tp_assignments', 'public.tp_document_responses', 'public.student_quotes',
    'public.pfmp_reports', 'public.pfmp_reservations', 'public.pfmp_followups', 'public.store_counts'])
    assert.equal(await compte(t), 1, t);
  assert.equal(await compte('public.student_career_docs'), 2);
  assert.deepEqual((await db.query('select roster_student_id from private.melec_codes_inscription')).rows, [{ roster_student_id: 'r3' }]);
  assert.deepEqual((await db.query('select class_name from public.contact_messages')).rows, [{ class_name: '1MELEC' }]);
  // Contenu pédagogique conservé : TP (dont CCF) et classe en ligne.
  assert.equal(await compte('public.learning_items'), 1);
  assert.equal(await compte('public.teaching_classes'), 2);
  assert.equal(await compte('public.melec_purges'), 1);
  const encore = await appel(prof, 'TMELEC', 'inventaire', '');
  assert.equal(encore.comptes, 0);
});

test('un compte enseignant n’est jamais supprimé', async () => {
  await db.query('insert into auth.users(id) values ($1) on conflict do nothing', [autreProf]);
  await db.query('insert into public.student_profiles(user_id, last_name, requested_class) values ($1, $2, $3)', [autreProf, 'PROF', '1MELEC']);
  const bilan = await appel(prof, '1MELEC', 'inventaire', '');
  assert.equal(bilan.comptes, 1);
});
