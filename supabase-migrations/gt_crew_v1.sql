-- ทีมงานของงาน (กรรมการ + สต๊าฟ) — 7 ธ.ค. 2569
-- 1) สต๊าฟ: ตำแหน่งใหม่ต่องาน (ได้ค่าตอบแทน / จิตอาสา + หน้าที่) · ไม่มีสิทธิ์หน้ากรรมการ/จับคู่
-- 2) หน้าจัดการกรรมการ: รูปนักกีฬาของบัญชี + เอกสารรับเงินของคนนั้น (สถานะ/โอนแล้ว/สลิป) — roster v2
-- 3) เอกสารการรับเงินประเภท "ค่าตอบแทนสต๊าฟ" (kind = 'staff')
-- 4) ใบประกาศกรรมการ / สต๊าฟ: แม่แบบต่องาน (gt_tournaments.crew_certificates) + เปิดให้ดาวน์โหลด + แสดงในโปรไฟล์นักกีฬาของบัญชีนั้น

-- ---------- helpers ----------
create or replace function gt_private.person_name_v1(p_user uuid) returns text
 language sql stable security definer set search_path = public, gt_private
as $$ select coalesce((select a.full_name from gt_athletes a where a.claimed_by = p_user limit 1),
                      (select e.display_name from gt_private.easy_accounts_v1 e where e.user_id = p_user)) $$;

create or replace function gt_private.person_photo_v1(p_user uuid) returns text
 language sql stable security definer set search_path = public, gt_private
as $$ select a.avatar_url from gt_athletes a where a.claimed_by = p_user and a.avatar_url is not null limit 1 $$;

/** เอกสารรับเงินล่าสุด (ไม่นับที่ยกเลิก) ของคนนี้ในงานนี้ ตามประเภท · ใช้ payout_json_v1 เดียวกับหน้าเอกสารการรับเงิน */
create or replace function gt_private.crew_payout_v1(p_tournament uuid, p_user uuid, p_kind text) returns jsonb
 language sql stable security definer set search_path = public, gt_private
as $$ select gt_private.payout_json_v1(i, true) from gt_private.payout_items_v1 i
      where i.tournament_id = p_tournament and i.recipient_user = p_user and i.kind = p_kind and i.cancelled_at is null
      order by i.created_at desc limit 1 $$;

-- ---------- 1) สต๊าฟ ----------
create table if not exists gt_private.event_staff_v1 (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.gt_tournaments(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  duty text,
  pay_type text not null default 'paid' check (pay_type in ('paid', 'volunteer')),
  added_by uuid, created_at timestamptz not null default now(), removed_at timestamptz
);
create unique index if not exists event_staff_one_v1 on gt_private.event_staff_v1 (tournament_id, user_id) where removed_at is null;
create index if not exists event_staff_user_v1 on gt_private.event_staff_v1 (user_id);
alter table gt_private.event_staff_v1 enable row level security;

create or replace function public.gt_staff_event_staff_v1(p_tournament uuid) returns jsonb
 language plpgsql stable security definer set search_path = public, gt_private
as $$
begin
  perform gt_private.organizer_area_require_v1();
  perform gt_require_tournament_staff_v1(p_tournament);
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', s.id, 'user_id', s.user_id, 'name', coalesce(gt_private.person_name_v1(s.user_id), 'ไม่ทราบชื่อ'),
      'photo', gt_private.person_photo_v1(s.user_id), 'duty', s.duty, 'pay_type', s.pay_type, 'created_at', s.created_at,
      'payout', case when gt_private.can_manage_payouts_v1(p_tournament) then gt_private.crew_payout_v1(p_tournament, s.user_id, 'staff') end)
    order by gt_private.person_name_v1(s.user_id))
    from gt_private.event_staff_v1 s where s.tournament_id = p_tournament and s.removed_at is null), '[]'::jsonb);
end $$;

/** เพิ่ม/แก้ (p_on=true) หรือเอาออก (p_on=false) · ต้องมีบัญชีในระบบ */
create or replace function public.gt_staff_set_event_staff_v1(p_tournament uuid, p_user uuid, p_on boolean, p_pay_type text default 'paid', p_duty text default null) returns jsonb
 language plpgsql security definer set search_path = public, gt_private
