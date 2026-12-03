-- ของรางวัลแต่ละอันดับ (3 Dec 2026): เลือกจากดรอปดาวน์ ไม่มี / ถ้วยรางวัล / เหรียญทอง / เหรียญเงิน / เหรียญทองแดง (แยกจากเงินรางวัล)
-- • gt_prize_rules_v1.item · trophy (เดิม) = มีของรางวัล (item <> 'none') ซิงก์ด้วย trigger เพื่อให้ของเดิมยังทำงาน
-- • ผู้ได้รางวัล = มีเงิน หรือ มีของรางวัล · trophy_given_at ใช้บันทึก "มอบของรางวัลแล้ว" (ถ้วยหรือเหรียญ)

alter table public.gt_prize_rules_v1 add column if not exists item text not null default 'none';
alter table public.gt_prize_rules_v1 drop constraint if exists gt_prize_rules_v1_item_check;
alter table public.gt_prize_rules_v1 add constraint gt_prize_rules_v1_item_check check (item in ('none', 'trophy', 'gold', 'silver', 'bronze'));
update public.gt_prize_rules_v1 set item = case when trophy then 'trophy' else 'none' end where item = 'none' and trophy;

create or replace function public.gt_prize_rule_sync_v3() returns trigger language plpgsql set search_path = public as $$
begin
  new.trophy := new.item <> 'none';
  return new;
end $$;
drop trigger if exists gt_prize_rule_sync_v3 on public.gt_prize_rules_v1;
create trigger gt_prize_rule_sync_v3 before insert or update on public.gt_prize_rules_v1 for each row execute function public.gt_prize_rule_sync_v3();

create or replace function public.gt_staff_set_prize_rule_v3(p_division uuid, p_pool text, p_place integer, p_cash integer, p_item text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_t uuid; v_pool text := upper(btrim(coalesce(p_pool, ''))); v_item text := coalesce(nullif(p_item, ''), 'none');
begin
  select tournament_id into v_t from gt_divisions where id = p_division;
  perform gt_require_tournament_staff_v1(v_t);
  if p_place not between 1 and 6 then raise exception 'อันดับ 1–6 เท่านั้น'; end if;
  if v_pool !~ '^[A-Z]?$' then raise exception 'สายไม่ถูกต้อง'; end if;
  if v_item not in ('none', 'trophy', 'gold', 'silver', 'bronze') then raise exception 'ของรางวัลไม่ถูกต้อง'; end if;
  if coalesce(p_cash, 0) = 0 and v_item = 'none' then
    delete from gt_prize_rules_v1 where division_id = p_division and pool = v_pool and place = p_place;
  else
    insert into gt_prize_rules_v1(division_id, pool, place, cash, item) values (p_division, v_pool, p_place, greatest(coalesce(p_cash, 0), 0), v_item)
    on conflict (division_id, pool, place) do update set cash = excluded.cash, item = excluded.item;
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- older callers (checkbox "ถ้วย") keep working
create or replace function public.gt_staff_set_prize_rule_v2(p_division uuid, p_pool text, p_place integer, p_cash integer, p_trophy boolean)
returns jsonb language sql security definer set search_path = public as $$
  select public.gt_staff_set_prize_rule_v3(p_division, p_pool, p_place, p_cash, case when coalesce(p_trophy, false) then 'trophy' else 'none' end)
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
        'rules', coalesce((select jsonb_agg(jsonb_build_object('pool', r.pool, 'place', r.place, 'cash', r.cash, 'trophy', r.trophy, 'item', r.item) order by r.pool, r.place)
                           from gt_prize_rules_v1 r where r.division_id = d.id), '[]'::jsonb)) order by d.name)
      from gt_divisions d where d.tournament_id = p_tournament), '[]'::jsonb));
end $$;

-- winners now carry the prize item (new last column)
drop function if exists gt_private.prize_winners_v2(uuid);
drop function if exists gt_private.prize_winners_v1(uuid);
create function gt_private.prize_winners_v1(p_tournament uuid)
returns table(division_id uuid, division text, pool text, place integer, athlete_id uuid, name text, institution text, cash integer, trophy boolean, item text)
language sql stable security definer set search_path = public, gt_private as $$
  select d.id, d.name, nullif(c.pool, ''), (e->>'pos')::int, a.id, a.full_name,
         coalesce(nullif((select g.display_institution from gt_registrations g where g.division_id = d.id and g.athlete_id = a.id limit 1), ''), a.school_name),
         rl.cash, rl.item <> 'none', rl.item
  from gt_divisions d
  join gt_private.cert_confirm_v2 c on c.division_id = d.id and c.fingerprint = gt_private.cert_fingerprint_v2(d.id, c.pool)
  cross join lateral jsonb_array_elements(c.snapshot) e
  join gt_athletes a on a.id = (e->>'a')::uuid
  cross join lateral (select r.cash, r.item from gt_prize_rules_v1 r
                      where r.division_id = d.id and r.place = (e->>'pos')::int and r.pool in (c.pool, '')
                      order by (r.pool = c.pool) desc limit 1) rl
  where d.tournament_id = p_tournament and coalesce(d.award_scheme, 'ranking') <> 'friendship_wins'
    and e->>'kind' = 'placement' and (rl.cash > 0 or rl.item <> 'none')
