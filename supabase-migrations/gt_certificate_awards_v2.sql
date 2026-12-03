-- ใบประกาศ v2 (3 Dec 2026): เกณฑ์รางวัล + ผลที่แอดมินยืนยันแล้วเท่านั้น + แม่แบบ 2 แบบ (ได้รับรางวัล / เข้าร่วม)
-- • รุ่นจัดอันดับ: จัดอันดับแยกตามรุ่นและสาย (A/B ไม่รวมกัน) · อันดับ 1–6 ได้รางวัล (ชนะเลิศ, รองชนะเลิศอันดับ 1–5) · 7 ขึ้นไป = เข้าร่วม
-- • รุ่นเฟรนชิพ (friendship_wins) แต่ละรุ่นแยกกัน: นับจำนวนกระดานที่ชนะ (รวมบาย ตามกติกาเดิมของเว็บ) ไม่ใช่อันดับ
--     ชนะ ≥ ทอง (4) = เหรียญทอง · ≥ เงิน (3) = เหรียญเงิน · ≥ ทองแดง (2) = เหรียญทองแดง · 0–1 = เข้าร่วม
-- • กลุ่ม = รุ่น + สาย · ผลครบ = ทุกโต๊ะยืนยันแล้ว และลงผลครบทุกรอบ (total_rounds) · แอดมินกด "ยืนยันผล" ทีละกลุ่ม → เก็บผลสรุปไว้ (snapshot)
-- • อันดับเรียงตามคะแนน → SOS → SOSOS (gt_division_standings_v3) · ถ้าเท่ากันทั้งสามค่า อันดับเท่ากันและได้รางวัลเดียวกัน (ตารางเตือนก่อนยืนยัน)
-- • ถ้าผลเปลี่ยนหลังยืนยัน (fingerprint ไม่ตรง) กลุ่มนั้นกลับเป็น "รอยืนยันผล" จนกว่าจะยืนยันใหม่
-- • นักกีฬาในกลุ่มที่ยังไม่ยืนยัน: ใบประกาศขึ้น "รอยืนยันผล" (ไม่ออกเป็นแบบเข้าร่วม)
-- • certificate_template.bg_participation = รูปแม่แบบ "เข้าร่วม" (ไม่มี = ใช้ bg เดียวกัน)

-- ---------- rule ----------
create or replace function gt_private.cert_award_v2(p_scheme text, p_pos integer, p_wins integer, p_withdrawn boolean,
  p_gold integer, p_silver integer, p_bronze integer) returns jsonb
 language sql immutable
as $$
  select case
    when p_scheme = 'friendship_wins' then
      case when not coalesce(p_withdrawn, false) and coalesce(p_wins, 0) >= coalesce(p_gold, 4) then '{"kind":"medal","medal":"gold"}'::jsonb
           when not coalesce(p_withdrawn, false) and coalesce(p_wins, 0) >= coalesce(p_silver, 3) then '{"kind":"medal","medal":"silver"}'::jsonb
           when not coalesce(p_withdrawn, false) and coalesce(p_wins, 0) >= coalesce(p_bronze, 2) then '{"kind":"medal","medal":"bronze"}'::jsonb
           else '{"kind":"participation"}'::jsonb end
    when not coalesce(p_withdrawn, false) and p_pos between 1 and 6 then jsonb_build_object('kind', 'placement', 'pos', p_pos)
    else '{"kind":"participation"}'::jsonb end
$$;

-- every athlete of one division with the award, per pool ('' = not split)
drop function if exists gt_private.cert_rows_v2(uuid);
create or replace function gt_private.cert_rows_v2(p_division uuid) returns table(pool text, athlete_id uuid, name text, institution text,
  pos integer, wins integer, byes integer, withdrawn boolean, award jsonb, score numeric, sos numeric, sosos numeric)
 language sql stable security definer set search_path = public, gt_private