as $$
declare v_actor uuid := gt_require_tournament_staff_v1(p_tournament); v_duty text := left(nullif(btrim(coalesce(p_duty, '')), ''), 80);
begin
  perform gt_private.organizer_area_require_v1();
  if p_user is null or not exists (select 1 from gt_private.easy_accounts_v1 e where e.user_id = p_user) then return jsonb_build_object('ok', false, 'error', 'NO_ACCOUNT'); end if;
  if not p_on then
    update gt_private.event_staff_v1 set removed_at = now() where tournament_id = p_tournament and user_id = p_user and removed_at is null;
    return jsonb_build_object('ok', true);
  end if;
  if coalesce(p_pay_type, 'paid') not in ('paid', 'volunteer') then return jsonb_build_object('ok', false, 'error', 'PAY_TYPE'); end if;
  update gt_private.event_staff_v1 set pay_type = coalesce(p_pay_type, 'paid'), duty = v_duty
    where tournament_id = p_tournament and user_id = p_user and removed_at is null;
  if not found then
    insert into gt_private.event_staff_v1 (tournament_id, user_id, duty, pay_type, added_by) values (p_tournament, p_user, v_duty, coalesce(p_pay_type, 'paid'), v_actor);
  end if;
  insert into gt_match_audit_v1 (action, after, actor) values ('set_event_staff', jsonb_build_object('tournament', p_tournament, 'user', p_user, 'pay_type', p_pay_type, 'duty', v_duty), v_actor);
  return jsonb_build_object('ok', true);
end $$;

-- ---------- 2) roster v2: รูป + เอกสารรับเงิน ----------
create or replace function public.gt_staff_referee_roster_v2(p_tournament uuid) returns jsonb
 language plpgsql stable security definer set search_path = public, gt_private
as $$
declare v_pay boolean;
begin
  perform gt_private.organizer_area_require_v1();
  perform gt_require_tournament_staff_v1(p_tournament);
  v_pay := gt_private.can_manage_payouts_v1(p_tournament);
  return coalesce((select jsonb_agg(x || jsonb_build_object(
      'photo', case when (x->>'user_id') is not null then gt_private.person_photo_v1((x->>'user_id')::uuid) end,
      'payout', case when v_pay and (x->>'user_id') is not null then gt_private.crew_payout_v1(p_tournament, (x->>'user_id')::uuid, 'referee') end)
    order by (x->>'active')::boolean desc, x->>'name')
    from jsonb_array_elements(public.gt_staff_referee_roster_v1(p_tournament)) x), '[]'::jsonb);
end $$;

-- ---------- 3) เอกสารรับเงิน kind = 'staff' ----------
alter table gt_private.payout_items_v1 drop constraint if exists payout_items_v1_kind_check;
alter table gt_private.payout_items_v1 add constraint payout_items_v1_kind_check check (kind in ('referee', 'prize', 'staff'));

create or replace function public.gt_staff_payout_upsert_v1(p_id uuid, p_tournament uuid, p_kind text, p_user uuid, p_athlete uuid, p_label text, p_title text, p_detail text, p_amount numeric)
 returns jsonb language plpgsql security definer set search_path = public, gt_private
