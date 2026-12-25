-- ไม่พบชื่อในระบบ → หาชื่อใกล้เคียงก่อน ถาม "ใช่คุณไหม" แล้วจึงออก GO ID ใหม่ (แบบที่ครูอนุมัติ 25 ธ.ค. 2569)
-- Similar names are only ever asked about. Nothing here links or merges anybody by name.

-- ชื่อที่เหลือแต่ตัวอักษร: ตัดคำนำหน้า ระดับท้ายชื่อ (8k, 2 คิว) เว้นวรรค และเครื่องหมาย
create or replace function gt_private.name_letters_v1(p text) returns text
language sql immutable set search_path to 'pg_catalog' as $$
  select regexp_replace(regexp_replace(coalesce(gt_private.photo_name_key_v1(gt_private.clean_name_v1(p)), ''), '\s*[0-9]+\s*(k|kyu|คิว|dan|ดั้ง)?\s*-?\s*$', '', 'i'), '[^a-zก-ฺเ-๎]', '', 'g')
$$;

-- เสียงพยัญชนะแบบหยาบ ใช้เทียบชื่อไทยกับชื่อที่เขียนอังกฤษ (นรภัทร ~ Norapatr)
create or replace function gt_private.name_sound_v1(p text) returns text
language sql immutable set search_path to 'pg_catalog' as $$
  select regexp_replace(case when s ~ '[ก-ฮ]' then translate(regexp_replace(s, '[ก-ฮ][ิีึืุู]?์', '', 'g'), 'กขฃคฅฆงณนรลจฉชฌซศษสฎฏฐฑฒดตถทธบปผฝพฟภมญยฤฦวหฬอฮฯะัาำิีึืฺุูเแโใไๅๆ็่้๊๋์ํ๎', 'KKKKKKNNNNNCCCCSSSSTTTTTTTTTTPPPPPPPM')
    else translate(regexp_replace(regexp_replace(s, 'ch', 'j', 'g'), 'ng', 'n', 'g'), 'kgcqjsztdpbfvmnrlaeiouhwyx', 'KKKKCSSTTPPPPMNNN') end, '(.)\1+', '\1', 'g')
  from (select gt_private.name_letters_v1(p) s) x
$$;

-- คีย์ของชื่อที่คำนวณไว้แล้ว (ค้นสดทุกชื่อใช้ ~2 วินาที) · ชื่อที่ยังไม่มีในตารางคำนวณสด จึงไม่มีทางตกหล่น
create table if not exists gt_private.name_keys_v1 (nm text primary key, l text not null, snd text not null);
alter table gt_private.name_keys_v1 enable row level security;
revoke all on gt_private.name_keys_v1 from public, anon, authenticated;

create or replace view gt_private.name_people_v1 as
  select r.go_id, r.full_name, r.full_name nm from gt_private.history_identity_registry_v1 r where r.full_name is not null
  union select a.go_id, a.full_name, a.full_name from public.gt_athletes a where a.go_id is not null
  union select p.go_id, p.full_name, p.full_name from public.gt_history_people p where p.go_id is not null
  union select a.go_id, a.full_name, h.old_name from gt_private.athlete_name_history_v1 h join public.gt_athletes a on a.id = h.athlete_id where h.reverted_at is null and a.go_id is not null
  union select a.go_id, a.full_name, e.name_en from gt_private.athlete_names_en_v1 e join public.gt_athletes a on a.id = e.athlete_id where e.name_en is not null and a.go_id is not null;
revoke all on gt_private.name_people_v1 from public, anon, authenticated;

create or replace function gt_private.name_keys_fill_v1() returns void
language sql security definer set search_path to 'pg_catalog' as $$
  insert into gt_private.name_keys_v1(nm, l, snd)
  select x.nm, gt_private.name_letters_v1(x.nm), gt_private.name_sound_v1(x.nm)
  from (select distinct nm from gt_private.name_people_v1) x where not exists (select 1 from gt_private.name_keys_v1 k where k.nm = x.nm)
  on conflict (nm) do nothing
$$;