as $$
  select coalesce(s.pool_label, ''), s.athlete_id, s.display_name, s.institution, s.pos, s.wins, s.byes, s.withdrawn,
    gt_private.cert_award_v2(d.award_scheme, s.pos, s.wins + s.byes, s.withdrawn, d.friendship_gold_min_wins, d.friendship_silver_min_wins, d.friendship_bronze_min_wins),
    s.score, s.sos, s.sosos
  from gt_divisions d cross join lateral gt_division_standings_v3(d.id) s
  where d.id = p_division
$$;

-- results complete for one group: no table waiting and every round entered
create or replace function gt_private.cert_group_state_v2(p_division uuid, p_pool text) returns jsonb
 language sql stable security definer set search_path = public, gt_private
as $$
  select jsonb_build_object(
    'total', d.total_rounds,
    'done', (select count(distinct m.round_number) from gt_matches m where m.division_id = d.id and coalesce(m.pool_label, '') = coalesce(p_pool, '') and m.state = 'verified'),
    'waiting', (select count(*) from gt_matches m where m.division_id = d.id and coalesce(m.pool_label, '') = coalesce(p_pool, '') and m.state not in ('verified', 'void')),
    'complete', d.total_rounds is not null
      and not exists (select 1 from gt_matches m where m.division_id = d.id and coalesce(m.pool_label, '') = coalesce(p_pool, '') and m.state not in ('verified', 'void'))
      and (select count(distinct m.round_number) from gt_matches m where m.division_id = d.id and coalesce(m.pool_label, '') = coalesce(p_pool, '') and m.state = 'verified') >= d.total_rounds)
  from gt_divisions d where d.id = p_division
$$;

-- what the admin confirms (any later change to a result changes this)
create or replace function gt_private.cert_fingerprint_v2(p_division uuid, p_pool text) returns text
 language sql stable security definer set search_path = public, gt_private
as $$
  select md5(coalesce(string_agg(r.athlete_id::text || ':' || coalesce(r.pos, 0) || ':' || r.wins || ':' || r.byes || ':' || r.withdrawn || ':' || r.award::text, '|' order by r.athlete_id), ''))
  from gt_private.cert_rows_v2(p_division) r where r.pool = coalesce(p_pool, '')
$$;

create table if not exists gt_private.cert_confirm_v2 (
  division_id uuid not null references public.gt_divisions(id) on delete cascade,
  pool text not null default '',
  tournament_id uuid not null references public.gt_tournaments(id) on delete cascade,
  fingerprint text not null,
  snapshot jsonb not null,          -- [{a, pos, wins, byes, kind, place, medal}]
  confirmed_by uuid, confirmed_at timestamptz not null default now(),
  primary key (division_id, pool)
);
alter table gt_private.cert_confirm_v2 enable row level security;

-- ---------- ผู้จัด: ตารางตรวจ + ยืนยัน ----------
create or replace function public.gt_staff_certificate_review_v2(p_tournament uuid) returns jsonb
 language plpgsql stable security definer set search_path = public, gt_private
as $$
declare v jsonb;
begin
  perform gt_require_tournament_staff_v1(p_tournament);
  select coalesce(jsonb_agg(g order by g->>'sort'), '[]'::jsonb) into v from (
    select jsonb_build_object(
      'sort', d.name || '|' || grp.pool,
      'division_id', d.id, 'division', d.name, 'pool', nullif(grp.pool, ''), 'scheme', coalesce(d.award_scheme, 'ranking'),
      'thresholds', jsonb_build_object('gold', d.friendship_gold_min_wins, 'silver', d.friendship_silver_min_wins, 'bronze', d.friendship_bronze_min_wins),
      'state', gt_private.cert_group_state_v2(d.id, grp.pool),
      'fingerprint', gt_private.cert_fingerprint_v2(d.id, grp.pool),
      'confirmed_at', c.confirmed_at,
      'confirmed_by', (select coalesce(e.display_name, a.full_name) from auth.users u left join gt_private.easy_accounts_v1 e on e.user_id = u.id
                       left join gt_athletes a on a.claimed_by = u.id where u.id = c.confirmed_by limit 1),
      'changed', c.fingerprint is not null and c.fingerprint <> gt_private.cert_fingerprint_v2(d.id, grp.pool),
      'rows', (select coalesce(jsonb_agg(jsonb_build_object('athlete_id', r.athlete_id, 'name', r.name, 'institution', r.institution, 'pos', r.pos,
                 'wins', r.wins, 'byes', r.byes, 'withdrawn', r.withdrawn,
                 'score', r.score, 'sos', r.sos, 'sosos', r.sosos) || r.award order by r.withdrawn, r.pos nulls last, r.wins + r.byes desc, r.name), '[]'::jsonb)
               from gt_private.cert_rows_v2(d.id) r where r.pool = grp.pool)) g
    from gt_divisions d
    cross join lateral (select distinct coalesce(r.pool_label, '') pool from gt_registrations r
                        where r.division_id = d.id and r.registration_status in ('confirmed', 'withdrawn')) grp
    left join gt_private.cert_confirm_v2 c on c.division_id = d.id and c.pool = grp.pool
    where d.tournament_id = p_tournament) x;
  return jsonb_build_object('ok', true, 'groups', v);
