// Chronomètre des TP : démarrage à l'heure du serveur, rien d'autre modifiable par l'élève (PGlite).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let db;
const prof = '00000000-0000-0000-0000-000000000001', eleve = '00000000-0000-0000-0000-000000000002';
const qui = id => db.query(`select set_config('test.uid', $1, false)`, [id || '']);
const ligne = async () => (await db.query('select * from public.tp_assignments')).rows[0];

test.before(async () => {
  const { PGlite } = await import('@electric-sql/pglite');
  db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth;
    create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    create table public.teacher_accounts(user_id uuid primary key);
    create table public.tp_assignments(id uuid primary key default gen_random_uuid(), tp_id uuid, student_id uuid,
      started_at timestamptz, extension_minutes integer, validated_at timestamptz, reactivated_at timestamptz, reactivated_until timestamptz);`);
  await db.exec(fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', '20261214090000_tp_heure_serveur.sql'), 'utf8'));
  await db.query('insert into public.teacher_accounts values ($1)', [prof]);
  await db.query('insert into public.tp_assignments(tp_id, student_id) values (gen_random_uuid(), $1)', [eleve]);
});

test('élève : le démarrage prend l’heure du serveur, pas celle du poste', async () => {
  await qui(eleve);
  await db.query(`update public.tp_assignments set started_at = now() + interval '5 hours' where started_at is null`);
  const r = await ligne();
  assert.ok(Math.abs(new Date(r.started_at) - Date.now()) < 60000, 'heure du serveur');
});

test('élève : ne peut ni redémarrer, ni se prolonger, ni se valider', async () => {
  await qui(eleve);
  const avant = await ligne();
  await db.query(`update public.tp_assignments set started_at = now() + interval '3 hours', extension_minutes = 180, validated_at = now(), reactivated_until = now() + interval '1 day'`);
  const apres = await ligne();
  assert.deepEqual(apres, avant);
});

test('enseignant : prolongation et validation toujours possibles', async () => {
  await qui(prof);
  await db.query('update public.tp_assignments set extension_minutes = 60, validated_at = now()');
  const r = await ligne();
  assert.equal(r.extension_minutes, 60);
  assert.ok(r.validated_at);
});

test('éditeur SQL (sans compte) : non concerné', async () => {
  await qui(null);
  await db.query('update public.tp_assignments set extension_minutes = 30');
  assert.equal((await ligne()).extension_minutes, 30);
});
