-- Mes outils : l'enseignant peut « nettoyer » sa liste des CV et lettres (11/12/2026).
-- Masquer un document ne touche qu'à l'affichage côté enseignant : le document de l'élève reste intact
-- et cette information n'est pas affichée à l'élève. Seul l'enseignant peut masquer ou réafficher.
-- Un document que l'élève (r)envoie pour relecture réapparaît automatiquement.

alter table public.student_career_docs add column if not exists teacher_hidden_at timestamptz;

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
    new.teacher_comment := ''; new.reviewed_at := null; new.reviewed_by := null; new.teacher_hidden_at := null;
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
    new.teacher_hidden_at := old.teacher_hidden_at;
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
    -- Document (r)envoyé pour relecture : il réapparaît dans la liste de l'enseignant.
    if new.review_status = 'submitted' and new.submitted_at is distinct from old.submitted_at then new.teacher_hidden_at := null; end if;
    new.updated_at := now();
  end if;
  return new;
end $$;

-- Retour arrière : réappliquer 20261206100100_documents_candidature_revalidation.sql, puis
-- alter table public.student_career_docs drop column if exists teacher_hidden_at;
