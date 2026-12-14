-- Chronomètre des TP à l'heure du serveur (revue du code, 14/12/2026).
--
-- L'espace élève démarre un TP en écrivant started_at avec l'heure de l'ordinateur de l'élève :
-- un poste mal réglé, ou une heure avancée volontairement, faussait les 3 h 30.
-- Désormais, pour un compte qui n'est pas enseignant :
--   - le démarrage (started_at vide → rempli) prend toujours l'heure du serveur (now()) ;
--   - aucune autre colonne ne peut être modifiée (prolongation, validation, réactivation, élève, TP).
-- Les enseignants (teacher_accounts) et les opérations sans compte (éditeur SQL, fonctions de service)
-- ne sont pas concernés. Script sans effet sur les lignes existantes ; il peut être relancé.

create or replace function public.tp_assignments_heure_serveur()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  demande_demarrage boolean := old.started_at is null and new.started_at is not null;
begin
  if auth.uid() is null or exists (select 1 from public.teacher_accounts t where t.user_id = auth.uid()) then
    return new;
  end if;
  new := old;
  if demande_demarrage then
    new.started_at := now();
  end if;
  return new;
end;
$$;

revoke all on function public.tp_assignments_heure_serveur() from public, anon, authenticated;

drop trigger if exists tp_assignments_heure_serveur on public.tp_assignments;
create trigger tp_assignments_heure_serveur
  before update on public.tp_assignments
  for each row execute function public.tp_assignments_heure_serveur();
