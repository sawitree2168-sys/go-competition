-- ใบเหลือง (ครูเล็ก 28 ธ.ค. 2569) · docs/YELLOW_CARDS.md
-- สะสมต่อคนต่อรุ่น ข้ามรอบ สูงสุด 3 ใบ · ระบบบันทึกและแสดงเท่านั้น ไม่หักคะแนน ไม่เปลี่ยนผลแข่ง กรรมการเป็นผู้ตัดสิน
-- ปิดไว้ทุกงาน ผู้จัดเปิดเองต่องาน · ย้อนกลับด้วย gt_yellow_cards_v1_rollback.sql
begin;

alter table public.gt_tournaments add column if not exists yellow_cards_enabled boolean not null default false;

create table if not exists public.gt_yellow_cards_v1 (
  id bigint generated always as identity primary key,
  tournament_id uuid not null references public.gt_tournaments(id) on delete cascade,
  division_id uuid not null,
  athlete_id uuid not null references public.gt_athletes(id) on delete cascade,
  match_id uuid references public.gt_matches(id) on delete set null,
  side text not null check (side in ('black', 'white')),
  round_number integer not null,
  card_no integer not null check (card_no between 1 and 3),
  reason text not null check (length(btrim(reason)) between 2 and 200),
  given_by uuid, given_label text, given_at timestamptz not null default now(),
  revoked_by uuid, revoked_label text, revoked_at timestamptz
);
create index if not exists gt_yellow_cards_division_v1 on public.gt_yellow_cards_v1 (division_id, athlete_id) where revoked_at is null;
create index if not exists gt_yellow_cards_match_v1 on public.gt_yellow_cards_v1 (match_id) where revoked_at is null;
alter table public.gt_yellow_cards_v1 enable row level security; -- ไม่มี policy: อ่าน/เขียนผ่านฟังก์ชันเท่านั้น
revoke all on public.gt_yellow_cards_v1 from public, anon, authenticated;

create or replace function gt_private.yellow_cards_json_v1(p_division uuid) returns jsonb
language sql stable security definer set search_path to 'public' as $$
  select case when t.yellow_cards_enabled then jsonb_build_object('on', true, 'cards', coalesce((
    select jsonb_agg(jsonb_build_object('id', c.id, 'athlete', c.athlete_id, 'match', c.match_id, 'round', c.round_number, 'no', c.card_no,
             'reason', c.reason, 'by', coalesce(c.given_label, 'ผู้จัด'), 'at', c.given_at) order by c.card_no)
    from gt_yellow_cards_v1 c where c.division_id = d.id and c.revoked_at is null), '[]'::jsonb))
    else jsonb_build_object('on', false, 'cards', '[]'::jsonb) end
  from gt_divisions d join gt_tournaments t on t.id = d.tournament_id where d.id = p_division
$$;

-- ล้างคู่ทดสอบ = ล้างใบเหลืองทดสอบด้วย (งานจริง: ใบยังตามตัวนักกีฬาแม้ยกเลิกรอบ)
create or replace function gt_private.yellow_card_test_clean_v1() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if (select pairing_preview from gt_tournaments where id = old.tournament_id) then
    delete from gt_yellow_cards_v1 where match_id = old.id;
  end if;
  return old;
end $$;
drop trigger if exists gt_matches_yellow_card_clean_v1 on public.gt_matches;
create trigger gt_matches_yellow_card_clean_v1 before delete on public.gt_matches
  for each row execute function gt_private.yellow_card_test_clean_v1();

