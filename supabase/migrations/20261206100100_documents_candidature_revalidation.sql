-- Revue de sécurité du 6 décembre 2026 — Mes outils (CV et lettres).
-- 1. Un document validé puis modifié par l'élève repasse en brouillon (ou reste « envoyé » si l'élève le renvoie) :
--    la validation de l'enseignant ne couvre que le contenu qu'il a lu. Son avis reste affiché.
-- 2. La photo du CV est forcément une image intégrée (data:image/…), jamais une adresse externe qui permettrait
--    de savoir quand l'enseignant ouvre le document. « not valid » : les documents existants ne sont pas
--    revérifiés, seules les nouvelles écritures le sont.

create or replace function public.student_career_docs_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  teacher boolean := exists (select 1 from public.teacher_accounts t where t.user_id = auth.uid());
begin
  if tg_op = 'INSERT' then
    if teacher then raise exception 'Les documents sont créés par les élèves.'; end if;
    if (select count(*) from public.student_career_docs d where d.student_id = new.student_id) >= 40 then
      raise exception 'Limite atteinte : 40 documents par élève. Supprimez un ancien document.';
    end if;
    new.review_status := case when new.review_status = 'submitted' then 'submitted' else 'draft' end;
    new.submitted_at := case when new.review_status = 'submitted' then now() end;
    new.teacher_comment := ''; new.reviewed_at := null; new.reviewed_by := null;
    new.created_at := now(); new.updated_at := now();
    return new;
  end if;
  new.id := old.id; new.student_id := old.student_id; new.kind := old.kind; new.created_at := old.created_at;
  if teacher then
    -- L'enseignant répond seulement : le contenu de l'élève reste intact.
    new.data := old.data; new.title := old.title; new.updated_at := old.updated_at; new.submitted_at := old.submitted_at;
    if new.review_status not in ('changes', 'approved') then new.review_status := old.review_status; end if;
    if new.review_status is distinct from old.review_status or new.teacher_comment is distinct from old.teacher_comment then
      new.reviewed_at := now(); new.reviewed_by := auth.uid();
    else
      new.reviewed_at := old.reviewed_at; new.reviewed_by := old.reviewed_by;
    end if;
  else
    -- L'élève modifie son document et peut l'envoyer (ou le reprendre) ; l'avis de l'enseignant reste affiché.
    new.teacher_comment := old.teacher_comment; new.reviewed_at := old.reviewed_at; new.reviewed_by := old.reviewed_by;
    if new.review_status = 'submitted' and old.review_status is distinct from 'submitted' then
      new.submitted_at := now();
    elsif new.review_status in ('changes', 'approved') then
      new.review_status := old.review_status; new.submitted_at := old.submitted_at;
    elsif new.review_status = 'draft' then
      new.submitted_at := old.submitted_at;
    else
      new.submitted_at := old.submitted_at;
    end if;
    -- Document validé puis modifié par l'élève : la validation ne couvre plus ce contenu, il repasse en brouillon.
    if old.review_status = 'approved' and (new.data is distinct from old.data or new.title is distinct from old.title) then
      new.review_status := case when new.review_status = 'submitted' then 'submitted' else 'draft' end;
      new.submitted_at := case when new.review_status = 'submitted' then now() else old.submitted_at end;
    end if;
    new.updated_at := now();
  end if;
  return new;
end $$;

alter table public.student_career_docs drop constraint if exists student_career_docs_photo_integree;
alter table public.student_career_docs add constraint student_career_docs_photo_integree
  check (coalesce(data->>'photo', '') = '' or data->>'photo' ~ '^data:image/(jpeg|png|webp);base64,') not valid;
