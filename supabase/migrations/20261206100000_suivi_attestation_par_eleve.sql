-- Revue de sécurité du 6 décembre 2026 — SUIVI.
-- Une attestation est retrouvée par le couple PFMP + élève, jamais par l'identifiant envoyé par le navigateur :
-- un évaluateur ne peut plus lire ni écraser l'attestation d'un élève qui ne lui est pas confié.

create or replace function public.suivi_save_attestation(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r text := melec_security.suivi_require(); me text := melec_security.suivi_email();
        cur public.suivi_attestations; v_id text := p->>'id'; v_pfmp text := p->>'pfmpId'; v_student text := p->>'studentId';
        f jsonb := coalesce(p->'fields', '{}'::jsonb); res public.suivi_attestations;
begin
  if coalesce(v_id, '') = '' or coalesce(v_pfmp, '') = '' or coalesce(v_student, '') = '' then raise exception 'Attestation incomplète.'; end if;
  -- Recherche par le couple PFMP + élève uniquement : l'identifiant transmis ne peut pas viser
  -- l'attestation d'un autre élève (ni la lire, ni l'écraser par le « on conflict (id) »).
  select * into cur from public.suivi_attestations where pfmp_id = v_pfmp and student_id = v_student limit 1;
  if cur.id is null and exists (select 1 from public.suivi_attestations x where x.id = v_id) then
    raise exception 'Identifiant d''attestation déjà utilisé pour un autre élève.' using errcode = '42501';
  end if;
  if r <> 'admin' then
    if not exists (select 1 from melec_security.suivi_assignments(me) x where x.pfmp_id = v_pfmp and x.student_id = v_student) then
      raise exception 'Cet élève ne vous est pas confié pour cette PFMP.' using errcode = '42501';
    end if;
    if cur.id is not null and (cur.admin_locked or cur.signed_at is not null) then
      raise exception 'Attestation verrouillée ou déjà signée.' using errcode = '42501';
    end if;
    -- Champs réservés au responsable : repris de la version enregistrée (ou de la préparation automatique).
    if cur.id is not null then
      f := cur.fields || jsonb_build_object('absenceDays', f->'absenceDays', 'absenceDetails', f->'absenceDetails',
             'signedAtCity', f->'signedAtCity', 'signerName', f->'signerName');
    end if;
    insert into public.suivi_attestations (id, pfmp_id, student_id, teacher_email, fields, updated_at)
    values (coalesce(cur.id, v_id), v_pfmp, v_student, me, f, clock_timestamp())
    on conflict (id) do update set fields = excluded.fields, teacher_email = excluded.teacher_email, updated_at = excluded.updated_at
    returning * into res;
    return melec_security.suivi_attestation_json(res);
  end if;
  -- Responsable
  if cur.id is not null and cur.signed_at is not null and coalesce((p->>'adminLocked')::boolean, true) and not coalesce((p->>'manualUnlocked')::boolean, false) then
    raise exception 'Attestation signée : déverrouillez-la avant toute modification.';
  end if;
  insert into public.suivi_attestations (id, pfmp_id, student_id, teacher_email, fields, admin_locked, manual_unlocked, signed_at, signed_by, signature_hash, updated_at)
  values (coalesce(cur.id, v_id), v_pfmp, v_student, lower(coalesce(p->>'teacherEmail', '')), f,
          coalesce((p->>'adminLocked')::boolean, false), coalesce((p->>'manualUnlocked')::boolean, false), null, '', '', clock_timestamp())
  on conflict (id) do update set teacher_email = excluded.teacher_email, fields = excluded.fields,
    admin_locked = excluded.admin_locked, manual_unlocked = excluded.manual_unlocked,
    -- Déverrouiller annule la signature ; verrouiller conserve une signature existante.
    signed_at = case when excluded.admin_locked then public.suivi_attestations.signed_at end,
    signed_by = case when excluded.admin_locked then public.suivi_attestations.signed_by else '' end,
    signature_hash = case when excluded.admin_locked then public.suivi_attestations.signature_hash else '' end,
    updated_at = excluded.updated_at
  returning * into res;
  return melec_security.suivi_attestation_json(res);
end $$;
