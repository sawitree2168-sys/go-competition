-- ELO: รายละเอียดรายกระดานในการ์ดโปรไฟล์ (17 Dec 2026, ครูเล็กขอ)
-- "รายการ… แข่ง 5 รอบ · รอบ 1 เจอ… ชนะ ได้ +… · สรุปรายการนี้ได้กี่คะแนน"
-- อ่านเฉพาะชุดคะแนนที่เผยแพร่ล่าสุด (publication_history) — ไม่เปิดคะแนนฉบับร่างที่ยังไม่อนุมัติ · อ่านอย่างเดียว
create or replace function public.gt_public_elo_games_v1(p_go_id text)
returns jsonb language plpgsql stable security definer set search_path to 'pg_catalog', 'public' as $$
declare h record;
begin
  select ph.run_id, ph.action into h from gt_elo_internal.publication_history ph order by ph.id desc limit 1;
  if h.action is distinct from 'publish' or h.run_id is null
     or not exists (select 1 from public.gt_elo_published_profiles_v1 p where p.go_id = p_go_id) then
    return '[]'::jsonb;
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('event_id', e.event_id, 'games', g.games) order by e.event_date, e.event_id)
    from gt_elo_internal.event_scores e
    cross join lateral (select jsonb_agg(jsonb_build_object(
        'division', m.division, 'round', m.round_label,
        'opponent', gt_private.elo_name_v1(case when m.a_go = p_go_id then m.b_go else m.a_go end),
        'opponent_before_q', o.before_q,
        'won', m.w_go = p_go_id,
        'points_q', (case when m.seed < 70 then 1 else 4 end)
                    * (10 + case when (m.w_go = p_go_id) = (e.before_q < o.before_q) then 1 else -1 end
                            * least(9, abs(e.before_q - o.before_q) / 200))
                    * case when m.w_go = p_go_id then 1 else -1 end)
        order by m.division, nullif(regexp_replace(m.round_label, '\D', '', 'g'), '')::int nulls last, m.round_label) games
      from gt_elo_internal.replay_matches m
      join gt_elo_internal.event_scores o on o.run_id = h.run_id and o.event_id = m.event_id
           and o.go_id = case when m.a_go = p_go_id then m.b_go else m.a_go end
      where m.run_id = h.run_id and m.event_id = e.event_id and p_go_id in (m.a_go, m.b_go)) g
    where e.run_id = h.run_id and e.go_id = p_go_id), '[]'::jsonb);
end $$;
revoke all on function public.gt_public_elo_games_v1(text) from public;
grant execute on function public.gt_public_elo_games_v1(text) to anon, authenticated;
