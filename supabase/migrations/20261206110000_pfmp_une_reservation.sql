-- Revue de sécurité du 6 décembre 2026 — PFMP.
-- Un élève ne peut avoir qu'une seule entreprise « Accepté » à la fois (PFMP en cours ou à venir) :
-- il ne peut plus réserver toutes les entreprises libres et les retirer aux autres élèves.
-- Une PFMP dont la date de fin est passée ne compte plus. L'enseignant n'est pas limité.

create or replace function public.pfmp_save_report(
  p_id uuid, p_company uuid, p_student uuid, p_status text, p_date date,
  p_method text, p_contact text, p_notes text, p_start date, p_end date)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  teacher boolean := melec_security.est_enseignant();
  pupil uuid;
  existing public.pfmp_reports;
  reserved public.pfmp_reservations;
  item uuid;
begin
  if not melec_security.session_suffisante() then raise exception 'Validez Authenticator.' using errcode = '42501'; end if;
  if teacher then
    pupil := p_student;
    if not exists (select 1 from public.student_profiles s where s.user_id = pupil) then raise exception 'Élève inconnu.'; end if;
  elsif melec_security.eleve_actif() then
    pupil := auth.uid();
    if p_student is not null and p_student <> pupil then raise exception 'Démarche inaccessible.' using errcode = '42501'; end if;
  else
    raise exception 'Accès refusé.' using errcode = '42501';
  end if;
  if p_status not in ('À contacter', 'En attente', 'Accepté', 'Refusé', 'À relancer') then raise exception 'Statut inconnu.'; end if;
  -- Verrou sur l'entreprise : deux demandes simultanées sont traitées l'une après l'autre.
  perform 1 from public.pfmp_companies where id = p_company for update;
  if not found then raise exception 'Entreprise inconnue.'; end if;
  select * into reserved from public.pfmp_reservations where company_id = p_company;
  if not teacher and reserved.company_id is not null and reserved.student_id <> pupil then
    raise exception 'Cette entreprise a déjà accepté un élève.' using errcode = '23505';
  end if;
  if p_id is not null then
    select * into existing from public.pfmp_reports where id = p_id;
    if found and (existing.student_id <> pupil or existing.company_id <> p_company) then
      raise exception 'Démarche inaccessible.' using errcode = '42501';
    end if;
  end if;
  item := coalesce(existing.id, p_id, gen_random_uuid());
  -- Une seule entreprise acceptée à la fois par élève : une PFMP est « en cours » tant que sa date de fin
  -- n'est pas passée (ou pas renseignée). L'enseignant n'est pas limité.
  if not teacher and p_status = 'Accepté' then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(pupil::text, 1));
    if exists (select 1 from public.pfmp_reservations r join public.pfmp_reports rep on rep.id = r.report_id
               where r.student_id = pupil and r.report_id <> item
                 and (rep.end_date is null or rep.end_date >= current_date)) then
      raise exception 'Vous avez déjà une entreprise acceptée pour une PFMP en cours ou à venir. Passez-la en « Refusé » ou demandez à votre enseignant de la libérer avant d''en accepter une autre.';
    end if;
  end if;
  if reserved.company_id is not null and (reserved.student_id <> pupil or (p_status = 'Accepté' and reserved.report_id <> item)) then
    raise exception 'Cette entreprise a déjà accepté un élève.' using errcode = '23505';
  end if;
  insert into public.pfmp_reports (id, company_id, student_id, status, date, method, contact, notes, start_date, end_date)
  values (item, p_company, pupil, p_status, coalesce(p_date, current_date), left(coalesce(p_method, ''), 100),
          left(coalesce(p_contact, ''), 500), left(coalesce(p_notes, ''), 5000), p_start, p_end)
  on conflict (id) do update set status = excluded.status, date = excluded.date, method = excluded.method,
    contact = excluded.contact, notes = excluded.notes, start_date = excluded.start_date, end_date = excluded.end_date, updated_at = now();
  if p_status = 'Accepté' then
    insert into public.pfmp_reservations (company_id, student_id, report_id) values (p_company, pupil, item) on conflict (company_id) do nothing;
  else
    delete from public.pfmp_reservations where company_id = p_company and report_id = item;
  end if;
  return jsonb_build_object('id', item, 'status', p_status);
end $$;
