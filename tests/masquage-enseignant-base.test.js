// Mes outils : l'enseignant masque des CV et lettres de sa liste sans toucher aux documents des élèves (PGlite).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const PROF = '22222222-2222-2222-2222-222222222222', ELEVE = '33333333-3333-3333-3333-333333333333';
const AUTRE = '44444444-4444-4444-4444-444444444444', BLOQUE = '55555555-5555-5555-5555-555555555555';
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
    insert into auth.users values ('${PROF}'),('${ELEVE}'),('${AUTRE}'),('${BLOQUE}');
    insert into public.teacher_accounts values ('${PROF}');
    insert into public.student_profiles values ('${ELEVE}', now(), null), ('${AUTRE}', now(), null), ('${BLOQUE}', now(), now());`);
  await db.exec(fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', '20261124150000_documents_candidature.sql'), 'utf8'));
  await db.exec(fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', '20261206100100_documents_candidature_revalidation.sql'), 'utf8'));
  await db.exec(fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', '20261211180000_masquage_enseignant.sql'), 'utf8'));
});


let docId;
test('seul l’enseignant masque ou réaffiche, sans toucher au document ni à son avis', async () => {
  docId = (await as(ELEVE, 'aal1', `insert into student_career_docs(kind,title,data,teacher_hidden_at) values ('cv','Mon CV','{"v":1}',now()) returning id, teacher_hidden_at`))[0];
  assert.equal(docId.teacher_hidden_at, null, 'l’élève ne peut pas masquer à la création');
  docId = docId.id;
  await as(ELEVE, 'aal1', `update student_career_docs set review_status='submitted' where id='${docId}'`);
  await as(PROF, 'aal2', `update student_career_docs set review_status='approved', teacher_comment='Très bien.' where id='${docId}'`);
  const before = (await as(PROF, 'aal2', `select reviewed_at from student_career_docs where id='${docId}'`))[0].reviewed_at;
  const hidden = await as(PROF, 'aal2', `update student_career_docs set teacher_hidden_at=now() where id='${docId}' returning teacher_hidden_at, data, title, review_status, teacher_comment, reviewed_at`);
  assert.ok(hidden[0].teacher_hidden_at);
  assert.deepEqual([hidden[0].data, hidden[0].title, hidden[0].review_status, hidden[0].teacher_comment], [{ v: 1 }, 'Mon CV', 'approved', 'Très bien.']);
  assert.equal(String(hidden[0].reviewed_at), String(before), 'masquer n’est pas une nouvelle relecture');
  const student = await as(ELEVE, 'aal1', `update student_career_docs set teacher_hidden_at=null where id='${docId}' returning teacher_hidden_at, review_status`);
  assert.ok(student[0].teacher_hidden_at, 'l’élève ne peut pas réafficher');
  assert.equal(student[0].review_status, 'approved');
  const shown = await as(PROF, 'aal2', `update student_career_docs set teacher_hidden_at=null where id='${docId}' returning teacher_hidden_at`);
  assert.equal(shown[0].teacher_hidden_at, null);
});

test('un document renvoyé pour relecture réapparaît chez l’enseignant', async () => {
  await as(PROF, 'aal2', `update student_career_docs set teacher_hidden_at=now() where id='${docId}'`);
  const edited = await as(ELEVE, 'aal1', `update student_career_docs set title='Mon CV v2' where id='${docId}' returning teacher_hidden_at, review_status`);
  assert.ok(edited[0].teacher_hidden_at, 'une simple modification ne le réaffiche pas');
  const sent = await as(ELEVE, 'aal1', `update student_career_docs set review_status='submitted' where id='${docId}' returning teacher_hidden_at, review_status`);
  assert.equal(sent[0].review_status, 'submitted');
  assert.equal(sent[0].teacher_hidden_at, null);
});
