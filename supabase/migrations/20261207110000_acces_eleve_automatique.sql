-- Accès automatique d'un élève inscrit (07/12/2026).
-- Un élève est « inscrit » quand le registre de l'enseignant (melec_state.data.students) contient
-- exactement un élève de même NOM, Prénom et CLASSE que sa demande. Dès que son adresse e-mail est
-- confirmée, son accès est validé sans intervention de l'enseignant (mêmes effets que la validation
-- manuelle « approve » de la fonction melec-access).
-- Restent en validation manuelle : homonymes ou classe différente, élève du registre déjà associé à un
-- autre compte validé (doublon), classe absente, compte bloqué.

create schema if not exists private;

-- Même comparaison que l'application : sans accents, espaces, tirets ni majuscules.
create or replace function private.melec_normalise(valeur text)
returns text language sql immutable set search_path = '' as $$
  select lower(regexp_replace(regexp_replace(normalize(coalesce(valeur, ''), NFD), '[\u0300-\u036f]', '', 'g'), '[^a-zA-Z0-9]', '', 'g'))
$$;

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
  from public.melec_state s, jsonb_array_elements(case when jsonb_typeof(s.data->'students') = 'array' then s.data->'students' else '[]'::jsonb end) e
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

-- Une erreur ici ne doit jamais empêcher la confirmation de l'adresse ni l'inscription.
create or replace function private.melec_valider_apres_confirmation()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  begin
    if tg_table_name = 'users' then perform private.melec_valider_eleve_inscrit(new.id);
    else perform private.melec_valider_eleve_inscrit(new.user_id); end if;
  exception when others then
    raise warning 'Validation automatique impossible pour %: %', new, sqlerrm;
  end;
  return null;
end $$;

-- Adresse confirmée par le lien reçu par e-mail.
drop trigger if exists melec_eleve_email_confirme on auth.users;
create trigger melec_eleve_email_confirme
  after update of email_confirmed_at on auth.users
  for each row when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
  execute function private.melec_valider_apres_confirmation();

-- Compte créé déjà confirmé (création par l'administrateur).
drop trigger if exists melec_eleve_profil_cree on public.student_profiles;
create trigger melec_eleve_profil_cree
  after insert on public.student_profiles
  for each row execute function private.melec_valider_apres_confirmation();

-- Élève ajouté au registre après sa demande : validé dès l'enregistrement du registre.
create or replace function private.melec_valider_demandes_en_attente()
returns trigger language plpgsql security definer set search_path = '' as $$
declare demande uuid;
begin
  for demande in
    select p.user_id from public.student_profiles p join auth.users u on u.id = p.user_id
    where p.approved_at is null and p.blocked_at is null and u.email_confirmed_at is not null
  loop
    begin
      perform private.melec_valider_eleve_inscrit(demande);
    exception when others then
      raise warning 'Validation automatique impossible pour %: %', demande, sqlerrm;
    end;
  end loop;
  return null;
end $$;
drop trigger if exists melec_registre_modifie on public.melec_state;
create trigger melec_registre_modifie
  after insert or update of data on public.melec_state
  for each statement execute function private.melec_valider_demandes_en_attente();
