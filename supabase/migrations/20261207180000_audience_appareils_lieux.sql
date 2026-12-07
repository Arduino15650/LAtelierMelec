-- Onglet « Audience » : type d'appareil (téléphone, tablette, ordinateur) et origine approximative
-- des visites (pays, région, département), et ajout du site SciMathTech.
--
-- Toujours aucune adresse IP, aucun cookie, aucun identifiant : seulement des totaux par jour.
-- L'origine est déduite par Cloudflare au moment de la requête (fonction /api/audience de L'Atelier,
-- ou en-têtes Cloudflare du serveur SciMathTech) ; elle est approximative, surtout le département
-- (déduit du code postal estimé du fournisseur d'accès). Pour les anciens envois sans origine,
-- le pays vient de l'en-tête Cloudflare « cf-ipcountry » reçu par la base.

alter table public.audience_jours drop constraint if exists audience_jours_site_check;
alter table public.audience_jours add constraint audience_jours_site_check
  check (site in ('atelier', 'melec-addict', 'habil-melec', 'carnet', 'scimathtech'));

create table if not exists public.audience_profils (
  jour date not null,
  site text not null check (site in ('atelier', 'melec-addict', 'habil-melec', 'carnet', 'scimathtech')),
  appareil text not null check (appareil in ('telephone', 'tablette', 'ordinateur', 'inconnu')),
  pays text not null check (pays ~ '^([A-Z]{2})?$'),
  region text not null check (char_length(region) <= 60),
  departement text not null check (departement ~ '^([0-9]{2,3}|2A|2B)?$'),
  vues integer not null default 0 check (vues >= 0),
  visites integer not null default 0 check (visites >= 0),
  primary key (jour, site, appareil, pays, region, departement)
);
alter table public.audience_profils enable row level security;
revoke all on public.audience_profils from anon, authenticated;

-- Comptage : « site|page|v » (ancien format) ou « site|page|v|appareil|pays|région|département ».
create or replace function public.audience_compter(text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  v_corps text := left($1, 300);
  v_site text := split_part(v_corps, '|', 1);
  v_page text := lower(split_part(v_corps, '|', 2));
  v_visite integer := case when split_part(v_corps, '|', 3) = '1' then 1 else 0 end;
  v_appareil text := split_part(v_corps, '|', 4);
  v_pays text := upper(split_part(v_corps, '|', 5));
  v_region text := split_part(v_corps, '|', 6);
  v_dep text := upper(split_part(v_corps, '|', 7));
  v_jour date := (now() at time zone 'Europe/Paris')::date;
begin
  if v_site not in ('atelier', 'melec-addict', 'habil-melec', 'carnet', 'scimathtech') then return; end if;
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

  -- Appareil et origine (valeurs contrôlées, sinon « inconnu » / vide).
  if v_appareil not in ('telephone', 'tablette', 'ordinateur') then v_appareil := 'inconnu'; end if;
  if strpos(v_corps, '|') > 0 and array_length(string_to_array(v_corps, '|'), 1) <= 3 then
    v_pays := upper(coalesce(nullif(current_setting('request.headers', true), '')::jsonb->>'cf-ipcountry', ''));
    v_region := ''; v_dep := '';
  end if;
  if v_pays !~ '^[A-Z]{2}$' or v_pays in ('XX', 'T1') then v_pays := ''; v_region := ''; v_dep := ''; end if;
  v_region := left(btrim(regexp_replace(v_region, '[^[:alpha:][:space:]''’.-]', '', 'g')), 60);
  if v_dep !~ '^([0-9]{2,3}|2A|2B)$' or v_pays not in ('FR', 'GP', 'MQ', 'GF', 'RE', 'YT') then v_dep := ''; end if;
  -- Au-delà de 300 combinaisons par site et par jour, les suivantes sont regroupées par pays.
  if not exists (select 1 from public.audience_profils where jour = v_jour and site = v_site and appareil = v_appareil
                   and pays = v_pays and region = v_region and departement = v_dep)
     and (select count(*) from public.audience_profils where jour = v_jour and site = v_site) >= 300 then
    v_region := '(autres)'; v_dep := '';
  end if;
  insert into public.audience_profils as a (jour, site, appareil, pays, region, departement, vues, visites)
  values (v_jour, v_site, v_appareil, v_pays, v_region, v_dep, 1, v_visite)
  on conflict (jour, site, appareil, pays, region, departement) do update
    set vues = least(a.vues + 1, 1000000000), visites = least(a.visites + excluded.visites, 1000000000);

  -- Effacement des totaux de plus de 13 mois (au plus une fois par jour, au premier comptage).
  if not exists (select 1 from public.audience_jours where jour = v_jour and not (site = v_site and page = v_page)) then
    delete from public.audience_jours where jour < v_jour - interval '13 months';
    delete from public.audience_profils where jour < v_jour - interval '13 months';
  end if;
end $$;
revoke all on function public.audience_compter(text) from public;
grant execute on function public.audience_compter(text) to anon, authenticated;

-- Tableau de bord : ajoute les appareils et les origines de la période.
create or replace function public.audience_resume(p_jours integer default 30)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_n integer := greatest(1, least(coalesce(p_jours, 30), 400));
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
                               from public.audience_jours where jour >= v_depuis group by site, page) p where rang <= 10), '[]'::jsonb),
    'precedent', coalesce((select jsonb_object_agg(site, jsonb_build_object('vues', vues, 'visites', visites))
                       from (select site, sum(vues)::int vues, sum(visites)::int visites
                               from public.audience_jours where jour >= v_depuis - v_n and jour < v_depuis group by site) q), '{}'::jsonb),
    'appareils', coalesce((select jsonb_agg(jsonb_build_object('site', site, 'appareil', appareil, 'vues', vues, 'visites', visites))
                       from (select site, appareil, sum(vues)::int vues, sum(visites)::int visites
                               from public.audience_profils where jour >= v_depuis group by site, appareil) a), '[]'::jsonb),
    'lieux', coalesce((select jsonb_agg(jsonb_build_object('site', site, 'pays', pays, 'region', region, 'departement', departement, 'vues', vues, 'visites', visites) order by vues desc)
                       from (select site, pays, region, departement, sum(vues)::int vues, sum(visites)::int visites,
                                    row_number() over (partition by site order by sum(vues) desc) rang
                               from public.audience_profils where jour >= v_depuis group by site, pays, region, departement) l where rang <= 300), '[]'::jsonb)
  );
end $$;
revoke all on function public.audience_resume(integer) from public, anon;
grant execute on function public.audience_resume(integer) to authenticated;