-- p_seen = จำนวนใบที่จอผู้กดเห็นอยู่ ถ้าไม่ตรงแปลว่ามีคนกดไปแล้ว (กันกดซ้ำ / สองคนกดพร้อมกัน)
create or replace function gt_private.yellow_card_give_v1(p_match uuid, p_side text, p_reason text, p_seen integer, p_actor uuid, p_label text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare m gt_matches%rowtype; v_ath uuid; n integer; v_id bigint;
begin
  if p_side is null or p_side not in ('black', 'white') then return jsonb_build_object('ok', false, 'error', 'INVALID_SIDE'); end if;
  if length(btrim(coalesce(p_reason, ''))) < 2 then return jsonb_build_object('ok', false, 'error', 'CARD_REASON'); end if;
  select * into m from gt_matches where id = p_match for update;
  if m.id is null or m.state = 'void' then return jsonb_build_object('ok', false, 'error', 'MATCH_NOT_FOUND'); end if;
  if not (select yellow_cards_enabled from gt_tournaments where id = m.tournament_id) then return jsonb_build_object('ok', false, 'error', 'CARDS_OFF'); end if;
  if session_user = 'authenticator' and gt_private.results_locked_v1(m.tournament_id) and not public.gt_can_manage_tournament_v1(m.tournament_id) then
    raise exception 'RESULTS_NOT_OPEN' using errcode = '42501';
  end if;
  if exists (select 1 from gt_matches x where x.division_id = m.division_id and x.pool_label is not distinct from m.pool_label
             and x.round_number > m.round_number and x.state <> 'void') then
    return jsonb_build_object('ok', false, 'error', 'CARD_OLD_ROUND');
  end if;
  v_ath := case when p_side = 'black' then m.black_athlete_id else m.white_athlete_id end;
  select count(*) into n from gt_yellow_cards_v1 where division_id = m.division_id and athlete_id = v_ath and revoked_at is null;
  if n is distinct from p_seen then return jsonb_build_object('ok', false, 'error', 'CARD_STALE'); end if;
  if n >= 3 then return jsonb_build_object('ok', false, 'error', 'CARD_MAX'); end if;
  n := n + 1;
  insert into gt_yellow_cards_v1 (tournament_id, division_id, athlete_id, match_id, side, round_number, card_no, reason, given_by, given_label)
  values (m.tournament_id, m.division_id, v_ath, m.id, p_side, m.round_number, n, left(btrim(p_reason), 200), p_actor, p_label) returning id into v_id;
  insert into gt_match_audit_v1 (match_id, division_id, action, after, actor, actor_label)
  values (m.id, m.division_id, 'yellow_card', jsonb_build_object('card', v_id, 'athlete', v_ath, 'no', n, 'reason', left(btrim(p_reason), 200)), p_actor, p_label);
  return jsonb_build_object('ok', true, 'no', n);
end $$;

-- ยกเลิกได้เฉพาะใบล่าสุดของคนนั้น · กรรมการยกเลิกได้เฉพาะรอบปัจจุบัน · ผู้จัดยกเลิกได้ทุกรอบ
create or replace function gt_private.yellow_card_undo_v1(p_card bigint, p_staff boolean, p_actor uuid, p_label text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare c gt_yellow_cards_v1%rowtype; m gt_matches%rowtype; v_later boolean;
begin
  select * into c from gt_yellow_cards_v1 where id = p_card;
  if c.id is null then return jsonb_build_object('ok', false, 'error', 'CARD_STALE'); end if;
  if c.match_id is not null then select * into m from gt_matches where id = c.match_id for update; end if;
  select * into c from gt_yellow_cards_v1 where id = p_card for update;
  if c.revoked_at is not null then return jsonb_build_object('ok', false, 'error', 'CARD_STALE'); end if;
  if session_user = 'authenticator' and gt_private.results_locked_v1(c.tournament_id) and not public.gt_can_manage_tournament_v1(c.tournament_id) then
    raise exception 'RESULTS_NOT_OPEN' using errcode = '42501';
  end if;
  if exists (select 1 from gt_yellow_cards_v1 x where x.division_id = c.division_id and x.athlete_id = c.athlete_id and x.revoked_at is null and x.card_no > c.card_no) then
    return jsonb_build_object('ok', false, 'error', 'CARD_NOT_LATEST');
  end if;
  v_later := m.id is null or exists (select 1 from gt_matches x where x.division_id = m.division_id and x.pool_label is not distinct from m.pool_label
                                     and x.round_number > m.round_number and x.state <> 'void');
  if v_later and not p_staff then return jsonb_build_object('ok', false, 'error', 'CARD_OLD_ROUND'); end if;
  update gt_yellow_cards_v1 set revoked_at = now(), revoked_by = p_actor, revoked_label = p_label where id = c.id;
  insert into gt_match_audit_v1 (match_id, division_id, action, before, actor, actor_label)
  values (c.match_id, c.division_id, 'yellow_card_undo', jsonb_build_object('card', c.id, 'athlete', c.athlete_id, 'no', c.card_no, 'reason', c.reason), p_actor, p_label);
  return jsonb_build_object('ok', true);
end $$;

revoke all on function gt_private.yellow_cards_json_v1(uuid), gt_private.yellow_card_test_clean_v1(),
  gt_private.yellow_card_give_v1(uuid, text, text, integer, uuid, text), gt_private.yellow_card_undo_v1(bigint, boolean, uuid, text) from public, anon, authenticated;

-- กรรมการ (ลิงก์ + รหัส)
create or replace function public.gt_referee_yellow_card_v1(p_token text, p_code text, p_match uuid, p_side text, p_reason text, p_seen integer) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare c record;
begin
  select * into c from gt_private.referee_check(p_token, p_code);
  if c.err is not null then return jsonb_build_object('ok', false, 'error', c.err); end if;
  if not exists (select 1 from gt_matches m where m.id = p_match and m.tournament_id = (c.acc).tournament_id) then return jsonb_build_object('ok', false, 'error', 'NOT_THIS_EVENT'); end if;
  return gt_private.yellow_card_give_v1(p_match, p_side, p_reason, p_seen, null, 'กรรมการ: ' || (c.acc).referee_name);
end $$;
create or replace function public.gt_referee_yellow_card_undo_v1(p_token text, p_code text, p_card bigint) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare c record;
begin
  select * into c from gt_private.referee_check(p_token, p_code);
  if c.err is not null then return jsonb_build_object('ok', false, 'error', c.err); end if;
  if not exists (select 1 from gt_yellow_cards_v1 y where y.id = p_card and y.tournament_id = (c.acc).tournament_id) then return jsonb_build_object('ok', false, 'error', 'NOT_THIS_EVENT'); end if;
  return gt_private.yellow_card_undo_v1(p_card, false, null, 'กรรมการ: ' || (c.acc).referee_name);
end $$;

-- ผู้จัด / แอดมินจับคู่
create or replace function public.gt_staff_yellow_card_settings_v1(p_tournament uuid) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform gt_require_tournament_staff_v1(p_tournament);
  return jsonb_build_object('ok', true, 'on', (select yellow_cards_enabled from gt_tournaments where id = p_tournament),
    'cards', (select count(*) from gt_yellow_cards_v1 where tournament_id = p_tournament and revoked_at is null));
end $$;
create or replace function public.gt_staff_set_yellow_cards_v1(p_tournament uuid, p_on boolean) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v_actor uuid := gt_require_tournament_staff_v1(p_tournament);
begin
  update gt_tournaments set yellow_cards_enabled = coalesce(p_on, false) where id = p_tournament;
  insert into gt_match_audit_v1 (action, after, actor) values ('set_yellow_cards', jsonb_build_object('tournament', p_tournament, 'on', coalesce(p_on, false)), v_actor);
  return jsonb_build_object('ok', true, 'on', coalesce(p_on, false));
end $$;
create or replace function public.gt_staff_yellow_card_v1(p_match uuid, p_side text, p_reason text, p_seen integer) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v_actor uuid := gt_require_tournament_staff_v1((select m.tournament_id from gt_matches m where m.id = p_match));
begin
  return gt_private.yellow_card_give_v1(p_match, p_side, p_reason, p_seen, v_actor, null);
end $$;
create or replace function public.gt_staff_yellow_card_undo_v1(p_card bigint) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v_actor uuid := gt_require_tournament_staff_v1((select y.tournament_id from gt_yellow_cards_v1 y where y.id = p_card));
begin
  return gt_private.yellow_card_undo_v1(p_card, true, v_actor, null);
end $$;

revoke all on function public.gt_referee_yellow_card_v1(text, text, uuid, text, text, integer), public.gt_referee_yellow_card_undo_v1(text, text, bigint),
  public.gt_staff_yellow_card_settings_v1(uuid), public.gt_staff_set_yellow_cards_v1(uuid, boolean),
  public.gt_staff_yellow_card_v1(uuid, text, text, integer), public.gt_staff_yellow_card_undo_v1(bigint) from public, anon;
grant execute on function public.gt_referee_yellow_card_v1(text, text, uuid, text, text, integer), public.gt_referee_yellow_card_undo_v1(text, text, bigint) to anon, authenticated;
grant execute on function public.gt_staff_yellow_card_settings_v1(uuid), public.gt_staff_set_yellow_cards_v1(uuid, boolean),
  public.gt_staff_yellow_card_v1(uuid, text, text, integer), public.gt_staff_yellow_card_undo_v1(bigint) to authenticated;

-- ส่งใบเหลืองไปกับข้อมูลเดิมของหน้ากรรมการและหน้าผู้จัด ไม่เพิ่มการโหลดใหม่
do $do$
declare v text; w text;
begin
  v := pg_get_functiondef('public.gt_referee_board_v1(text,text,uuid)'::regprocedure);
  if position('yellow_cards_json_v1' in v) = 0 then
    w := replace(v, $q$'tables', coalesce(($q$, $q$'yellow', gt_private.yellow_cards_json_v1(p_division), 'tables', coalesce(($q$);
    if w = v then raise exception 'BOARD_PATCH_FAILED'; end if;
    execute w;
  end if;
  v := pg_get_functiondef('public.gt_staff_match_log_v1(uuid)'::regprocedure);
  if position('yellow_cards_json_v1' in v) = 0 then
    w := replace(v, $q$'matches', coalesce(($q$, $q$'yellow', gt_private.yellow_cards_json_v1(p_division), 'matches', coalesce(($q$);
    if w = v then raise exception 'LOG_PATCH_FAILED'; end if;
    execute w;
  end if;
end $do$;

commit;
