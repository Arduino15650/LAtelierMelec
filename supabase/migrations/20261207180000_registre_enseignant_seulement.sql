-- Sécurité (07/12/2026) : la validation automatique ne lit plus que le registre
-- enregistré par un compte enseignant (teacher_accounts). Une ligne melec_state
-- appartenant à un autre compte ne peut donc pas ajouter d'élève au registre.
create or replace function private.melec_valider_eleve_inscrit(eleve uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  profil public.student_profiles%rowtype;
  inscrits jsonb;
  inscrit jsonb;
  classe uuid;
  nb_classes int;
begin
  select * into profil from public.student_profiles where user_id = eleve for update;
  if not found or profil.approved_at is not null or profil.blocked_at is not null then return false; end if;
  if not exists (select 1 from auth.users u where u.id = eleve and u.email_confirmed_at is not null) then return false; end if;

  select coalesce(jsonb_agg(e), '[]'::jsonb) into inscrits
  from public.melec_state s
  join public.teacher_accounts t on t.user_id = s.user_id
  cross join lateral jsonb_array_elements(case when jsonb_typeof(s.data->'students') = 'array' then s.data->'students' else '[]'::jsonb end) e
  where coalesce(e->>'id', '') <> ''
    and private.melec_normalise(e->>'name') = private.melec_normalise(profil.last_name || profil.first_name)
    and private.melec_normalise(e->>'className') = private.melec_normalise(profil.requested_class);
  if jsonb_array_length(inscrits) <> 1 then return false; end if;
  inscrit := inscrits->0;

  select min(c.id::text)::uuid, count(*) into classe, nb_classes
  from public.teaching_classes c where private.melec_normalise(c.name) = private.melec_normalise(inscrit->>'className');
  if nb_classes <> 1 then return false; end if;

  if exists (select 1 from public.student_profiles o where o.roster_student_id = inscrit->>'id'
             and o.approved_at is not null and o.user_id <> eleve) then return false; end if;

  update public.student_profiles
     set class_id = classe, roster_student_id = inscrit->>'id', approved_at = now(), access_until = null
   where user_id = eleve;
  return true;
end $$;
revoke all on function private.melec_valider_eleve_inscrit(uuid) from public;
