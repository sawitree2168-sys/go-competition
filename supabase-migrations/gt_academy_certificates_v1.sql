-- ใบประกาศของนักเรียนในสถาบัน (19 Dec 2026): every student's certificates (award AND participation) in one call,
-- with whether the family has downloaded each one, so teachers know whom to remind. Read-only.
create or replace function gt_private.academy_certificates_v1(p_academy uuid)
returns jsonb language sql stable security definer set search_path to 'public', 'gt_private', 'pg_temp' as $$
  with st as materialized (select s.athlete_id from gt_private.academy_students(p_academy) s),
  c as materialized (
    select st.athlete_id, e cert, (e->>'tournament_id')::uuid tid, e->>'division_id' div,
           case when e->>'kind' = 'medal' or (e->>'kind' = 'placement' and (e->>'pos')::int <= 6) then 'award' else 'participation' end grp
    from st cross join lateral jsonb_array_elements(public.gt_athlete_certificates_v1(st.athlete_id)) e
    -- withdrew before playing (e.g. moved to another division): there will never be a certificate
    where not (e->>'kind' is null and exists (select 1 from gt_registrations r where r.athlete_id = st.athlete_id
               and r.division_id::text = e->>'division_id' and r.registration_status = 'withdrawn'))
  )
  select coalesce(jsonb_agg(jsonb_build_object('athlete_id', c.athlete_id, 'name', a.full_name, 'photo', nullif(btrim(a.avatar_url), ''), 'cert', c.cert, 'group', c.grp,
           'own', coalesce(u.own, 0), 'teacher', coalesce(u.teacher, 0), 'last', u.last)
         order by c.cert->>'event_date' desc nulls last, a.full_name, c.cert->>'division'), '[]'::jsonb)
  from c join gt_athletes a on a.id = c.athlete_id
  left join lateral (
    select count(*) filter (where v.detail->>'by' is distinct from 'institution') own,
           count(*) filter (where v.detail->>'by' = 'institution') teacher, max(v.at) last
    from gt_private.usage_events_v1 v
    -- downloads counted before 20 Dec 2026 do not name the division: match them by award / participation instead
    where v.feature = 'cert_download' and v.tournament_id = c.tid and v.athlete_id = c.athlete_id
      and case when v.detail ? 'div' then v.detail->>'div' = c.div else v.detail->>'grp' = c.grp end
  ) u on true
$$;
revoke all on function gt_private.academy_certificates_v1(uuid) from public, anon, authenticated;

create or replace function public.gt_academy_certificates_v1(p_academy uuid)
returns jsonb language plpgsql stable security definer set search_path to 'public', 'gt_private', 'pg_temp' as $$
begin
  if coalesce(gt_private.academy_role(p_academy), '') not in ('admin', 'active') then return jsonb_build_object('ok', false, 'error', 'NO_ACCESS'); end if;
  return jsonb_build_object('ok', true, 'items', gt_private.academy_certificates_v1(p_academy));
end $$;
revoke all on function public.gt_academy_certificates_v1(uuid) from public, anon;
grant execute on function public.gt_academy_certificates_v1(uuid) to authenticated;