$$;
create function gt_private.prize_winners_v2(p_tournament uuid)
returns table(division_id uuid, division text, pool text, place integer, athlete_id uuid, name text, institution text, cash integer, trophy boolean, item text, confirmed boolean)
language sql stable security definer set search_path = public, gt_private as $$
  select w.division_id, w.division, w.pool, w.place, w.athlete_id, w.name, w.institution, w.cash, w.trophy, w.item, true from gt_private.prize_winners_v1(p_tournament) w
  union all
  select d.id, d.name, nullif(grp.pool, ''), r.pos, r.athlete_id, r.name, r.institution, rl.cash, rl.item <> 'none', rl.item, false
  from gt_divisions d
  cross join lateral (select distinct coalesce(g.pool_label, '') pool from gt_registrations g
                      where g.division_id = d.id and g.registration_status in ('confirmed', 'withdrawn')) grp
  cross join lateral gt_private.cert_rows_v2(d.id) r
  cross join lateral (select x.cash, x.item from gt_prize_rules_v1 x
                      where x.division_id = d.id and x.place = r.pos and x.pool in (grp.pool, '')
                      order by (x.pool = grp.pool) desc limit 1) rl
  where d.tournament_id = p_tournament and coalesce(d.award_scheme, 'ranking') <> 'friendship_wins'
    and r.pool = grp.pool and r.award->>'kind' = 'placement' and (rl.cash > 0 or rl.item <> 'none')
    and not exists (select 1 from gt_private.cert_confirm_v2 c where c.division_id = d.id and c.pool = grp.pool
                    and c.fingerprint = gt_private.cert_fingerprint_v2(d.id, grp.pool))
    and (gt_private.cert_group_state_v2(d.id, grp.pool)->>'complete')::boolean
$$;
revoke all on function gt_private.prize_winners_v1(uuid), gt_private.prize_winners_v2(uuid) from public, anon, authenticated;

create or replace function public.gt_staff_prize_board_v1(p_tournament uuid)
returns jsonb language plpgsql stable security definer set search_path = public, gt_private as $$
begin
  perform gt_require_tournament_staff_v1(p_tournament);
  return coalesce((select jsonb_agg(jsonb_build_object(
      'division_id', w.division_id, 'division', w.division, 'pool', w.pool, 'place', w.place, 'confirmed', w.confirmed,
      'athlete_id', w.athlete_id, 'name', coalesce(a.full_name, w.name), 'institution', w.institution, 'photo', a.avatar_url, 'go_id', a.go_id,
      'cash', w.cash, 'trophy', w.trophy, 'item', w.item, 'has_account', a.claimed_by is not null,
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

create or replace function public.gt_my_prizes_v1() returns jsonb
language plpgsql stable security definer set search_path = public, gt_private as $$
declare a gt_athletes;
begin
  if auth.uid() is null then raise exception 'ต้องเข้าสู่ระบบก่อน'; end if;
  select * into a from gt_athletes where claimed_by = auth.uid() limit 1;
  if a.id is null then return jsonb_build_object('athlete', null, 'prizes', '[]'::jsonb, 'payout', null); end if;
  return jsonb_build_object(
    'athlete', jsonb_build_object('id', a.id, 'name', a.full_name),
    'payout', (select to_jsonb(p) - 'athlete_id' from gt_private.athlete_payout_v1 p where p.athlete_id = a.id),
    'prizes', coalesce((select jsonb_agg(jsonb_build_object('tournament_id', t.id, 'title', t.title, 'event_date', t.event_date,
        'division_id', w.division_id, 'division', w.division, 'pool', w.pool, 'place', w.place, 'cash', w.cash, 'trophy', w.trophy, 'item', w.item,
        'proof_path', st.proof_path, 'trophy_given_at', st.trophy_given_at, 'paid_at', st.paid_at, 'paid_amount', st.paid_amount, 'slip_path', st.slip_path)
        order by t.event_date desc nulls last)
      from gt_registrations r join gt_tournaments t on t.id = r.tournament_id and t.prizes_open
      cross join lateral gt_private.prize_winners_v1(t.id) w
      left join gt_prize_status_v1 st on st.division_id = w.division_id and st.athlete_id = a.id
      where r.athlete_id = a.id and w.athlete_id = a.id and w.division_id = r.division_id), '[]'::jsonb));
end $$;

create or replace function gt_private.prize_cards_v2(p_athlete uuid) returns jsonb
language sql stable security definer set search_path = public, gt_private as $$
  select coalesce((select jsonb_agg(x.card order by x.d desc nulls last, x.card->>'tournament') from (
    select coalesce(s.work_date, t.event_date) d, jsonb_build_object(
      'key', w.division_id::text || ':' || p_athlete::text,
      'tournament_id', t.id, 'tournament', t.title, 'event_date', coalesce(s.work_date, t.event_date),
      'division', w.division, 'pool', w.pool, 'place', w.place, 'cash', w.cash, 'item', w.item,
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

revoke all on function public.gt_staff_set_prize_rule_v3(uuid, text, integer, integer, text) from public, anon;
grant execute on function public.gt_staff_set_prize_rule_v3(uuid, text, integer, integer, text) to authenticated;