end $$;

/** p_confirm=true needs complete results and the fingerprint the admin looked at (so nothing changed in between). */
create or replace function public.gt_staff_certificate_confirm_v2(p_tournament uuid, p_division uuid, p_pool text, p_confirm boolean, p_fingerprint text default null)
returns jsonb language plpgsql security definer set search_path = public, gt_private
as $$
declare v_pool text := coalesce(p_pool, ''); v_fp text; v_state jsonb;
begin
  perform gt_require_tournament_staff_v1(p_tournament);
  if not exists (select 1 from gt_divisions d where d.id = p_division and d.tournament_id = p_tournament) then
    return jsonb_build_object('ok', false, 'error', 'NOT_FOUND'); end if;
  if not coalesce(p_confirm, false) then
    delete from gt_private.cert_confirm_v2 where division_id = p_division and pool = v_pool;
    return jsonb_build_object('ok', true, 'confirmed', false);
  end if;
  v_state := gt_private.cert_group_state_v2(p_division, v_pool);
  if not (v_state->>'complete')::boolean then return jsonb_build_object('ok', false, 'error', 'INCOMPLETE', 'state', v_state); end if;
  v_fp := gt_private.cert_fingerprint_v2(p_division, v_pool);
  if p_fingerprint is distinct from v_fp then return jsonb_build_object('ok', false, 'error', 'CHANGED'); end if;
  insert into gt_private.cert_confirm_v2 (division_id, pool, tournament_id, fingerprint, snapshot, confirmed_by, confirmed_at)
  select p_division, v_pool, p_tournament, v_fp,
    coalesce(jsonb_agg(jsonb_build_object('a', r.athlete_id, 'pos', r.pos, 'wins', r.wins, 'byes', r.byes) || r.award), '[]'::jsonb), auth.uid(), now()
  from gt_private.cert_rows_v2(p_division) r where r.pool = v_pool
  on conflict (division_id, pool) do update set fingerprint = excluded.fingerprint, snapshot = excluded.snapshot,
    confirmed_by = excluded.confirmed_by, confirmed_at = excluded.confirmed_at;
  return jsonb_build_object('ok', true, 'confirmed', true);
end $$;