as $$
declare i gt_private.payout_items_v1; v_id uuid; v_no text; v_label text := left(nullif(btrim(coalesce(p_label, '')), ''), 160);
begin perform gt_private.organizer_area_require_v1();
  if p_amount is null or p_amount <= 0 or p_amount > 10000000 then return jsonb_build_object('ok', false, 'error', 'AMOUNT'); end if;
  if nullif(btrim(coalesce(p_title, '')), '') is null then return jsonb_build_object('ok', false, 'error', 'TITLE'); end if;
  if p_id is null then
    if not gt_private.can_manage_payouts_v1(p_tournament) then return jsonb_build_object('ok', false, 'error', 'NOT_ALLOWED'); end if;
    if p_kind not in ('referee', 'prize', 'staff') then return jsonb_build_object('ok', false, 'error', 'KIND'); end if;
    if p_kind = 'referee' then
      if p_user is null or not exists (select 1 from gt_referee_access r where r.tournament_id = p_tournament and r.user_id = p_user and r.revoked_at is null) then
        return jsonb_build_object('ok', false, 'error', 'NOT_REFEREE'); end if;
      p_athlete := null;
    elsif p_kind = 'staff' then
      if p_user is null or not exists (select 1 from gt_private.event_staff_v1 s where s.tournament_id = p_tournament and s.user_id = p_user and s.removed_at is null) then
        return jsonb_build_object('ok', false, 'error', 'NOT_STAFF'); end if;
      p_athlete := null;
    else
      if p_athlete is null or not exists (select 1 from gt_athletes a where a.id = p_athlete) then return jsonb_build_object('ok', false, 'error', 'NO_ATHLETE'); end if;
      p_user := null;
    end if;
    v_label := coalesce(v_label, (select a.full_name from gt_athletes a where a.id = p_athlete),
      (select e.display_name from gt_private.easy_accounts_v1 e where e.user_id = p_user), 'ผู้รับเงิน');
    v_no := gt_private.next_payout_doc_no_v2();
    insert into gt_private.payout_items_v1 (tournament_id, kind, recipient_user, athlete_id, recipient_label, title, detail, amount, doc_no, created_by)
    values (p_tournament, p_kind, p_user, p_athlete, v_label, left(btrim(p_title), 200), left(nullif(btrim(coalesce(p_detail, '')), ''), 500), round(p_amount, 2), v_no, auth.uid())
    returning id into v_id;
    return jsonb_build_object('ok', true, 'id', v_id, 'doc_no', v_no);
  end if;
  select * into i from gt_private.payout_items_v1 where id = p_id for update;
  if not found or not gt_private.can_manage_payouts_v1(i.tournament_id) then return jsonb_build_object('ok', false, 'error', 'NOT_ALLOWED'); end if;
  if i.cancelled_at is not null then return jsonb_build_object('ok', false, 'error', 'CANCELLED'); end if;
  if i.pay_status = 'paid' or i.receipt_status = 'approved' then return jsonb_build_object('ok', false, 'error', 'LOCKED'); end if;
  update gt_private.payout_items_v1 set title = left(btrim(p_title), 200), detail = left(nullif(btrim(coalesce(p_detail, '')), ''), 500),
    amount = round(p_amount, 2), recipient_label = coalesce(v_label, recipient_label),
    signed_receipt_path = case when amount is distinct from round(p_amount, 2) or title is distinct from left(btrim(p_title), 200) then null else signed_receipt_path end,
    receipt_status = case when amount is distinct from round(p_amount, 2) or title is distinct from left(btrim(p_title), 200) then 'none' else receipt_status end,
    updated_at = now()
  where id = i.id;
  return jsonb_build_object('ok', true, 'id', i.id, 'doc_no', i.doc_no);
end $$;

create or replace function public.gt_staff_payout_candidates_v1(p_tournament uuid) returns jsonb
 language plpgsql stable security definer set search_path = public, gt_private
as $$
begin
  perform gt_private.organizer_area_require_v1();
  if not gt_private.can_manage_payouts_v1(p_tournament) then return jsonb_build_object('ok', false, 'error', 'NOT_ALLOWED'); end if;
  return jsonb_build_object('ok', true,
    'referees', coalesce((select jsonb_agg(x order by x->>'name') from (
      select distinct on (r.user_id) jsonb_build_object('user_id', r.user_id,
        'name', coalesce((select a.full_name from gt_athletes a where a.claimed_by = r.user_id limit 1), (select e.display_name from gt_private.easy_accounts_v1 e where e.user_id = r.user_id), r.referee_name)) x
      from gt_referee_access r where r.tournament_id = p_tournament and r.user_id is not null and r.revoked_at is null
        and not gt_private.referee_is_volunteer_v1(p_tournament, r.user_id)) q), '[]'::jsonb),
    'volunteers', (select count(distinct r.user_id) from gt_referee_access r where r.tournament_id = p_tournament
        and r.user_id is not null and r.revoked_at is null and gt_private.referee_is_volunteer_v1(p_tournament, r.user_id)),
    'staff', coalesce((select jsonb_agg(jsonb_build_object('user_id', s.user_id, 'name', gt_private.person_name_v1(s.user_id), 'duty', s.duty) order by gt_private.person_name_v1(s.user_id))
      from gt_private.event_staff_v1 s where s.tournament_id = p_tournament and s.removed_at is null and s.pay_type = 'paid'), '[]'::jsonb),
    'staff_volunteers', (select count(*) from gt_private.event_staff_v1 s where s.tournament_id = p_tournament and s.removed_at is null and s.pay_type = 'volunteer'),
    'winners', coalesce((select jsonb_agg(jsonb_build_object('athlete_id', w.athlete_id, 'name', coalesce(a.full_name, w.name), 'go_id', a.go_id,
        'division', w.division, 'pool', w.pool, 'place', w.place, 'cash', w.cash, 'has_account', a.claimed_by is not null) order by w.division, w.pool nulls first, w.place)
      from gt_private.prize_winners_v1(p_tournament) w left join gt_athletes a on a.id = w.athlete_id where w.cash > 0), '[]'::jsonb),
    'title', (select title from gt_tournaments where id = p_tournament));
