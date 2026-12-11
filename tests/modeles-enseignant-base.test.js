// Mes outils : modèles ajoutés par l'enseignant, lus par les élèves (droits vérifiés sur PostgreSQL / PGlite).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const PROF = '22222222-2222-2222-2222-222222222222', ELEVE = '33333333-3333-3333-3333-333333333333';
const ATTENTE = '44444444-4444-4444-4444-444444444444', BLOQUE = '55555555-5555-5555-5555-555555555555';
let db;
async function as(uid, aal, sql) {
  await db.exec(`reset role; select set_config('t.uid','${uid}',false), set_config('t.aal','${aal}',false); set role authenticated;`);
  try { return (await db.query(sql)).rows; } catch (error) { return 'ERR: ' + error.message; } finally { await db.exec('reset role'); }
}

test.before(async () => {
  const { PGlite } = await import('@electric-sql/pglite');
  db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth; create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('t.uid', true),'')::uuid $$;
    create function auth.jwt() returns jsonb language sql stable as $$ select jsonb_build_object('aal', coalesce(nullif(current_setting('t.aal', true),''),'aal1')) $$;
    grant usage on schema auth to authenticated; grant execute on all functions in schema auth to authenticated;
    create schema melec_security; grant usage on schema melec_security to authenticated;
    create table public.teacher_accounts(user_id uuid primary key);
    create table public.student_profiles(user_id uuid primary key, approved_at timestamptz, blocked_at timestamptz);
    create function melec_security.session_suffisante() returns boolean language sql stable security definer set search_path='' as $$
      select coalesce(auth.jwt()->>'aal','aal1')='aal2' or not exists(select 1 from public.teacher_accounts t where t.user_id=auth.uid()) $$;
    grant execute on all functions in schema melec_security to authenticated;
    grant select on public.teacher_accounts, public.student_profiles to authenticated;
    insert into auth.users values ('${PROF}'),('${ELEVE}'),('${ATTENTE}'),('${BLOQUE}');
    insert into public.teacher_accounts values ('${PROF}');
    insert into public.student_profiles values ('${ELEVE}', now(), null), ('${ATTENTE}', null, null), ('${BLOQUE}', now(), now());`);
  await db.exec(fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', '20261211160000_modeles_enseignant.sql'), 'utf8'));
});

test('l’enseignant (avec Authenticator) crée, publie et modifie un modèle', async () => {
  assert.match(String(await as(PROF, 'aal1', `insert into career_doc_models(kind,title) values ('cv','Sans code')`)), /ERR/);
  const rows = await as(PROF, 'aal2', `insert into career_doc_models(kind,title,data) values ('cv','CV chantier','{"v":1}'),('lm','Lettre brouillon','{"v":1}') returning id, created_by, published`);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].created_by, PROF);
  assert.equal(rows[0].published, false);
  const pub = await as(PROF, 'aal2', `update career_doc_models set published=true, created_by=null where title='CV chantier' returning published, created_by`);
  assert.equal(pub[0].published, true);
  assert.equal(pub[0].created_by, PROF);
});

test('un élève validé lit seulement les modèles publiés, sans pouvoir les changer', async () => {
  const list = await as(ELEVE, 'aal1', 'select title from career_doc_models');
  assert.deepEqual(list.map(r => r.title), ['CV chantier']);
  assert.match(String(await as(ELEVE, 'aal1', `insert into career_doc_models(kind,title) values ('cv','pirate')`)), /ERR/);
  assert.deepEqual(await as(ELEVE, 'aal1', `update career_doc_models set title='x' returning id`), []);
  assert.deepEqual(await as(ELEVE, 'aal1', `delete from career_doc_models returning id`), []);
});

test('élève en attente ou bloqué : aucun modèle visible', async () => {
  assert.deepEqual(await as(ATTENTE, 'aal1', 'select id from career_doc_models'), []);
  assert.deepEqual(await as(BLOQUE, 'aal1', 'select id from career_doc_models'), []);
});
