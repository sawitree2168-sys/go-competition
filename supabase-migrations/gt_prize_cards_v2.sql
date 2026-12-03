-- เงินรางวัลนักกีฬา v2 (3 Dec 2026)
-- • หน้ารางวัลของผู้จัด: รายชื่อขึ้นทันทีเมื่อกลุ่มนั้นลงผลครบทุกรอบ (prize_winners_v2, ติดป้าย 'ยังไม่ยืนยัน') และเมื่อยืนยันแล้วใช้ผลที่ยืนยัน
-- • ฝั่งนักกีฬา (การ์ด, หน้ารางวัลของฉัน): เฉพาะผลที่แอดมินยืนยันแล้ว (prize_winners_v1 = cert_confirm_v2 + fingerprint ตรง)
-- • ตั้งเงินรางวัลได้อันดับ 1–6 · แยกตามสายได้ (pool '' = ใช้กับทุกสาย/ทั้งรุ่น; ตั้งเฉพาะสายจะใช้ค่าสายนั้นก่อน)
-- • ไม่มีการเดาจำนวนเงิน: ไม่มีกติกาเงินของอันดับนั้น = ไม่มีการ์ด
-- • การ์ด "เงินรางวัลนักกีฬา" ของเจ้าของบัญชี: gt_my_prize_cards_v2 · หนึ่งการ์ดต่อ (รุ่น, นักกีฬา) · งานทดสอบ/โหมดทดสอบไม่นับ
-- • สถานะได้รับแล้ว = ผู้จัดกด "โอนแล้ว" (หน้ารางวัล) หรือ "บันทึกว่าจ่ายแล้ว" (เอกสารการรับเงิน) เท่านั้น
-- • กันรายการซ้ำในเอกสารการรับเงิน: เงินรางวัลที่ยังไม่ยกเลิก 1 รายการต่อนักกีฬาต่องาน

-- ---------- กติกาเงินรางวัล: อันดับ 1–6 + สาย ----------
alter table public.gt_prize_rules_v1 add column if not exists pool text not null default '';
alter table public.gt_prize_rules_v1 drop constraint if exists gt_prize_rules_v1_place_check;
alter table public.gt_prize_rules_v1 add constraint gt_prize_rules_v1_place_check check (place between 1 and 6);
alter table public.gt_prize_rules_v1 drop constraint if exists gt_prize_rules_v1_pkey;
alter table public.gt_prize_rules_v1 add constraint gt_prize_rules_v1_pkey primary key (division_id, pool, place);

create or replace function public.gt_staff_set_prize_rule_v2(p_division uuid, p_pool text, p_place integer, p_cash integer, p_trophy boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_t uuid; v_pool text := upper(btrim(coalesce(p_pool, '')));
begin
  select tournament_id into v_t from gt_divisions where id = p_division;
  perform gt_require_tournament_staff_v1(v_t);
  if p_place not between 1 and 6 then raise exception 'อันดับ 1–6 เท่านั้น'; end if;
  if v_pool !~ '^[A-Z]?$' then raise exception 'สายไม่ถูกต้อง'; end if;
  if coalesce(p_cash, 0) = 0 and not coalesce(p_trophy, false) then
    delete from gt_prize_rules_v1 where division_id = p_division and pool = v_pool and place = p_place;
  else
    insert into gt_prize_rules_v1(division_id, pool, place, cash, trophy) values (p_division, v_pool, p_place, greatest(coalesce(p_cash, 0), 0), coalesce(p_trophy, false))
    on conflict (division_id, pool, place) do update set cash = excluded.cash, trophy = excluded.trophy;
  end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.gt_staff_set_prize_rule_v1(p_division uuid, p_place integer, p_cash integer, p_trophy boolean)
returns jsonb language sql security definer set search_path = public as $$
  select public.gt_staff_set_prize_rule_v2(p_division, '', p_place, p_cash, p_trophy)
$$;

create or replace function public.gt_staff_prize_setup_v1(p_tournament uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform gt_require_tournament_staff_v1(p_tournament);
  return jsonb_build_object(
    'open', (select prizes_open from gt_tournaments where id = p_tournament),
    'divisions', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'name', d.name, 'friendship', d.award_scheme = 'friendship_wins',
        'pools', coalesce((select jsonb_agg(distinct r.pool_label order by r.pool_label) from gt_registrations r
                           where r.division_id = d.id and r.registration_status in ('confirmed', 'withdrawn') and coalesce(r.pool_label, '') <> ''), '[]'::jsonb),
        'rules', coalesce((select jsonb_agg(jsonb_build_object('pool', r.pool, 'place', r.place, 'cash', r.cash, 'trophy', r.trophy) order by r.pool, r.place)
                           from gt_prize_rules_v1 r where r.division_id = d.id), '[]'::jsonb)) order by d.name)
      from gt_divisions d where d.tournament_id = p_tournament), '[]'::jsonb));
end $$;

