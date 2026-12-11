-- L'Atelier MELEC : modèles de CV et de lettres ajoutés par l'enseignant.
-- L'enseignant compose un modèle dans l'éditeur (CV ou lettre) et le publie : il apparaît dans la
-- Bibliothèque des élèves, qui en font une copie dans leurs documents puis la complètent.
-- Les élèves ne peuvent que lire les modèles publiés ; seul un compte enseignant les crée ou les modifie.

create table if not exists public.career_doc_models (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('cv', 'lm')),
  title text not null default '' check (char_length(title) <= 120),
  description text not null default '' check (char_length(description) <= 300),
  data jsonb not null default '{}'::jsonb
    check (jsonb_typeof(data) = 'object' and pg_column_size(data) <= 600000),
  published boolean not null default false,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists career_doc_models_list_idx on public.career_doc_models (published, kind, updated_at desc);

create or replace function public.career_doc_models_touch()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then new.id := old.id; new.created_by := old.created_by; new.created_at := old.created_at; end if;
  new.updated_at := now();
  return new;
end $$;
revoke all on function public.career_doc_models_touch() from public, anon, authenticated;
drop trigger if exists career_doc_models_touch on public.career_doc_models;
create trigger career_doc_models_touch before insert or update on public.career_doc_models
  for each row execute function public.career_doc_models_touch();

alter table public.career_doc_models enable row level security;
revoke all on public.career_doc_models from anon;
grant select, insert, update, delete on public.career_doc_models to authenticated;

drop policy if exists career_doc_models_teacher on public.career_doc_models;
create policy career_doc_models_teacher on public.career_doc_models
  for all to authenticated
  using (exists (select 1 from public.teacher_accounts t where t.user_id = (select auth.uid())))
  with check (exists (select 1 from public.teacher_accounts t where t.user_id = (select auth.uid())));

drop policy if exists career_doc_models_student_read on public.career_doc_models;
create policy career_doc_models_student_read on public.career_doc_models
  for select to authenticated
  using (
    published
    and exists (select 1 from public.student_profiles s
                where s.user_id = (select auth.uid()) and s.approved_at is not null and s.blocked_at is null)
  );

-- Même règle que les autres tables : session « aal2 » obligatoire pour un compte enseignant.
drop policy if exists melec_aal2_obligatoire on public.career_doc_models;
create policy melec_aal2_obligatoire on public.career_doc_models
  as restrictive for all to authenticated
  using ((select melec_security.session_suffisante()))
  with check ((select melec_security.session_suffisante()));

-- Retour arrière : drop table if exists public.career_doc_models; drop function if exists public.career_doc_models_touch();
