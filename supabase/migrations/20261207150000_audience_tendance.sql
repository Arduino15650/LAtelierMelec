-- Onglet « Audience » : ajoute les totaux de la période précédente (même durée) pour afficher
-- la tendance de chaque site (▲ / ▼ en %). Même accès qu'avant : enseignant avec Authenticator.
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
                               from public.audience_jours where jour >= v_depuis - v_n and jour < v_depuis group by site) q), '{}'::jsonb)
  );
end $$;
revoke all on function public.audience_resume(integer) from public, anon;
grant execute on function public.audience_resume(integer) to authenticated;
