-- L'Atelier MELEC : mesure d'audience des sites MELEC, sans cookie ni donnée personnelle.
--
-- Sites comptés : L'Atelier MELEC, MELEC-Addict, Habil-MELEC et le Carnet de compétences.
-- Chaque page chargée envoie une seule requête (audience.js) : le nom du site, le chemin de la page
-- (sans paramètres) et un indicateur « début de visite ». Aucune adresse IP, aucun identifiant,
-- aucun navigateur n'est enregistré : la base ne garde que des totaux par jour, site et page.
-- Données conservées 13 mois (recommandation de la CNIL pour la mesure d'audience), puis effacées.
-- Lecture réservée à l'enseignant (compte enseignant + Authenticator).

create table if not exists public.audience_jours (
  jour date not null default current_date,
  site text not null check (site in ('atelier', 'melec-addict', 'habil-melec', 'carnet')),
  page text not null check (char_length(page) between 1 and 80),
  vues integer not null default 0 check (vues >= 0),
  visites integer not null default 0 check (visites >= 0),
  primary key (jour, site, page)
);
alter table public.audience_jours enable row level security;
revoke all on public.audience_jours from anon, authenticated;

-- Comptage : un seul paramètre texte « site|page|v », envoyé en text/plain (requête simple,
-- sans requête préalable du navigateur). v = 1 au début d'une visite (premier chargement dans l'onglet).
create or replace function public.audience_compter(text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  v_site text := split_part(left($1, 200), '|', 1);
  v_page text := lower(split_part(left($1, 200), '|', 2));
  v_visite integer := case when split_part(left($1, 200), '|', 3) = '1' then 1 else 0 end;
  v_jour date := (now() at time zone 'Europe/Paris')::date;
begin
  if v_site not in ('atelier', 'melec-addict', 'habil-melec', 'carnet') then return; end if;
  -- Chemin seul, caractères simples, longueur bornée ; les identifiants (nombres, codes) sont regroupés.
  v_page := regexp_replace(v_page, '[?#].*$', '');
  v_page := regexp_replace(v_page, '/[0-9a-f-]{8,}(?=/|$)', '/…', 'g');
  v_page := regexp_replace(v_page, '/[0-9]+(?=/|$)', '/…', 'g');
  v_page := regexp_replace(v_page, '\.html$', '');
  v_page := regexp_replace(v_page, '/index$', '/');
  v_page := regexp_replace(v_page, '[^a-z0-9/._…-]', '', 'g');
  v_page := left(v_page, 80);
  if v_page = '' or left(v_page, 1) <> '/' then v_page := '/' || v_page; v_page := left(v_page, 80); end if;
  -- Au-delà de 200 pages différentes par site et par jour, les suivantes sont regroupées.
  if not exists (select 1 from public.audience_jours where jour = v_jour and site = v_site and page = v_page)
     and (select count(*) from public.audience_jours where jour = v_jour and site = v_site) >= 200 then
    v_page := '(autres)';
  end if;
  insert into public.audience_jours as a (jour, site, page, vues, visites)
  values (v_jour, v_site, v_page, 1, v_visite)
  on conflict (jour, site, page) do update
    set vues = least(a.vues + 1, 1000000000), visites = least(a.visites + excluded.visites, 1000000000);
  -- Effacement des totaux de plus de 13 mois (au plus une fois par jour, au premier comptage).
  if not exists (select 1 from public.audience_jours where jour = v_jour and not (site = v_site and page = v_page)) then
    delete from public.audience_jours where jour < v_jour - interval '13 months';
  end if;
end $$;
revoke all on function public.audience_compter(text) from public;
grant execute on function public.audience_compter(text) to anon, authenticated;

-- Tableau de bord de l'onglet « Audience » : totaux par jour et par site, pages les plus vues.
create or replace function public.audience_resume(p_jours integer default 30)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_depuis date := (now() at time zone 'Europe/Paris')::date - (greatest(1, least(coalesce(p_jours, 30), 400)) - 1);
begin
  if not melec_security.est_enseignant() or not melec_security.session_suffisante() then
    raise exception 'Réservé à l''enseignant (avec Authenticator).' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'depuis', v_depuis,
    'jours', coalesce((select jsonb_agg(jsonb_build_object('jour', jour, 'site', site, 'vues', vues, 'visites', visites) order by jour, site)
                       from (select jour, site, sum(vues)::int vues, sum(visites)::int visites
                               from public.audience_jours where jour >= v_depuis group by jour, site) j), '[]'::jsonb),
    'pages', coalesce((select jsonb_agg(jsonb_build_object('site', site, 'page', page, 'vues', vues, 'visites', visites) order by vues desc)
                       from (select site, page, sum(vues)::int vues, sum(visites)::int visites,
                                    row_number() over (partition by site order by sum(vues) desc) rang
                               from public.audience_jours where jour >= v_depuis group by site, page) p where rang <= 10), '[]'::jsonb)
  );
end $$;
revoke all on function public.audience_resume(integer) from public, anon;
grant execute on function public.audience_resume(integer) to authenticated;
