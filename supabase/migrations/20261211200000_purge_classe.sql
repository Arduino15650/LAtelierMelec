-- Purge complète d'une classe en fin d'année (11/12/2026).
--
-- Une seule fonction, réservée à l'enseignant (compte enseignant + Authenticator) :
--   melec_purge_classe(classe, 'inventaire')            → nombre d'éléments qui seraient supprimés (rien n'est touché) ;
--   melec_purge_classe(classe, 'sauvegarde')            → copie complète de ces données (fichier à garder avant la purge) ;
--   melec_purge_classe(classe, 'purger', confirmation)  → suppression définitive ; la confirmation doit redonner le nom de la classe.
--
-- Élèves visés : comptes rattachés à la classe en ligne, comptes reliés à un élève de cette classe dans le registre,
-- et demandes non validées faites pour cette classe. Les comptes enseignants ne sont jamais visés.
-- Supprimé : réponses aux TP, attributions de TP, devis, CV et lettres, démarches et suivi PFMP, messages du
-- formulaire de la classe, inventaires du Magasin, codes d'inscription, profils et comptes de connexion des élèves.
-- Jamais touché : TP (y compris ceux des CCF), chapitres, fichiers des TP, classe en ligne, annuaire des entreprises.
-- Le registre (« Élèves par classe ») et SUIVI&PFMP sont purgés par l'espace enseignant, avec leurs propres sauvegardes.

create table if not exists public.melec_purges (
  id uuid primary key default gen_random_uuid(),
  class_name text not null check (char_length(class_name) between 1 and 120),
  counts jsonb not null default '{}'::jsonb,
  done_at timestamptz not null default now(),
  done_by uuid
);
alter table public.melec_purges enable row level security;
drop policy if exists melec_purges_lecture on public.melec_purges;
create policy melec_purges_lecture on public.melec_purges for select to authenticated
  using (exists (select 1 from public.teacher_accounts t where t.user_id = auth.uid()));
revoke all on public.melec_purges from anon;
grant select on public.melec_purges to authenticated;

create or replace function public.melec_purge_classe(p_classe text, p_mode text default 'inventaire', p_confirmation text default '')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  cle text := private.melec_normalise(p_classe);
  classes uuid[];
  registre text[];
  eleves uuid[];
  messages boolean := exists (select 1 from information_schema.columns
                              where table_schema = 'public' and table_name = 'contact_messages' and column_name = 'class_name');
  nb_messages int := 0;
  bilan jsonb;
  copie jsonb;