-- ---------- แม่แบบ: เพิ่ม bg_participation ----------
create or replace function public.gt_staff_set_certificate_template_v1(p_tournament uuid, p_template jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v jsonb; v_bg text; v_bg2 text;
  num constant text := '^-?[0-9]+(\.[0-9]+)?$';
  pic text := '^https://[a-z0-9]+\.supabase\.co/storage/v1/object/public/gt-site-assets/certificate-bg/' || p_tournament::text || '/[0-9a-f-]{36}\.(jpg|png|webp)$';
begin
  perform gt_require_tournament_staff_v1(p_tournament);
  v_bg := p_template->>'bg';
  v_bg2 := nullif(p_template->>'bg_participation', '');
  if p_template is null or jsonb_typeof(p_template) <> 'object' or coalesce(v_bg, '') = '' then
    update gt_tournaments set certificate_template = null where id = p_tournament;
    return jsonb_build_object('ok', true, 'template', null);
  end if;
  if v_bg !~ pic or (v_bg2 is not null and v_bg2 !~ pic) then return jsonb_build_object('ok', false, 'error', 'bad_image'); end if;
  v := jsonb_build_object(
    'bg', v_bg, 'bg_participation', v_bg2,
    'name_y', least(0.95, greatest(0.05, case when p_template->>'name_y' ~ num then (p_template->>'name_y')::numeric else 0.45 end)),
    'award_y', least(0.97, greatest(0.05, case when p_template->>'award_y' ~ num then (p_template->>'award_y')::numeric else 0.56 end)),
    'size', least(200, greatest(40, case when p_template->>'size' ~ num then (p_template->>'size')::numeric else 104 end)),
    'color', case when p_template->>'color' ~ '^#[0-9a-fA-F]{6}$' then p_template->>'color' else '#0b2a5b' end,
    'division', coalesce((p_template->>'division')::boolean, true),
    'number', coalesce((p_template->>'number')::boolean, false));
  update gt_tournaments set certificate_template = v where id = p_tournament;
  return jsonb_build_object('ok', true, 'template', v);
end $$;

-- ---------- นักกีฬา: จากผลที่ยืนยันแล้วเท่านั้น ----------
-- same name/shape as before (profile, institution pages keep working) + 'pending', 'pool'; award from the confirmed snapshot
create or replace function public.gt_athlete_certificates_v1(p_athlete uuid)
returns jsonb language sql stable security definer set search_path = public, gt_private as $$
  with regs as (
    select r.id reg_id, r.division_id, coalesce(r.pool_label, '') pool, t.id tid, t.title, t.event_date, t.venue, t.certificates_open,
           t.certificate_signers, t.certificate_template, o.name organizer, d.name dname
    from gt_registrations r join gt_tournaments t on t.id = r.tournament_id join gt_divisions d on d.id = r.division_id
    left join gt_organizers o on o.id = t.organizer_id
    where r.athlete_id = p_athlete and (t.published and not t.pairing_preview) and r.registration_status in ('confirmed', 'withdrawn')
  ),
  conf as (
    select r.reg_id, (select e from jsonb_array_elements(c.snapshot) e where e->>'a' = p_athlete::text limit 1) as mine
    from regs r join gt_private.cert_confirm_v2 c on c.division_id = r.division_id and c.pool = r.pool
    where r.certificates_open and c.fingerprint = gt_private.cert_fingerprint_v2(r.division_id, r.pool)
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'tournament_id', r.tid, 'title', r.title, 'event_date', r.event_date, 'venue', r.venue, 'organizer', r.organizer,
      'division_id', r.division_id, 'division', r.dname, 'pool', nullif(r.pool, ''), 'open', r.certificates_open,
      'pending', r.certificates_open and f.mine is null,
      'signers', case when r.certificates_open then r.certificate_signers else '[]'::jsonb end,
      'template', case when r.certificates_open then r.certificate_template end,
      'number', case when f.mine is not null then 'GT-' || upper(left(replace(r.reg_id::text, '-', ''), 8)) end,
      'kind', f.mine->>'kind',
      'pos', case when f.mine->>'kind' = 'placement' then (f.mine->>'pos')::int end,
      'medal', case when f.mine->>'kind' = 'medal' then f.mine->>'medal' end)
    order by r.event_date desc nulls last, r.title, r.dname), '[]'::jsonb)
  from regs r left join conf f on f.reg_id = r.reg_id
$$;

revoke all on function gt_private.cert_award_v2(text, integer, integer, boolean, integer, integer, integer), gt_private.cert_rows_v2(uuid),
  gt_private.cert_group_state_v2(uuid, text), gt_private.cert_fingerprint_v2(uuid, text) from public, anon, authenticated;
revoke all on function public.gt_staff_certificate_review_v2(uuid), public.gt_staff_certificate_confirm_v2(uuid, uuid, text, boolean, text) from public, anon;
grant execute on function public.gt_staff_certificate_review_v2(uuid), public.gt_staff_certificate_confirm_v2(uuid, uuid, text, boolean, text) to authenticated;
grant execute on function public.gt_athlete_certificates_v1(uuid) to anon, authenticated;
