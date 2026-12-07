-- Onglet « Audience » dans l'espace d'administration de chaque site MELEC.
--
-- Chaque site (MELEC-Addict, Habil-MELEC, Carnet) lit ses propres totaux depuis son serveur
-- (fonction Supabase ou worker), après avoir vérifié que la personne connectée est administrateur
-- chez lui. Le serveur présente une clé de lecture propre au site : seule son empreinte SHA-256 est
-- stockée ici, et elle ne donne accès qu'aux totaux de ce site (aucune donnée personnelle).

create table if not exists public.audience_lecteurs (
  site text primary key check (site in ('atelier', 'melec-addict', 'habil-melec', 'carnet', 'scimathtech')),
  empreinte text not null check (empreinte ~ '^[0-9a-f]{64}$'),
  cree_le timestamptz not null default now()
);
alter table public.audience_lecteurs enable row level security;
revoke all on public.audience_lecteurs from anon, authenticated;

-- Totaux de la période, pour tous les sites (p_site null) ou pour un seul. Fonction interne.
create or replace function public.audience_donnees(p_jours integer, p_site text)
returns jsonb language sql stable security definer set search_path = '' as $$
  with bornes as (
    select greatest(1, least(coalesce(p_jours, 30), 400)) n,
           (now() at time zone 'Europe/Paris')::date - (greatest(1, least(coalesce(p_jours, 30), 400)) - 1) depuis
  ), j as (select a.* from public.audience_jours a, bornes b where (p_site is null or a.site = p_site) and a.jour >= b.depuis - b.n),
     p as (select a.* from public.audience_profils a, bornes b where (p_site is null or a.site = p_site) and a.jour >= b.depuis)
  select jsonb_build_object(
    'depuis', (select depuis from bornes),
    'jours', coalesce((select jsonb_agg(jsonb_build_object('jour', jour, 'site', site, 'vues', vues, 'visites', visites) order by jour, site)
                       from (select jour, site, sum(vues)::int vues, sum(visites)::int visites
                               from j where jour >= (select depuis from bornes) group by jour, site) x), '[]'::jsonb),
    'pages', coalesce((select jsonb_agg(jsonb_build_object('site', site, 'page', page, 'vues', vues, 'visites', visites) order by vues desc)
                       from (select site, page, sum(vues)::int vues, sum(visites)::int visites,
                                    row_number() over (partition by site order by sum(vues) desc) rang
                               from j where jour >= (select depuis from bornes) group by site, page) x
                       where rang <= case when p_site is null then 10 else 30 end), '[]'::jsonb),
    'precedent', coalesce((select jsonb_object_agg(site, jsonb_build_object('vues', vues, 'visites', visites))
                       from (select site, sum(vues)::int vues, sum(visites)::int visites
                               from j where jour < (select depuis from bornes) group by site) x), '{}'::jsonb),
    'appareils', coalesce((select jsonb_agg(jsonb_build_object('site', site, 'appareil', appareil, 'vues', vues, 'visites', visites))
                       from (select site, appareil, sum(vues)::int vues, sum(visites)::int visites
                               from p group by site, appareil) x), '[]'::jsonb),
    'lieux', coalesce((select jsonb_agg(jsonb_build_object('site', site, 'pays', pays, 'region', region, 'departement', departement, 'vues', vues, 'visites', visites) order by vues desc)
                       from (select site, pays, region, departement, sum(vues)::int vues, sum(visites)::int visites,
                                    row_number() over (partition by site order by sum(vues) desc) rang
                               from p group by site, pays, region, departement) x where rang <= 300), '[]'::jsonb)
  )
$$;
revoke all on function public.audience_donnees(integer, text) from public, anon, authenticated;

-- Tableau de bord de L'Atelier (tous les sites) : inchangé pour l'appelant.
create or replace function public.audience_resume(p_jours integer default 30)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not melec_security.est_enseignant() or not melec_security.session_suffisante() then
    raise exception 'Réservé à l''enseignant (avec Authenticator).' using errcode = '42501';
  end if;
  return public.audience_donnees(p_jours, null);
end $$;
revoke all on function public.audience_resume(integer) from public, anon;
grant execute on function public.audience_resume(integer) to authenticated;

-- Lecture par le serveur d'un site, avec sa clé de lecture.
create or replace function public.audience_resume_site(p_site text, p_jours integer, p_cle text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if p_cle is null or char_length(p_cle) < 32 or char_length(p_cle) > 200 or not exists (
       select 1 from public.audience_lecteurs
        where site = p_site and empreinte = encode(sha256(convert_to(p_cle, 'UTF8')), 'hex')) then
    raise exception 'Clé de lecture refusée.' using errcode = '42501';
  end if;
  return public.audience_donnees(p_jours, p_site);
end $$;
revoke all on function public.audience_resume_site(text, integer, text) from public;
grant execute on function public.audience_resume_site(text, integer, text) to anon, authenticated;