create or replace function gt_private.name_similar_v1(p_name text, p_limit int default 3)
returns table(go_id text, full_name text, how text, dist int)
language sql stable security definer set search_path to 'pg_catalog' as $$
  with q as materialized (
    select l, gt_private.name_sound_v1(p_name) snd, l ~ '[ก-ฮ]' thai, char_length(l) n,
      gt_private.name_letters_v1(regexp_replace(gt_private.clean_name_v1(p_name), '^(\S+)\s+(.+)$', '\2 \1')) swapped
    from (select gt_private.name_letters_v1(p_name) l) z),
  k as materialized (
    select p.go_id, p.full_name, coalesce(c.l, gt_private.name_letters_v1(p.nm)) l, coalesce(c.snd, gt_private.name_sound_v1(p.nm)) snd
    from gt_private.name_people_v1 p left join gt_private.name_keys_v1 c on c.nm = p.nm),
  hit as (
    select k.go_id, k.full_name,
      case when k.l = q.l then 'same' when k.l = q.swapped then 'swapped' else 'spelling' end how,
      case when k.l in (q.l, q.swapped) then 0 else extensions.levenshtein(k.l, q.l) end d
    from k, q where q.n between 6 and 80 and char_length(k.l) between 1 and 80 and (k.l ~ '[ก-ฮ]') = q.thai and abs(char_length(k.l) - q.n) <= 2
      and (k.l in (q.l, q.swapped) or extensions.levenshtein(k.l, q.l) <= case when q.n >= 10 then 2 else 1 end)
    union all
    select k.go_id, k.full_name, 'sound', 3 + extensions.levenshtein(k.snd, q.snd)
    from k, q where (k.l ~ '[ก-ฮ]') <> q.thai and char_length(q.snd) between 6 and 80 and char_length(k.snd) between 5 and 80
      and left(k.snd, 2) = left(q.snd, 2) and extensions.levenshtein(k.snd, q.snd) <= 1)
  select x.go_id, x.full_name, x.how, x.d from (
    select distinct on (h.go_id) h.go_id, h.full_name, h.how, h.d from hit h
    where not exists (select 1 from gt_private.identity_merges_v1 m where m.drop_go_id = h.go_id and m.undone_at is null)
    order by h.go_id, h.d) x
  order by x.d, x.full_name, x.go_id limit least(greatest(p_limit, 1), 10)
$$;

create table if not exists gt_private.new_person_self_v1 (
  go_id text primary key, full_name text not null, foreign_player boolean not null default false,
  said_not_me text[] not null default '{}', source_key text, created_at timestamptz not null default now()
);
create table if not exists gt_private.name_help_v1 (
  id bigint generated always as identity primary key, full_name text not null, phone text not null, candidates jsonb not null default '[]',
  source_key text, status text not null default 'open' check (status in ('open', 'same', 'new')), go_id text,
  created_at timestamptz not null default now(), decided_at timestamptz, decided_by uuid
);
alter table gt_private.new_person_self_v1 enable row level security;
alter table gt_private.name_help_v1 enable row level security;
revoke all on gt_private.new_person_self_v1, gt_private.name_help_v1 from public, anon, authenticated;

create or replace function gt_private.request_source_v1() returns text
language sql stable set search_path to 'pg_catalog' as $$
  select left(md5('gt-name:' || coalesce(nullif(h->>'cf-connecting-ip', ''), split_part(coalesce(h->>'x-forwarded-for', ''), ',', 1), '')), 16)
  from (select coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb h) x
$$;

-- รายการชื่อใกล้เคียง (ข้อมูลที่เห็นได้บนเว็บอยู่แล้ว: ชื่อ รหัส GO จำนวนงาน)
create or replace function gt_private.name_similar_json_v1(p_name text) returns jsonb
language sql stable security definer set search_path to 'pg_catalog' as $$
  select coalesce(jsonb_agg(jsonb_build_object('go_id', s.go_id, 'name', gt_private.clean_name_v1(s.full_name), 'how', s.how,
    'events', (select count(distinct m.event_id) from public.gt_history_people p join public.gt_history_matches m on p.id in (m.player_a, m.player_b) where p.go_id = s.go_id)) order by s.dist, s.full_name), '[]'::jsonb)
  from gt_private.name_similar_v1(p_name, 3) s
$$;
create or replace function public.gt_name_similar_v1(p_name text) returns jsonb
language plpgsql security definer set search_path to 'pg_catalog' as $$
begin
  if char_length(coalesce(p_name, '')) not between 4 and 120 then return '[]'::jsonb; end if;
  perform gt_private.name_keys_fill_v1();
  return gt_private.name_similar_json_v1(p_name);
end $$;

-- ออก GO ID ใหม่ให้คนที่ยังไม่มีในระบบ: ต้องตอบ "ไม่ใช่" กับทุกชื่อใกล้เคียงก่อน
create or replace function public.gt_new_person_v1(p_name text, p_foreign boolean default false, p_not_me text[] default '{}') returns jsonb
language plpgsql security definer set search_path to 'pg_catalog' as $$
declare v text := gt_private.clean_person_name_v1(p_name); sim jsonb; g text; src text := gt_private.request_source_v1(); f boolean := coalesce(p_foreign, false);
begin
  if f and v !~ '^[A-Za-z .''-]+$' then raise exception 'นักกีฬาต่างชาติ กรุณาพิมพ์ชื่อภาษาอังกฤษ'; end if;
  if not f and v ~ '[A-Za-z]' then raise exception 'กรุณาพิมพ์ชื่อ–นามสกุลภาษาไทย'; end if;
  perform pg_advisory_xact_lock(hashtextextended('identity-v3', 1));
  sim := gt_private.name_similar_json_v1(v);
  if exists (select 1 from jsonb_array_elements(sim) s where not (s->>'go_id' = any(coalesce(p_not_me, '{}')))) then
    return jsonb_build_object('ok', false, 'error', 'SIMILAR', 'similar', sim);
  end if;
  if (select count(*) from gt_private.new_person_self_v1 where created_at > now() - interval '24 hours') >= 150
     or (select count(*) from gt_private.new_person_self_v1 where source_key = src and created_at > now() - interval '24 hours') >= 20 then
    raise exception 'วันนี้สมัครใหม่จำนวนมาก กรุณาลองใหม่พรุ่งนี้ หรือแจ้งผู้จัด';
  end if;
  g := gt_private.photo_new_person_v1(v);
  insert into gt_private.new_person_self_v1(go_id, full_name, foreign_player, said_not_me, source_key) values (g, v, f, coalesce(p_not_me, '{}'), src);
  return jsonb_build_object('ok', true, 'go_id', g, 'full_name', v);
