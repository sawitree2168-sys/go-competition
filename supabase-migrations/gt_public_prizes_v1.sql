-- Public prize board: the prize table each division/pool gives (place → item + cash)
-- and, once the organizer has confirmed a group's results, who won each place.
-- Only for published events. In test mode (pairing_preview) winners are never shown.
create or replace function public.gt_public_prizes_v1(p_tournament uuid) returns jsonb
language plpgsql stable security definer set search_path = public, gt_private as $$
declare t gt_tournaments;
begin
  select * into t from gt_tournaments where id = p_tournament and published;
  if t.id is null then return null; end if;
  return jsonb_build_object(
    'test', coalesce(t.pairing_preview, false),
    'divisions', coalesce((select jsonb_agg(dv.j order by dv.name) from (
      select d.name, jsonb_build_object('id', d.id, 'name', d.name,
        'friendship', coalesce(d.award_scheme, 'ranking') = 'friendship_wins',
        'groups', coalesce((select jsonb_agg(jsonb_build_object(
            'pool', nullif(p.pool, ''),
            'confirmed', exists (select 1 from gt_private.cert_confirm_v2 c where c.division_id = d.id and c.pool = p.pool
                                 and c.fingerprint = gt_private.cert_fingerprint_v2(d.id, p.pool)) and not coalesce(t.pairing_preview, false),
            'places', coalesce((select jsonb_agg(jsonb_build_object('place', rl.place, 'cash', rl.cash, 'item', rl.item,
                  'winner', (select jsonb_build_object('athlete_id', w.athlete_id, 'name', w.name, 'institution', w.institution)
                             from gt_private.prize_winners_v1(p_tournament) w
                             where not coalesce(t.pairing_preview, false) and w.division_id = d.id
                               and coalesce(w.pool, '') = p.pool and w.place = rl.place limit 1))
                  order by rl.place)
                from (select distinct on (r.place) r.place, r.cash, r.item from gt_prize_rules_v1 r
                      where r.division_id = d.id and r.pool in (p.pool, '') and (r.cash > 0 or r.item <> 'none')
                      order by r.place, (r.pool = p.pool) desc) rl), '[]'::jsonb))
            order by p.pool)
          from (select distinct coalesce(g.pool_label, '') pool from gt_registrations g
                where g.division_id = d.id and g.registration_status in ('confirmed', 'withdrawn')
                union select '' where not exists (select 1 from gt_registrations g where g.division_id = d.id
                      and g.registration_status in ('confirmed', 'withdrawn') and coalesce(g.pool_label, '') <> '')) p
          where not exists (select 1 from gt_registrations g where g.division_id = d.id and coalesce(g.pool_label, '') <> ''
                            and g.registration_status in ('confirmed', 'withdrawn')) or p.pool <> ''), '[]'::jsonb)) j
      from gt_divisions d where d.tournament_id = p_tournament) dv), '[]'::jsonb));
end $$;
revoke all on function public.gt_public_prizes_v1(uuid) from public;
grant execute on function public.gt_public_prizes_v1(uuid) to anon, authenticated;
