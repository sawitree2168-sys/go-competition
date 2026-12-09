create or replace function gt_private.photo_wall_confirmed_identities_v1(w jsonb)
returns jsonb language plpgsql stable security definer set search_path to 'pg_catalog'
as $fn$
declare links jsonb; output_rows jsonb;
begin
  if w is null then return null; end if;
  select jsonb_object_agg(source_name,go_id) into links from (
    select source_name,min(decided_go_id) go_id
    from gt_private.photo_name_review_v1
    where event_id=w#>>'{event,id}' and division=w->>'division'
      and status in('linked','created') and decided_go_id is not null
    group by source_name having count(distinct decided_go_id)=1
  ) q;
  if links is null then return w; end if;
  select jsonb_agg(
    row_data || jsonb_build_object('go_id',coalesce(nullif(row_data->>'go_id',''),links->>(row_data->>'full_name')))
    || case when jsonb_typeof(row_data->'rounds')='array' then jsonb_build_object('rounds',(
       select jsonb_agg(cell || jsonb_build_object('opponent_go_id',coalesce(nullif(cell->>'opponent_go_id',''),links->>(cell->>'opponent'))) order by cell_n)
       from jsonb_array_elements(row_data->'rounds') with ordinality c(cell,cell_n)
    )) else '{}'::jsonb end
    order by row_n
  ) into output_rows from jsonb_array_elements(w->'rows') with ordinality r(row_data,row_n);
  return jsonb_set(w,'{rows}',coalesce(output_rows,'[]'::jsonb));
end $fn$;
revoke all on function gt_private.photo_wall_confirmed_identities_v1(jsonb) from public;

CREATE OR REPLACE FUNCTION public.gt_history_walllist_v1(p_event_id text, p_division text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
  WITH base AS MATERIALIZED (
    SELECT gt_private.history_walllist_v1(p_event_id, p_division) AS wall
  ), organizer AS (
    SELECT s.payload
    FROM base
    JOIN gt_private.history_source_snapshots_v1 s
      ON s.source_key = 'organizer-wall:' || p_event_id || ':' || (base.wall->>'division')
    WHERE p_event_id IN ('association:160569', 'association:240769')
    ORDER BY s.batch_id DESC
    LIMIT 1
  ), published AS MATERIALIZED (
    SELECT DISTINCT ON (s.source_key) s.payload
    FROM gt_private.history_source_snapshots_v1 s
    WHERE (s.batch_id = CASE p_event_id
      WHEN 'association:270969' THEN 'best-of-rank-2026-kyu-wall-v1'
      WHEN 'association:260969' THEN 'best-of-gen-2026-wall-v1'
      WHEN 'tesuji:b0f0c1f5-106a-4373-8bee-f170d5ac8a82' THEN 'buddy-piyachat-2026-wall-v1'
    END OR (
      p_event_id = 'association:260969'
      AND s.batch_id = 'best-of-gen-2026-open-association-v2'
      AND s.payload->>'division' = 'ไม่จำกัดอายุ'
    ))
      AND s.source_key = 'organizer-wall:' || p_event_id || ':' || (s.payload->>'division')
    ORDER BY s.source_key, (s.batch_id = 'best-of-gen-2026-open-association-v2') DESC
  ), published_divisions AS (
    SELECT jsonb_agg(item ORDER BY display_group, display_order, item->>'name') AS items
    FROM (
      SELECT division.item, 0 AS display_group, division.ordinality AS display_order
      FROM base
      CROSS JOIN LATERAL jsonb_array_elements(base.wall->'divisions') WITH ORDINALITY division(item, ordinality)
      WHERE NOT EXISTS (SELECT 1 FROM published WHERE payload->>'division' = division.item->>'name')
      UNION ALL
      SELECT jsonb_build_object(
        'name', payload->>'division', 'games', payload->'games',
        'players', jsonb_array_length(payload->'rows'), 'has_rounds', true
      ), 1, coalesce((payload->>'division_order')::integer, substring(payload->>'division' FROM '^[0-9]+')::integer)
      FROM published
    ) ordered
  )
  SELECT gt_private.photo_wall_confirmed_identities_v1(base.wall
    || CASE WHEN NOT EXISTS (SELECT 1 FROM published) THEN '{}'::jsonb ELSE jsonb_build_object(
      'divisions', published_divisions.items
    ) END
    || CASE WHEN organizer.payload IS NULL THEN '{}'::jsonb ELSE jsonb_build_object(
      'rows', organizer.payload->'rows',
      'rounds', organizer.payload->'rounds',
      'ranking_mode', 'source',
      'organizer_standings', true,
      'divisions', (
        SELECT jsonb_agg(
          CASE WHEN division.item->>'name' = organizer.payload->>'division'
            THEN division.item || jsonb_build_object('players', jsonb_array_length(organizer.payload->'rows'))
            ELSE division.item END
          ORDER BY division.ordinality
        )
        FROM jsonb_array_elements(base.wall->'divisions') WITH ORDINALITY AS division(item, ordinality)
      )
    ) END
    || CASE WHEN selected.payload IS NULL THEN '{}'::jsonb ELSE jsonb_build_object(
      'division', selected.payload->'division',
      'rows', selected.payload->'rows',
      'rounds', selected.payload->'rounds',
      'has_rounds', true,
      'ranking_mode', 'source',
      'organizer_standings', true
    ) END
  )
  FROM base
  CROSS JOIN published_divisions
  LEFT JOIN organizer ON true
  LEFT JOIN LATERAL (
    SELECT payload FROM published
    WHERE payload->>'division' IN (p_division, base.wall->>'division')
       OR (base.wall->>'division' IS NULL AND payload->>'division_order' = '1')
    ORDER BY (payload->>'division' = p_division) DESC NULLS LAST
    LIMIT 1
  ) selected ON true;
$function$
