// Mesure d'audience : comptage anonyme ouvert à tous, lecture réservée à l'enseignant.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

async function base() {
  const { PGlite } = await import('@electric-sql/pglite');
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated;
    create schema auth; create schema melec_security;
    create table auth.jwt_claims (claims jsonb);
    insert into auth.jwt_claims values ('{}');
    create function auth.uid() returns uuid language sql stable as $$ select nullif((select claims->>'sub' from auth.jwt_claims), '')::uuid $$;
    create function auth.jwt() returns jsonb language sql stable as $$ select claims from auth.jwt_claims $$;
    create table public.teacher_accounts (user_id uuid primary key);
    insert into public.teacher_accounts values ('00000000-0000-0000-0000-000000000001');
    create function melec_security.est_enseignant() returns boolean language sql stable security definer set search_path = '' as $$
      select exists (select 1 from public.teacher_accounts t where t.user_id = auth.uid()) $$;
    create function melec_security.session_suffisante() returns boolean language sql stable security definer set search_path = '' as $$
      select coalesce(auth.jwt()->>'aal', 'aal1') = 'aal2' $$;
    grant usage on schema auth, melec_security to anon, authenticated;
    grant select on auth.jwt_claims to anon, authenticated;`);
  for (const f of ['20261207140000_audience.sql', '20261207150000_audience_tendance.sql', '20261207180000_audience_appareils_lieux.sql',
    '20261207220000_audience_lecture_par_site.sql', '20261207230000_audience_villes.sql'])
    await db.exec(fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', f), 'utf8'));
  return db;
}
const claims = (db, c) => db.exec(`reset role; update auth.jwt_claims set claims = '${JSON.stringify(c)}'; set role authenticated`);

test('audience_compter : totaux anonymes par jour, site et page', async () => {
  const db = await base();
  await db.exec('set role anon');
  for (const body of ['atelier|/index.html|1', 'atelier|/|0', 'atelier|/eleve.html?x=1#y|1', 'habil-melec|/cours/12345|1',
    'carnet|/eleve/3f2a9c1e-aaaa-bbbb-cccc-1234567890ab/bilan|1', 'inconnu|/|1', 'melec-addict|/<script>|0']) {
    await db.query('select public.audience_compter($1)', [body]);
  }
  await assert.rejects(db.query('select * from public.audience_jours'), /permission denied/);
  await assert.rejects(db.query('select public.audience_resume(30)'), /permission denied/);
  await db.exec('reset role');
  const rows = (await db.query('select site, page, vues, visites from public.audience_jours order by site, page')).rows;
  assert.deepEqual(rows.map(r => [r.site, r.page, r.vues, r.visites]), [
    ['atelier', '/', 2, 1],
    ['atelier', '/eleve', 1, 1],
    ['carnet', '/eleve/…/bilan', 1, 1],
    ['habil-melec', '/cours/…', 1, 1],
    ['melec-addict', '/script', 1, 0]
  ]);
});

test('audience_compter : 200 pages au plus par site et par jour, puis regroupement', async () => {
  const db = await base();
  await db.exec('set role anon');
  for (let i = 0; i < 205; i++) await db.query('select public.audience_compter($1)', [`atelier|/p${String.fromCharCode(97 + (i % 26))}${'x'.repeat(Math.floor(i / 26))}|0`]);
  await db.exec('reset role');
  const { n } = (await db.query("select count(*)::int n from public.audience_jours where site = 'atelier'")).rows[0];
  assert.equal(n, 201);
  const { vues } = (await db.query("select vues from public.audience_jours where page = '(autres)'")).rows[0];
  assert.equal(vues, 5);
});

test('audience_resume : enseignant avec Authenticator seulement', async () => {
  const db = await base();
  await db.exec(`insert into public.audience_jours (jour, site, page, vues, visites) values
    (current_date, 'atelier', '/', 10, 4), (current_date, 'carnet', '/', 3, 2),
    (current_date - 400, 'atelier', '/', 99, 99), (current_date - 35, 'atelier', '/', 7, 5)`);
  await db.exec('grant execute on function public.audience_resume(integer) to anon');
  await db.exec('set role authenticated');
  await claims(db, { sub: '00000000-0000-0000-0000-000000000002', aal: 'aal2' });
  await assert.rejects(db.query('select public.audience_resume(30)'), /Réservé à l'enseignant/);
  await claims(db, { sub: '00000000-0000-0000-0000-000000000001', aal: 'aal1' });
  await assert.rejects(db.query('select public.audience_resume(30)'), /Réservé à l'enseignant/);
  await claims(db, { sub: '00000000-0000-0000-0000-000000000001', aal: 'aal2' });
  const r = (await db.query('select public.audience_resume(30) r')).rows[0].r;
  assert.equal(r.jours.reduce((s, j) => s + j.vues, 0), 13);
  assert.equal(r.pages.length, 2);
  assert.deepEqual(r.precedent, { atelier: { vues: 7, visites: 5 } }, 'période précédente de même durée');
  await db.exec('reset role');
});

test('audience_compter : les totaux de plus de 13 mois sont effacés', async () => {
  const db = await base();
  await db.exec("insert into public.audience_jours (jour, site, page, vues) values (current_date - 500, 'atelier', '/', 5)");
  await db.exec('set role anon');
  await db.query("select public.audience_compter('atelier|/|1')");
  await db.exec('reset role');
  const { n } = (await db.query('select count(*)::int n from public.audience_jours')).rows[0];
  assert.equal(n, 1);
});

test('audience_compter : appareil et origine, sans IP ; ancien format avec le pays de cf-ipcountry', async () => {
  const db = await base();
  await db.exec('set role anon');
  for (const body of ['atelier|/|1|telephone|FR|Pays de la Loire|49|Angers', 'atelier|/a|0|telephone|FR|Pays de la Loire|49|Angers',
    'scimathtech|/|1|ordinateur|CA|Québec|', 'carnet|/|1|tablette|BE|Wallonie|75', 'habil-melec|/|1|grille-pain|F1|<b>x</b>|ABC|Paris', 'carnet|/b|0|tablette|BE|Wallonie||<script>Liège']) {
    await db.query('select public.audience_compter($1)', [body]);
  }
  await db.query(`select set_config('request.headers', '{"cf-ipcountry":"CH","x-forwarded-for":"203.0.113.9"}', false)`);
  await db.query("select public.audience_compter('melec-addict|/|1')");
  await db.exec('reset role');
  const rows = (await db.query('select site, appareil, pays, region, departement, ville, vues, visites from public.audience_profils order by site, ville')).rows;
  assert.deepEqual(rows.map(r => Object.values(r)), [
    ['atelier', 'telephone', 'FR', 'Pays de la Loire', '49', 'Angers', 2, 1],
    ['carnet', 'tablette', 'BE', 'Wallonie', '', '', 1, 1],
    ['carnet', 'tablette', 'BE', 'Wallonie', '', 'scriptLiège', 1, 0],
    ['habil-melec', 'inconnu', '', '', '', '', 1, 1],
    ['melec-addict', 'inconnu', 'CH', '', '', '', 1, 1],
    ['scimathtech', 'ordinateur', 'CA', 'Québec', '', '', 1, 1]
  ]);
  const { n } = (await db.query("select count(*)::int n from public.audience_jours where site = 'scimathtech'")).rows[0];
  assert.equal(n, 1, 'SciMathTech est compté comme les autres sites');
  const colonnes = (await db.query("select string_agg(column_name, ',') c from information_schema.columns where table_name = 'audience_profils'")).rows[0].c;
  assert.doesNotMatch(colonnes, /ip|adresse/, 'aucune colonne pour une adresse IP');
});

test('audience_resume : appareils et lieux de la période', async () => {
  const db = await base();
  await db.exec(`insert into public.audience_profils values
    (current_date, 'atelier', 'telephone', 'FR', 'Bretagne', '35', 6, 3), (current_date, 'atelier', 'ordinateur', 'FR', 'Bretagne', '35', 4, 2),
    (current_date - 60, 'atelier', 'tablette', 'CA', 'Québec', '', 9, 9)`);
  await db.exec('set role authenticated');
  await claims(db, { sub: '00000000-0000-0000-0000-000000000001', aal: 'aal2' });
  const r = (await db.query('select public.audience_resume(30) r')).rows[0].r;
  assert.deepEqual(r.appareils.map(a => [a.appareil, a.vues]).sort(), [['ordinateur', 4], ['telephone', 6]]);
  assert.deepEqual(r.lieux, [{ site: 'atelier', pays: 'FR', region: 'Bretagne', departement: '35', ville: '', vues: 10, visites: 5 }]);
  await db.exec('reset role');
});

test('fonction /api/audience : origine contrôlée, lieu et appareil, aucune adresse IP transmise', async () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'functions', 'api', 'audience.js'), 'utf8');
  const f = await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));
  const pc = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0';
  assert.equal(f.departement('49000'), '49');
  assert.equal(f.departement('20000'), '2A');
  assert.equal(f.departement('20200'), '2B');
  assert.equal(f.departement('97400'), '974');
  assert.equal(f.departement('98800'), '');
  assert.deepEqual(f.lieu({ country: 'FR', region: 'Pays de la Loire', postalCode: '49100' }), ['FR', 'Pays de la Loire', '49', '']);
  assert.deepEqual(f.lieu({ country: 'CA', regionCode: 'QC', region: 'Quebec', city: 'Montréal' }), ['CA', 'Québec', '', 'Montréal']);
  assert.deepEqual(f.lieu({ country: 'RE' }), ['RE', 'La Réunion', '974', '']);
  assert.deepEqual(f.lieu({ country: 'US', region: 'New|York', city: 'New|York' }), ['US', 'New York', '', 'New York']);
  assert.deepEqual(f.lieu({ country: 'XX', city: 'Paris' }), ['', '', '', '']);
  assert.equal(f.corpsPourLaBase('carnet|/|1|tablette', 'https://carnet.habil-melec.fr', pc, { country: 'FR', postalCode: '75011', city: 'Paris' }), 'carnet|/|1|tablette|FR|Île-de-France|75|Paris');
  assert.equal(f.corpsPourLaBase('atelier|/|0', 'https://latelier.melec-addict.fr', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) Mobile', {}), 'atelier|/|0|telephone||||');
  assert.equal(f.corpsPourLaBase('atelier|/|1', 'https://pirate.example', pc, {}), null, 'origine inconnue');
  assert.equal(f.corpsPourLaBase('atelier|/|1', 'https://latelier.melec-addict.fr', 'Googlebot/2.1', {}), null, 'robot');
  const envois = [];
  globalThis.fetch = async (url, init) => { envois.push([url, init.body]); return new Response(null, { status: 204 }); };
  const req = new Request('https://latelier.melec-addict.fr/api/audience', { method: 'POST', body: 'melec-addict|/cours|1|ordinateur',
    headers: { origin: 'https://www.melec-addict.fr', 'user-agent': pc, 'cf-connecting-ip': '203.0.113.9' } });
  Object.defineProperty(req, 'cf', { value: { country: 'BE', regionCode: 'WAL', region: 'Wallonia' } });
  const rep = await f.onRequestPost({ request: req });
  assert.equal(rep.status, 204);
  assert.equal(envois.length, 1);
  assert.equal(envois[0][1], 'melec-addict|/cours|1|ordinateur|BE|Wallonie||');
  assert.doesNotMatch(JSON.stringify(envois), /203\.0\.113/, "l'adresse IP n'est jamais transmise");
});