end $$;

-- ไม่แน่ใจ → ส่งให้ผู้จัดตรวจ
create or replace function public.gt_name_help_v1(p_name text, p_phone text) returns jsonb
language plpgsql security definer set search_path to 'pg_catalog' as $$
declare v text := gt_private.clean_name_v1(p_name); tel text := regexp_replace(coalesce(p_phone, ''), '[^0-9+]', '', 'g'); src text := gt_private.request_source_v1();
begin
  if char_length(v) not between 4 and 120 then raise exception 'กรุณาพิมพ์ชื่อและนามสกุล'; end if;
  if tel !~ '^\+?[0-9]{9,15}$' then raise exception 'กรุณาพิมพ์เบอร์โทรให้ครบ'; end if;
  if exists (select 1 from gt_private.name_help_v1 where status = 'open' and full_name = v and phone = tel) then return jsonb_build_object('ok', true); end if;
  if (select count(*) from gt_private.name_help_v1 where source_key = src and created_at > now() - interval '24 hours') >= 10
     or (select count(*) from gt_private.name_help_v1 where created_at > now() - interval '24 hours') >= 100 then raise exception 'ส่งมาหลายครั้งแล้ว กรุณาลองใหม่พรุ่งนี้'; end if;
  insert into gt_private.name_help_v1(full_name, phone, candidates, source_key) values (v, tel, gt_private.name_similar_json_v1(v), src);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.gt_admin_name_help_v1() returns jsonb
language plpgsql stable security definer set search_path to 'pg_catalog' as $$
begin
  if not public.gt_is_platform_admin_v1() then raise exception 'NOT_ALLOWED' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', h.id, 'name', h.full_name, 'phone', h.phone, 'candidates', h.candidates, 'status', h.status, 'go_id', h.go_id, 'at', h.created_at)
    order by (h.status = 'open') desc, h.created_at desc) from (select * from gt_private.name_help_v1 order by (status = 'open') desc, created_at desc limit 60) h), '[]'::jsonb);
end $$;
-- p_go_id = คนเดียวกับรหัสนี้ · null = คนใหม่ ออก GO ID ให้
create or replace function public.gt_admin_name_help_decide_v1(p_id bigint, p_go_id text default null) returns jsonb
language plpgsql security definer set search_path to 'pg_catalog' as $$
declare h gt_private.name_help_v1; g text;
begin
  if not public.gt_is_platform_admin_v1() then raise exception 'NOT_ALLOWED' using errcode = '42501'; end if;
  select * into h from gt_private.name_help_v1 where id = p_id for update;
  if h.id is null or h.status <> 'open' then raise exception 'NOT_FOUND'; end if;
  if p_go_id is not null and not exists (select 1 from jsonb_array_elements(h.candidates) c where c->>'go_id' = p_go_id) then raise exception 'BAD_DECISION'; end if;
  g := coalesce(p_go_id, gt_private.photo_new_person_v1(h.full_name));
  update gt_private.name_help_v1 set status = case when p_go_id is null then 'new' else 'same' end, go_id = g, decided_at = now(), decided_by = auth.uid() where id = h.id;
  return jsonb_build_object('ok', true, 'go_id', g);
end $$;

revoke all on function gt_private.name_letters_v1(text), gt_private.name_sound_v1(text), gt_private.name_similar_v1(text, int), gt_private.request_source_v1(),
  gt_private.name_similar_json_v1(text), gt_private.name_keys_fill_v1() from public, anon, authenticated;
revoke all on function public.gt_name_similar_v1(text), public.gt_new_person_v1(text, boolean, text[]), public.gt_name_help_v1(text, text),
  public.gt_admin_name_help_v1(), public.gt_admin_name_help_decide_v1(bigint, text) from public, anon;
grant execute on function public.gt_name_similar_v1(text), public.gt_new_person_v1(text, boolean, text[]), public.gt_name_help_v1(text, text) to anon, authenticated;
grant execute on function public.gt_admin_name_help_v1(), public.gt_admin_name_help_decide_v1(bigint, text) to authenticated;
select gt_private.name_keys_fill_v1();
