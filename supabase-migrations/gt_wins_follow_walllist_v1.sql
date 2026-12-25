-- ชนะ–แพ้ยึดตามวอลล์ลิสต์ทุกหน้า (ครูเล็ก 25 ธ.ค. 2569): แข่งจริง ชนะผ่าน และบาย = ชนะ · ไม่มาแข่ง = แพ้
-- สถิติการเจอกัน (opponents / head-to-head) ไม่เปลี่ยน: นับเฉพาะกระดานที่ได้แข่งกันจริงเหมือนเดิม
-- Patches the live definitions in place; stops if any expected text is missing.
create or replace function gt_private.patch_function_v1(p_fn regprocedure, p_pairs text[]) returns void
language plpgsql security definer set search_path to 'pg_catalog' as $$
declare d text := pg_get_functiondef(p_fn); i int;
begin
  for i in 1..array_length(p_pairs, 1) loop
    if position(p_pairs[i][1] in d) = 0 then
      if position(p_pairs[i][2] in d) > 0 then continue; end if; -- already patched
      raise exception 'PATCH_TEXT_MISSING % %', p_fn, p_pairs[i][1];
    end if;
    d := replace(d, p_pairs[i][1], p_pairs[i][2]);
  end loop;
  execute d;
end $$;
revoke all on function gt_private.patch_function_v1(regprocedure, text[]) from public, anon, authenticated;

select gt_private.patch_function_v1('gt_private.history_walllist_v1(text,text)', array[
  ['count(*) filter (where outcome = ''win'' and kind = ''played'') wins', 'count(*) filter (where outcome in (''win'',''bye'')) wins'],
  ['count(*) filter (where outcome = ''loss'' and kind = ''played'') losses', 'count(*) filter (where outcome = ''loss'') losses']]);
select gt_private.patch_function_v1('public.gt_history_stats_v1(text[],integer)', array[['m.kind=''played''', 'm.kind in (''played'',''walkover'',''bye'')']]);
select gt_private.patch_function_v1('gt_private.academy_history_v1(uuid)', array[['m.kind = ''played''', 'm.kind in (''played'',''walkover'',''bye'')']]);
select gt_private.patch_function_v1('public.gt_academy_team_v1(uuid)', array[['h.kind = ''played''', 'h.kind in (''played'',''walkover'',''bye'')']]);
select gt_private.patch_function_v1('public.gt_public_rankings_v2(text,integer,integer,integer)', array[
  ['(m.kind = ''played'' and m.winner = s.pid)::int w, (m.kind = ''played'' and m.winner <> s.pid)::int l', '(m.kind in (''played'',''walkover'',''bye'') and m.winner = s.pid)::int w, (m.kind in (''played'',''walkover'',''bye'') and m.winner <> s.pid)::int l']]);
-- หน้าสถาบัน: งานที่จัดในเว็บเรานับชนะเพราะคู่ไม่มาอยู่แล้ว เพิ่มรอบที่ได้บายให้ตรงวอลล์ลิสต์
select gt_private.patch_function_v1('public.gt_public_academy_v1(uuid)', array[['count(m.id)::int n, count(*) filter (where m.winner_athlete_id = g.athlete_id)::int w',
  '(count(m.id) + (select count(*) from public.gt_byes y where y.division_id = g.division_id and y.athlete_id = g.athlete_id))::int n, (count(*) filter (where m.winner_athlete_id = g.athlete_id) + (select count(*) from public.gt_byes y where y.division_id = g.division_id and y.athlete_id = g.athlete_id))::int w']]);
select gt_private.patch_function_v1('gt_private.gt_academy_overview_core_v1(uuid)', array[
  ['count(*) filter (where m.id is not null)::int n', '(count(*) filter (where m.id is not null) + (select count(*) from public.gt_byes y where y.division_id = g.division_id and y.athlete_id = g.athlete_id))::int n'],
  ['count(*) filter (where m.winner_athlete_id = g.athlete_id)::int w', '(count(*) filter (where m.winner_athlete_id = g.athlete_id) + (select count(*) from public.gt_byes y where y.division_id = g.division_id and y.athlete_id = g.athlete_id))::int w']]);