begin
  if not exists (select 1 from public.teacher_accounts t where t.user_id = auth.uid()) or not melec_security.session_suffisante() then
    raise exception 'Purge réservée à l’enseignant (Authenticator validé).' using errcode = '42501';
  end if;
  if cle = '' then raise exception 'Classe à purger non précisée.'; end if;
  if p_mode not in ('inventaire', 'sauvegarde', 'purger') then raise exception 'Mode de purge inconnu.'; end if;

  select coalesce(array_agg(c.id), '{}') into classes from public.teaching_classes c where private.melec_normalise(c.name) = cle;
  select coalesce(array_agg(distinct e->>'id'), '{}') into registre
  from public.melec_state s
  cross join lateral jsonb_array_elements(case when jsonb_typeof(s.data->'students') = 'array' then s.data->'students' else '[]'::jsonb end) e
  where s.user_id = auth.uid() and coalesce(e->>'id', '') <> '' and private.melec_normalise(e->>'className') = cle;
  select coalesce(array_agg(p.user_id), '{}') into eleves
  from public.student_profiles p
  where (p.class_id = any(classes) or p.roster_student_id = any(registre)
         or (p.approved_at is null and private.melec_normalise(p.requested_class) = cle))
    and not exists (select 1 from public.teacher_accounts t where t.user_id = p.user_id);
  if messages then
    execute 'select count(*) from public.contact_messages m where private.melec_normalise(m.class_name) = $1' into nb_messages using cle;
  end if;

  bilan := jsonb_build_object(
    'classe', p_classe,
    'classe_en_ligne', cardinality(classes) > 0,
    'eleves_registre', cardinality(registre),
    'comptes', cardinality(eleves),
    'reponses_tp', (select count(*) from public.tp_document_responses r where r.student_id = any(eleves)),
    'attributions_tp', (select count(*) from public.tp_assignments a where a.student_id = any(eleves)),
    'devis', (select count(*) from public.student_quotes q where q.student_id = any(eleves)),
    'cv_lettres', (select count(*) from public.student_career_docs d where d.student_id = any(eleves)),
    'demarches_pfmp', (select count(*) from public.pfmp_reports r where r.student_id = any(eleves)),
    'suivis_pfmp', (select count(*) from public.pfmp_followups f where f.student_id = any(eleves)),
    'inventaires_magasin', (select count(*) from public.store_counts c where c.student_id = any(eleves)),
    'messages', nb_messages,
    'codes_inscription', (select count(*) from private.melec_codes_inscription c where c.roster_student_id = any(registre)));

  if p_mode = 'inventaire' then return bilan; end if;

  if p_mode = 'sauvegarde' then
    copie := jsonb_build_object(
      'comptes', coalesce((select jsonb_agg(to_jsonb(p) || jsonb_build_object('email', u.email)) from public.student_profiles p
                           left join auth.users u on u.id = p.user_id where p.user_id = any(eleves)), '[]'::jsonb),
      'reponses_tp', coalesce((select jsonb_agg(to_jsonb(r)) from public.tp_document_responses r where r.student_id = any(eleves)), '[]'::jsonb),
      'attributions_tp', coalesce((select jsonb_agg(to_jsonb(a)) from public.tp_assignments a where a.student_id = any(eleves)), '[]'::jsonb),
      'devis', coalesce((select jsonb_agg(to_jsonb(q)) from public.student_quotes q where q.student_id = any(eleves)), '[]'::jsonb),
      'cv_lettres', coalesce((select jsonb_agg(to_jsonb(d)) from public.student_career_docs d where d.student_id = any(eleves)), '[]'::jsonb),
      'demarches_pfmp', coalesce((select jsonb_agg(to_jsonb(r)) from public.pfmp_reports r where r.student_id = any(eleves)), '[]'::jsonb),
      'reservations_pfmp', coalesce((select jsonb_agg(to_jsonb(r)) from public.pfmp_reservations r where r.student_id = any(eleves)), '[]'::jsonb),
      'suivis_pfmp', coalesce((select jsonb_agg(to_jsonb(f)) from public.pfmp_followups f where f.student_id = any(eleves)), '[]'::jsonb),
      'inventaires_magasin', coalesce((select jsonb_agg(to_jsonb(c)) from public.store_counts c where c.student_id = any(eleves)), '[]'::jsonb));
    if messages then
      execute 'select coalesce(jsonb_agg(to_jsonb(m)), ''[]''::jsonb) from public.contact_messages m where private.melec_normalise(m.class_name) = $1'
        into bilan using cle;
      copie := copie || jsonb_build_object('messages', bilan);
    end if;
    return copie;
  end if;

  -- Purge : la confirmation doit redonner le nom de la classe.
  if private.melec_normalise(p_confirmation) <> cle then
    raise exception 'Confirmation incorrecte : retapez exactement le nom de la classe.';
  end if;
  delete from public.tp_document_responses r where r.student_id = any(eleves);
  delete from public.tp_assignments a where a.student_id = any(eleves);
  delete from public.student_quotes q where q.student_id = any(eleves);
  delete from public.student_career_docs d where d.student_id = any(eleves);
  delete from public.pfmp_reservations r where r.student_id = any(eleves);
  delete from public.pfmp_reports r where r.student_id = any(eleves);
  delete from public.pfmp_followups f where f.student_id = any(eleves);
  delete from public.store_counts c where c.student_id = any(eleves);
  if messages then
    execute 'delete from public.contact_messages m where private.melec_normalise(m.class_name) = $1' using cle;
  end if;
  delete from private.melec_codes_inscription c where c.roster_student_id = any(registre);
  delete from public.student_profiles p where p.user_id = any(eleves);
  delete from auth.users u where u.id = any(eleves)
    and not exists (select 1 from public.teacher_accounts t where t.user_id = u.id);
  insert into public.melec_purges(class_name, counts, done_by) values (p_classe, bilan, auth.uid());
  return bilan;
end $$;

revoke all on function public.melec_purge_classe(text, text, text) from public, anon;
grant execute on function public.melec_purge_classe(text, text, text) to authenticated;

-- Retour arrière (la fonction seule ; les données supprimées ne reviennent que par la sauvegarde) :
-- drop function if exists public.melec_purge_classe(text, text, text); drop table if exists public.melec_purges;
