-- ผลการตรวจภาพที่ผู้ปกครอง/คุณครูส่งมา รวมเป็น 1 แถวต่อ งาน + รุ่น (อ่านอย่างเดียว ไม่แก้ข้อมูลเดิม)
-- outcome: imported = นำเข้าจากภาพแล้ว · have = รุ่นนี้มีผลในระบบแล้ว · waiting = รอตรวจ · resend = ภาพใช้ไม่ได้
-- ไม่มีข้อมูลผู้ส่ง ยกเว้นชื่อเครดิตที่ผู้ส่งเลือกให้แสดง (เฉพาะที่นำเข้าแล้ว)

create or replace function gt_private.stats_division_key_v1(p text) returns text
 language sql immutable set search_path = pg_catalog
as $$ select nullif(regexp_replace(replace(replace(replace(replace(replace(lower(coalesce(p, '')), '×', 'x'), '–', '-'), 'กระดาน', ''), 'รุ่น', ''), 'คิว', 'kyu'), '[^a-z0-9ก-๙-]+', '', 'g'), '') $$;

create or replace function public.gt_stats_outcomes_v1() returns jsonb
 language sql stable security definer set search_path = public, gt_private, pg_temp
as $$
  with box as (
    select i.id, i.created_at, i.updated_at, i.status, coalesce(i.workflow_status, '') wf, i.credit_name, i.credit_kind, i.credit_hidden,
      coalesce(i.history_event_id, substring(i.note from 'รายการย้อนหลัง: (association:[0-9]+)')) hid,
      btrim(i.event_name) nm, coalesce(i.imported_divisions, '{}') imp,
      case when coalesce(i.draft->>'date', '') ~ '^\d{4}-\d\d-\d\d$' then i.draft->>'date' else substring(i.note from 'วันที่แข่งขัน: (\d{4}-\d\d-\d\d)') end said_date,
      case when cardinality(i.divisions) > 0 then i.divisions
        when coalesce(i.draft->>'division', '') <> '' then array[i.draft->>'division']
        when i.event_name ~ '9\s*[×xX]\s*9|13\s*[×xX]\s*13' then array_remove(array[case when i.event_name ~ '(^|[^0-9])9\s*[×xX]\s*9' then '9×9' end, case when i.event_name ~ '13\s*[×xX]\s*13' then '13×13' end], null)
        when i.event_name ~ 'รุ่น\s*\S' then array[btrim(substring(i.event_name from 'รุ่น\s*(.+)$'))]
        else '{}' end divs,
      case when concat_ws(' ', i.admin_note, array_to_string(i.resend_reasons, ' ')) ~ 'ใบประกาศ|รับรางวัล|รับถ้วย|ภาพถ้วย' then 'award'
        when concat_ws(' ', i.admin_note, array_to_string(i.resend_reasons, ' ')) ~ 'บางอันดับ|บางรอบ|ไม่ครบทุกรอบ' then 'partial'
        else 'nowall' end reason
    from public.gt_photo_inbox_v1 i where i.status <> 'uploading'
  ),
  ev as materialized (select e.id, e.title, e.event_date, gt_private.photo_text_key_v1(e.title) k from public.gt_history_events e),
  named as (
    select box.*, btrim(regexp_replace(box.nm, '\s*/?\s*รุ่น\s.*$|\s*/?\s*รุ่นกระดาน.*$', '')) nm1 from box
  ),
  hit as (
    select n.*, e.id eid, t.id tid, coalesce(e.title, t.title, n.nm1) title, coalesce(e.event_date::text, t.event_date::text, n.said_date) edate
    from named n
    left join lateral (select ev.id, ev.title, ev.event_date from ev
      where ev.id = n.hid or (n.hid is null and length(ev.k) >= 14 and position(ev.k in gt_private.photo_text_key_v1(n.nm)) > 0)
      order by (ev.id = n.hid) desc nulls last, length(ev.k) desc limit 1) e on true
    left join lateral (select x.id, x.title, x.event_date from public.gt_tournaments x
      where e.id is null and x.published and not x.pairing_preview and gt_private.photo_text_key_v1(x.title) = gt_private.photo_text_key_v1(n.nm1) limit 1) t on true
  ),
  keyed as (
    select hit.*, coalesce(eid, 'web:' || tid, 'name:' || gt_private.photo_text_key_v1(nm1)) ek from hit
  ),
  -- ภาพที่คัดออกและไม่รู้ว่าเป็นงานไหน ไม่นำชื่อที่พิมพ์มาแสดง นับรวมไว้ท้ายตาราง
  usable as (
    select * from keyed k where k.ek is not null and (k.status <> 'rejected' or k.eid is not null or k.tid is not null
      or exists (select 1 from keyed o where o.ek = k.ek and o.status <> 'rejected'))
  ),
  line as (
    select u.*, d.dv, gt_private.stats_division_key_v1(d.dv) dk,
      exists (select 1 from unnest(u.imp) x where gt_private.stats_division_key_v1(x) = gt_private.stats_division_key_v1(d.dv)) is_imp
    from usable u cross join lateral (
      select x dv from unnest(u.divs) x union select x from unnest(u.imp) x
      union all select null where cardinality(u.divs) = 0 and cardinality(u.imp) = 0) d
  ),
  -- มีผลครบพอเป็นวอลล์ลิสต์ในระบบ: 8 คนขึ้นไป เฉลี่ยคนละ 2 เกมขึ้นไป
  wall as materialized (
    select m.event_id ek, gt_private.stats_division_key_v1(m.division) dk, min(m.division) name, count(distinct m.id) games, count(distinct p) people,
      array_agg(distinct hp.full_name) filter (where hp.full_name is not null) names
    from public.gt_history_matches m cross join lateral unnest(array[m.player_a, m.player_b]) p left join public.gt_history_people hp on hp.id = p
    where m.counts_for_stats and p is not null and m.event_id in (select eid from line where eid is not null) group by 1, 2
    union all
    select 'web:' || d.tournament_id, gt_private.stats_division_key_v1(d.name), min(d.name), count(distinct m.id), count(distinct p), null
    from public.gt_divisions d join public.gt_matches m on m.division_id = d.id and m.verified_at is not null
      cross join lateral unnest(array[m.black_athlete_id, m.white_athlete_id]) p
    where p is not null and d.tournament_id in (select tid from line where tid is not null) group by 1, 2
  ),
  judged as (
    select l.*, w.name wname, w.games, w.people, w.names,
      case when l.is_imp then 'imported'
        when w.people >= 8 and w.games >= w.people then 'have'
        when l.status = 'rejected' or l.wf = 'needs_resend' then 'resend'
        else 'waiting' end outcome
    from line l left join wall w on w.ek = l.ek and w.dk = l.dk
  ),
  merged as (
    select ek, dk, min(eid) event_id, min(tid::text) tournament_id, min(title) title, max(edate) edate,
      coalesce(min(wname), (array_agg(dv order by created_at desc))[1]) division,
      case when bool_or(outcome = 'imported') then 'imported' when bool_or(outcome = 'have') then 'have' when bool_or(outcome = 'waiting') then 'waiting' else 'resend' end outcome,
      (array_agg(reason order by created_at desc) filter (where outcome = 'resend'))[1] reason,
      max(case when outcome = 'waiting' then created_at else updated_at end) at, max(created_at) sent_at, count(distinct id) sent,
      array_agg(distinct gt_private.photo_credit_label_v1(credit_name, credit_kind, credit_hidden)) filter (where outcome = 'imported') credits,
      max(games) games, max(people) people
    from judged group by ek, dk
  )
  select jsonb_build_object(
    'rows', coalesce((select jsonb_agg(jsonb_build_object('event_id', m.event_id, 'tournament_id', m.tournament_id, 'event', left(m.title, 160), 'date', m.edate,
        'division', left(m.division, 60), 'outcome', m.outcome, 'reason', case when m.outcome = 'resend' then m.reason end, 'at', m.at, 'sent_at', m.sent_at, 'sent', m.sent,
        'credits', to_jsonb(coalesce(m.credits, '{}')),
        'games', case when m.outcome in ('imported', 'have') then m.games end, 'people', case when m.outcome in ('imported', 'have') then m.people end,
        'athletes', case when m.outcome in ('imported', 'have') then (select to_jsonb(w.names) from wall w where w.ek = m.ek and w.dk = m.dk) end)
      order by m.at desc, m.title, m.division) from merged m), '[]'::jsonb),
    'unmatched', (select count(*) from keyed k where k.status = 'rejected' and not exists (select 1 from usable u where u.id = k.id)),
    'generated_at', now())
$$;
revoke all on function public.gt_stats_outcomes_v1() from public;
grant execute on function public.gt_stats_outcomes_v1() to anon, authenticated;
