-- Code d'inscription individuel (07/12/2026, validé sur maquette par l'enseignant).
-- L'enseignant imprime un code par élève du registre (12 caractères, ~60 bits) ; seule
-- l'empreinte SHA-256 est gardée. À l'inscription, l'élève saisit son code : avec le bon code,
-- son accès s'ouvre dès l'e-mail confirmé ; sans code ou avec un code faux, l'enseignant valide
-- à la main. Un camarade qui connaît seulement le nom, le prénom et la classe ne peut plus
-- prendre la place d'un élève.

create table if not exists private.melec_codes_inscription (
  roster_student_id text primary key check (char_length(roster_student_id) between 1 and 200),
  code_hash text not null check (code_hash ~ '^[0-9a-f]{64}$'),
  created_by uuid not null,
  created_at timestamptz not null default now()
);
alter table private.melec_codes_inscription enable row level security;
revoke all on private.melec_codes_inscription from public, anon, authenticated;

-- Enregistrement des empreintes par l'enseignant (session avec Authenticator).
-- codes = [{"id": "<id du registre>", "hash": "<sha256 hex du code normalisé>"}]
create or replace function public.melec_codes_inscription(codes jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare nb integer;
begin
  if auth.uid() is null or not exists (select 1 from public.teacher_accounts t where t.user_id = auth.uid()) then
    raise exception 'Accès réservé à l''enseignant.' using errcode = '42501';
  end if;
  if not melec_security.session_suffisante() then
    raise exception 'Validez d''abord votre code Authenticator.' using errcode = '42501';
  end if;
  if jsonb_typeof(codes) is distinct from 'array' or jsonb_array_length(codes) > 400 then
    raise exception 'Liste de codes invalide.';
  end if;
  insert into private.melec_codes_inscription as k (roster_student_id, code_hash, created_by)
  select c->>'id', c->>'hash', auth.uid()
  from jsonb_array_elements(codes) c
  where c->>'hash' ~ '^[0-9a-f]{64}$'
    and exists (
      select 1 from public.melec_state s
      cross join lateral jsonb_array_elements(case when jsonb_typeof(s.data->'students') = 'array' then s.data->'students' else '[]'::jsonb end) e
      where s.user_id = auth.uid() and e->>'id' = c->>'id')
  on conflict (roster_student_id) do update
    set code_hash = excluded.code_hash, created_by = excluded.created_by, created_at = now();
  get diagnostics nb = row_count;
  return nb;
end $$;
revoke all on function public.melec_codes_inscription(jsonb) from public, anon;
grant execute on function public.melec_codes_inscription(jsonb) to authenticated;

create or replace function private.melec_valider_eleve_inscrit(eleve uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  profil public.student_profiles%rowtype;
  inscrits jsonb;
  inscrit jsonb;
  classe uuid;
  nb_classes int;
  code_saisi text;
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

  -- Code d'inscription remis par l'enseignant à CET élève : sans lui, validation manuelle.
  -- Le code saisi est retiré du compte dès qu'il a été lu, qu'il soit bon ou non.
  select upper(regexp_replace(coalesce(u.raw_user_meta_data->>'signup_code', ''), '[^A-Za-z0-9]', '', 'g'))
    into code_saisi from auth.users u where u.id = eleve;
  if code_saisi <> '' then
    update auth.users set raw_user_meta_data = raw_user_meta_data - 'signup_code' where id = eleve;
  end if;
  if code_saisi = '' or not exists (
       select 1 from private.melec_codes_inscription k
       where k.roster_student_id = inscrit->>'id'
         and k.code_hash = encode(sha256(convert_to(code_saisi, 'UTF8')), 'hex')) then
    return false;
  end if;
  delete from private.melec_codes_inscription where roster_student_id = inscrit->>'id';

  update public.student_profiles
     set class_id = classe, roster_student_id = inscrit->>'id', approved_at = now(), access_until = null
   where user_id = eleve;
  return true;
end $$;
revoke all on function private.melec_valider_eleve_inscrit(uuid) from public;