end $$;

-- ---------- 4) ใบประกาศกรรมการ / สต๊าฟ ----------
alter table public.gt_tournaments add column if not exists crew_certificates jsonb;

/** p_kind 'referee' | 'staff' · p_template null/ไม่มี bg = ใช้แบบมาตรฐานของเว็บ */
create or replace function public.gt_staff_set_crew_certificate_v1(p_tournament uuid, p_kind text, p_template jsonb) returns jsonb
 language plpgsql security definer set search_path = public
as $$
declare v jsonb; v_bg text;
  num constant text := '^-?[0-9]+(\.[0-9]+)?$';
  pic text := '^https://[a-z0-9]+\.supabase\.co/storage/v1/object/public/gt-site-assets/certificate-bg/' || p_tournament::text || '/[0-9a-f-]{36}\.(jpg|png|webp)$';
begin perform gt_private.organizer_area_require_v1();
  perform gt_require_tournament_staff_v1(p_tournament);
  if p_kind not in ('referee', 'staff') then return jsonb_build_object('ok', false, 'error', 'KIND'); end if;
  v_bg := nullif(p_template->>'bg', '');
  if v_bg is null then
    v := null;
  else
    if v_bg !~ pic then return jsonb_build_object('ok', false, 'error', 'bad_image'); end if;
    v := jsonb_build_object('bg', v_bg,
      'name_y', least(0.95, greatest(0.05, case when p_template->>'name_y' ~ num then (p_template->>'name_y')::numeric else 0.45 end)),
      'role_y', least(0.97, greatest(0.05, case when p_template->>'role_y' ~ num then (p_template->>'role_y')::numeric else 0.53 end)),
      'size', least(200, greatest(40, case when p_template->>'size' ~ num then (p_template->>'size')::numeric else 104 end)),
      'color', case when p_template->>'color' ~ '^#[0-9a-fA-F]{6}$' then p_template->>'color' else '#0b2a5b' end,
      'role', coalesce((p_template->>'role')::boolean, false));
  end if;
  update gt_tournaments set crew_certificates = jsonb_set(coalesce(crew_certificates, '{}'::jsonb), array[p_kind], coalesce(v, 'null'::jsonb)) where id = p_tournament;
  return jsonb_build_object('ok', true, 'template', v);
end $$;

create or replace function public.gt_staff_set_crew_certificates_open_v1(p_tournament uuid, p_open boolean) returns jsonb
 language plpgsql security definer set search_path = public
as $$
begin perform gt_private.organizer_area_require_v1();
  perform gt_require_tournament_staff_v1(p_tournament);
  update gt_tournaments set crew_certificates = jsonb_set(coalesce(crew_certificates, '{}'::jsonb), '{open}', to_jsonb(coalesce(p_open, false))) where id = p_tournament;
  return jsonb_build_object('ok', true, 'open', coalesce(p_open, false));
end $$;

/** ผู้จัด: รายชื่อที่จะได้ใบประกาศกรรมการ/สต๊าฟ ของงานนี้ (ไว้ตรวจก่อนเปิด) */
create or replace function public.gt_staff_crew_certificates_v1(p_tournament uuid) returns jsonb
 language plpgsql stable security definer set search_path = public, gt_private