-- ตัวตรวจ: เทียบวอลล์ลิสต์ในเว็บด้วยกติกาใหม่ · วอลล์ต้นฉบับของผู้จัดเก็บช่องชนะ–แพ้เฉพาะกระดานที่แข่งจริง จึงเทียบด้วยจำนวนนั้น
select gt_private.patch_function_v1('gt_private.history_stats_check_v1()', array[
  ['(count(*) filter (where m.kind=''played'' and m.counts_for_stats and m.winner=v.pid))::int w,', '(count(*) filter (where m.kind in (''played'',''walkover'',''bye'') and m.counts_for_stats and m.winner=v.pid))::int w, (count(*) filter (where m.kind=''played'' and m.counts_for_stats and m.winner=v.pid))::int pw, (count(*) filter (where m.kind=''played'' and m.counts_for_stats and m.winner<>v.pid))::int pl,'],
  ['(count(*) filter (where m.kind=''played'' and m.counts_for_stats and m.winner<>v.pid))::int l
', '(count(*) filter (where m.kind in (''played'',''walkover'',''bye'') and m.counts_for_stats and m.winner<>v.pid))::int l
'],
  ['n.w, n.l, wall.w, wall.l', 'n.pw, n.pl, wall.w, wall.l'],
  ['z.w=n.w and z.l=n.l', 'z.w=n.pw and z.l=n.pl']]);

-- หน้าอันดับและสถิติ: กติกาเดียวกัน + รวมงานที่จัดในเว็บเรา (web:…) ที่ยังไม่อยู่ในประวัติกลาง
select gt_private.patch_function_v1('public.gt_public_win_stats_v1(integer)', array[
  ['(m.kind = ''played'' and m.winner = s.pid)::int w, (m.kind = ''played'' and m.winner <> s.pid)::int l', '(m.kind in (''played'',''walkover'',''bye'') and m.winner = s.pid)::int w, (m.kind in (''played'',''walkover'',''bye'') and m.winner <> s.pid)::int l'],
  ['gt_private.history_event_sort_date_v1(e.id, e.event_date))::int, e.event_year) = yr.y
  ), side as (', 'gt_private.history_event_sort_date_v1(e.id, e.event_date))::int, e.event_year) = yr.y
    union all
    select ''web:'' || t.id, t.title, t.event_date, extract(year from t.event_date)::int
    from public.gt_tournaments t, yr
    where t.published and not t.pairing_preview and t.event_date is not null and (yr.y is null or extract(year from t.event_date)::int = yr.y)
      and exists (select 1 from public.gt_matches wm where wm.tournament_id = t.id and wm.state = ''verified'')
      and not exists (select 1 from gt_private.result_aliases_v3 al where al.kind = ''event'' and al.source_key = ''web:'' || t.id)
  ), web_side as (
    select a.go_id, ''web:'' || g.tournament_id event_id, coalesce(nullif(btrim(g.division_name), ''''), ''ไม่ระบุรุ่น'') division,
           (g.kind = ''bye'' or g.winner_id = a.id)::int w, (g.kind <> ''bye'' and g.winner_id is distinct from a.id and g.result_code is distinct from ''draw'')::int l,
           (g.kind <> ''bye'' and g.result_code like ''%forfeit'' and g.winner_id = a.id)::int ww, (g.kind <> ''bye'' and g.result_code like ''%forfeit'' and g.winner_id is distinct from a.id)::int wl,
           (g.kind = ''bye'')::int b
    from (select distinct r.athlete_id from public.gt_registrations r join ev on ev.id = ''web:'' || r.tournament_id where r.registration_status in (''confirmed'', ''withdrawn'')) ra
    join public.gt_athletes a on a.id = ra.athlete_id and a.go_id is not null
    cross join lateral public.gt_athlete_games_v1(a.id) g
    join ev on ev.id = ''web:'' || g.tournament_id
    where g.kind = ''bye'' or g.state = ''verified''
  ), side as ('],
  ['hp.go_id is not null and true
  ), per_event', 'hp.go_id is not null and true
    union all select go_id, event_id, division, w, l, ww, wl, b from web_side
  ), per_event'],
  ['where m.counts_for_stats and m.kind = ''played''),', 'where m.counts_for_stats and m.kind = ''played'')
      + (select count(*) from public.gt_matches wm join ev on ev.id = ''web:'' || wm.tournament_id where wm.state = ''verified'' and wm.result_code not like ''%forfeit''),']]);

select gt_private.refresh_history_standings_v1();