-- ---------- ผู้ได้รางวัล: จากผลที่ยืนยันแล้ว ----------
create or replace function gt_private.prize_winners_v1(p_tournament uuid)
returns table(division_id uuid, division text, pool text, place integer, athlete_id uuid, name text, institution text, cash integer, trophy boolean)
language sql stable security definer set search_path = public, gt_private as $$
  select d.id, d.name, nullif(c.pool, ''), (e->>'pos')::int, a.id, a.full_name,
         coalesce(nullif((select g.display_institution from gt_registrations g where g.division_id = d.id and g.athlete_id = a.id limit 1), ''), a.school_name),
         rl.cash, rl.trophy
  from gt_divisions d
  join gt_private.cert_confirm_v2 c on c.division_id = d.id and c.fingerprint = gt_private.cert_fingerprint_v2(d.id, c.pool)
  cross join lateral jsonb_array_elements(c.snapshot) e
  join gt_athletes a on a.id = (e->>'a')::uuid
  cross join lateral (select r.cash, r.trophy from gt_prize_rules_v1 r
                      where r.division_id = d.id and r.place = (e->>'pos')::int and r.pool in (c.pool, '')
                      order by (r.pool = c.pool) desc limit 1) rl
  where d.tournament_id = p_tournament and coalesce(d.award_scheme, 'ranking') <> 'friendship_wins'
    and e->>'kind' = 'placement' and (rl.cash > 0 or rl.trophy)
$$;

-- organiser board: confirmed groups (snapshot) + groups whose results are complete but not confirmed yet (live, flagged)
create or replace function gt_private.prize_winners_v2(p_tournament uuid)
returns table(division_id uuid, division text, pool text, place integer, athlete_id uuid, name text, institution text, cash integer, trophy boolean, confirmed boolean)
language sql stable security definer set search_path = public, gt_private as $$
  select w.*, true from gt_private.prize_winners_v1(p_tournament) w
  union all
  select d.id, d.name, nullif(grp.pool, ''), r.pos, r.athlete_id, r.name, r.institution, rl.cash, rl.trophy, false
  from gt_divisions d
  cross join lateral (select distinct coalesce(g.pool_label, '') pool from gt_registrations g
                      where g.division_id = d.id and g.registration_status in ('confirmed', 'withdrawn')) grp
  cross join lateral gt_private.cert_rows_v2(d.id) r
  cross join lateral (select x.cash, x.trophy from gt_prize_rules_v1 x
                      where x.division_id = d.id and x.place = r.pos and x.pool in (grp.pool, '')
                      order by (x.pool = grp.pool) desc limit 1) rl
  where d.tournament_id = p_tournament and coalesce(d.award_scheme, 'ranking') <> 'friendship_wins'
    and r.pool = grp.pool and r.award->>'kind' = 'placement' and (rl.cash > 0 or rl.trophy)
    and not exists (select 1 from gt_private.cert_confirm_v2 c where c.division_id = d.id and c.pool = grp.pool
                    and c.fingerprint = gt_private.cert_fingerprint_v2(d.id, grp.pool))
    and (gt_private.cert_group_state_v2(d.id, grp.pool)->>'complete')::boolean
$$;
revoke all on function gt_private.prize_winners_v2(uuid) from public, anon, authenticated;

create or replace function public.gt_staff_prize_board_v1(p_tournament uuid)
returns jsonb language plpgsql stable security definer set search_path = public, gt_private as $$
begin
  perform gt_require_tournament_staff_v1(p_tournament);
  return coalesce((select jsonb_agg(jsonb_build_object(
      'division_id', w.division_id, 'division', w.division, 'pool', w.pool, 'place', w.place, 'confirmed', w.confirmed,
      'athlete_id', w.athlete_id, 'name', coalesce(a.full_name, w.name), 'institution', w.institution, 'photo', a.avatar_url, 'go_id', a.go_id,
      'cash', w.cash, 'trophy', w.trophy, 'has_account', a.claimed_by is not null,
      'payout', case when w.cash > 0 and p.athlete_id is not null then jsonb_build_object('bank', p.bank_name, 'account_name', p.account_name,
                  'account_no', p.account_no, 'promptpay', p.promptpay, 'qr_path', p.qr_path, 'updated_at', p.updated_at) end,
      'proof_path', st.proof_path, 'proof_at', st.proof_at, 'trophy_given_at', st.trophy_given_at,
      'paid_at', st.paid_at, 'paid_amount', st.paid_amount, 'slip_path', st.slip_path)
      order by w.division, w.pool nulls first, w.place)
    from gt_private.prize_winners_v2(p_tournament) w
    left join gt_athletes a on a.id = w.athlete_id
    left join gt_private.athlete_payout_v1 p on p.athlete_id = w.athlete_id
    left join gt_prize_status_v1 st on st.division_id = w.division_id and st.athlete_id = w.athlete_id), '[]'::jsonb);
end $$;