as $$
begin
  perform gt_private.organizer_area_require_v1();
  perform gt_require_tournament_staff_v1(p_tournament);
  return jsonb_build_object('ok', true,
    'settings', coalesce((select crew_certificates from gt_tournaments where id = p_tournament), '{}'::jsonb),
    'people', coalesce((select jsonb_agg(p order by p->>'kind', p->>'name') from (
      select distinct on (r.user_id) jsonb_build_object('kind', 'referee', 'user_id', r.user_id, 'name', gt_private.person_name_v1(r.user_id),
        'has_profile', exists (select 1 from gt_athletes a where a.claimed_by = r.user_id)) p
      from gt_referee_access r where r.tournament_id = p_tournament and r.user_id is not null and r.revoked_at is null
      union all
      select jsonb_build_object('kind', 'staff', 'user_id', s.user_id, 'name', gt_private.person_name_v1(s.user_id), 'duty', s.duty,
        'has_profile', exists (select 1 from gt_athletes a where a.claimed_by = s.user_id))
      from gt_private.event_staff_v1 s where s.tournament_id = p_tournament and s.removed_at is null) q), '[]'::jsonb));
end $$;

/** โปรไฟล์นักกีฬา (สาธารณะ): ใบประกาศกรรมการ/สต๊าฟ ของบัญชีที่ผูกกับนักกีฬาคนนี้ — เฉพาะงานที่ผู้จัดเปิดให้ดาวน์โหลด */
create or replace function public.gt_athlete_crew_certificates_v1(p_athlete uuid) returns jsonb
 language sql stable security definer set search_path = public, gt_private
as $$
  with me as (select a.claimed_by uid, a.full_name from gt_athletes a where a.id = p_athlete and a.claimed_by is not null),
  roles as (
    select distinct r.tournament_id tid, 'referee'::text kind, null::text duty from gt_referee_access r, me
      where r.user_id = me.uid and r.revoked_at is null
    union
    select s.tournament_id, 'staff', s.duty from gt_private.event_staff_v1 s, me where s.user_id = me.uid and s.removed_at is null)
  select coalesce(jsonb_agg(jsonb_build_object(
      'tournament_id', t.id, 'title', t.title, 'event_date', t.event_date, 'venue', t.venue, 'organizer', o.name,
      'kind', x.kind, 'duty', x.duty, 'name', me.full_name, 'signers', coalesce(t.certificate_signers, '[]'::jsonb),
      'template', case when jsonb_typeof(t.crew_certificates->x.kind) = 'object' then t.crew_certificates->x.kind end,
      'number', 'GTC-' || upper(left(md5(t.id::text || x.kind || me.uid::text), 8)))
    order by t.event_date desc nulls last, t.title, x.kind), '[]'::jsonb)
  from roles x join gt_tournaments t on t.id = x.tid left join gt_organizers o on o.id = t.organizer_id, me
  where t.published and not t.pairing_preview and coalesce((t.crew_certificates->>'open')::boolean, false)
$$;

-- ---------- grants ----------
revoke all on function gt_private.person_name_v1(uuid), gt_private.person_photo_v1(uuid), gt_private.crew_payout_v1(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.gt_staff_event_staff_v1(uuid), public.gt_staff_set_event_staff_v1(uuid, uuid, boolean, text, text), public.gt_staff_referee_roster_v2(uuid),
  public.gt_staff_set_crew_certificate_v1(uuid, text, jsonb), public.gt_staff_set_crew_certificates_open_v1(uuid, boolean), public.gt_staff_crew_certificates_v1(uuid) from public, anon;
grant execute on function public.gt_staff_event_staff_v1(uuid), public.gt_staff_set_event_staff_v1(uuid, uuid, boolean, text, text), public.gt_staff_referee_roster_v2(uuid),
  public.gt_staff_set_crew_certificate_v1(uuid, text, jsonb), public.gt_staff_set_crew_certificates_open_v1(uuid, boolean), public.gt_staff_crew_certificates_v1(uuid) to authenticated;
grant execute on function public.gt_athlete_crew_certificates_v1(uuid) to anon, authenticated;