-- staff may mark trophy / paid for a complete-but-unconfirmed winner too (still a record only)
create or replace function public.gt_staff_mark_prize_v1(p_division uuid, p_athlete uuid, p_what text, p_done boolean, p_amount integer default null, p_slip text default null)
returns jsonb language plpgsql security definer set search_path = public, gt_private as $$
declare v_t uuid;
begin
  select tournament_id into v_t from gt_divisions where id = p_division;
  perform gt_require_tournament_staff_v1(v_t);
  if not exists (select 1 from gt_private.prize_winners_v2(v_t) w where w.division_id = p_division and w.athlete_id = p_athlete) and p_done then
    raise exception 'ไม่พบผู้ได้รางวัลคนนี้ (ผลยังไม่ครบหรือไม่ได้ตั้งรางวัลอันดับนี้)';
  end if;
  if p_slip is not null and p_slip !~ '^prize-slip/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$' then raise exception 'ไฟล์สลิปไม่ถูกต้อง'; end if;
  insert into gt_prize_status_v1(division_id, athlete_id, updated_by) values (p_division, p_athlete, auth.uid()) on conflict do nothing;
  if p_what = 'trophy' then
    update gt_prize_status_v1 set trophy_given_at = case when p_done then now() end, updated_by = auth.uid() where division_id = p_division and athlete_id = p_athlete;
  elsif p_what = 'paid' then
    update gt_prize_status_v1 set paid_at = case when p_done then now() end, paid_amount = case when p_done then p_amount end,
      slip_path = case when p_done then coalesce(p_slip, slip_path) end, updated_by = auth.uid()
    where division_id = p_division and athlete_id = p_athlete;
  else raise exception 'unknown'; end if;
  return jsonb_build_object('ok', true);
end $$;

-- ---------- การ์ดเงินรางวัลของนักกีฬา (เจ้าของบัญชีเท่านั้น) ----------
create or replace function gt_private.prize_cards_v2(p_athlete uuid) returns jsonb
language sql stable security definer set search_path = public, gt_private as $$
  select coalesce((select jsonb_agg(x.card order by x.d desc nulls last, x.card->>'tournament') from (
    select coalesce(s.work_date, t.event_date) d, jsonb_build_object(
      'key', w.division_id::text || ':' || p_athlete::text,
      'tournament_id', t.id, 'tournament', t.title, 'event_date', coalesce(s.work_date, t.event_date),
      'division', w.division, 'pool', w.pool, 'place', w.place, 'cash', w.cash,
      'paid', st.paid_at is not null or coalesce(pi.pay_status = 'paid', false),
      'paid_on', coalesce((st.paid_at at time zone 'Asia/Bangkok')::date, pi.paid_on),
      'paid_amount', coalesce(st.paid_amount, pi.paid_amount),
      'slip', case when st.paid_at is not null and st.slip_path is not null then jsonb_build_object('bucket', 'gt-payment-slips', 'path', st.slip_path)
                   when pi.pay_status = 'paid' and pi.transfer_proof_path is not null then jsonb_build_object('bucket', 'gt-payout-docs', 'path', pi.transfer_proof_path) end) card
    from (select distinct r.tournament_id from gt_registrations r where r.athlete_id = p_athlete and r.registration_status in ('confirmed', 'withdrawn')) mine
    join gt_tournaments t on t.id = mine.tournament_id and t.published and not t.pairing_preview
    cross join lateral gt_private.prize_winners_v1(t.id) w
    left join gt_private.payout_event_v2 s on s.tournament_id = t.id
    left join gt_prize_status_v1 st on st.division_id = w.division_id and st.athlete_id = p_athlete
    left join lateral (select i.pay_status, i.paid_on, i.paid_amount, i.transfer_proof_path from gt_private.payout_items_v1 i
                       where i.kind = 'prize' and i.athlete_id = p_athlete and i.tournament_id = t.id and i.cancelled_at is null
                       order by (i.pay_status = 'paid') desc limit 1) pi on true
    where w.athlete_id = p_athlete and w.cash > 0) x), '[]'::jsonb)
$$;
revoke all on function gt_private.prize_cards_v2(uuid) from public, anon, authenticated;

create or replace function public.gt_my_prize_cards_v2() returns jsonb
language plpgsql stable security definer set search_path = public, gt_private as $$
declare v_athlete uuid;
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'error', 'SIGNED_OUT'); end if;
  select id into v_athlete from gt_athletes where claimed_by = auth.uid() limit 1;
  if v_athlete is null then return jsonb_build_object('ok', true, 'cards', '[]'::jsonb); end if;
  return jsonb_build_object('ok', true, 'cards', gt_private.prize_cards_v2(v_athlete));
end $$;

-- (slips: athletes already read their own prize slip through gt_can_view_prize_file_v1 / gt-payment-slips policy)

-- ---------- กันรายการเงินรางวัลซ้ำในเอกสารการรับเงิน ----------
create unique index if not exists payout_items_one_prize_v2 on gt_private.payout_items_v1 (tournament_id, athlete_id)
  where kind = 'prize' and cancelled_at is null;

revoke all on function public.gt_staff_set_prize_rule_v2(uuid, text, integer, integer, boolean) from public, anon;
grant execute on function public.gt_staff_set_prize_rule_v2(uuid, text, integer, integer, boolean) to authenticated;
revoke all on function public.gt_my_prize_cards_v2() from public, anon;
grant execute on function public.gt_my_prize_cards_v2() to authenticated;
