-- รวม GO ID ซ้ำของคนเดียวกัน โดยเก็บข้อมูลเดิมไว้ทั้งหมดและแยกกลับได้ทีละคน (ครูเล็ก 19 ธ.ค. 2569)
-- keep = รหัสที่ใช้ต่อ · drop = รหัสซ้ำที่เลิกแสดง (ลิงก์เก่าส่งต่อไปที่ keep)
create table if not exists gt_private.identity_merges_v1 (
  id bigint generated always as identity primary key,
  keep_go_id text not null,
  drop_go_id text not null,
  full_name text not null,
  evidence text not null,
  snapshot jsonb not null,   -- every affected row of both IDs as it was before the merge
  moved jsonb not null,      -- exactly which rows/sides were moved; undo touches only these
  merged_at timestamptz not null default now(),
  merged_by uuid,
  undone_at timestamptz,
  undone_by uuid,
  undo_reason text,
  check (keep_go_id <> drop_go_id)
);
create unique index if not exists identity_merges_active_drop_v1 on gt_private.identity_merges_v1(drop_go_id) where undone_at is null;
alter table gt_private.identity_merges_v1 enable row level security;
revoke all on gt_private.identity_merges_v1 from public, anon, authenticated;

create or replace function gt_private.identity_merge_v1(p_keep text, p_drop text, p_evidence text)
returns jsonb language plpgsql security definer set search_path to 'pg_catalog' as $f$
declare k public.gt_history_people; d public.gt_history_people; dr gt_private.history_identity_registry_v1;
  k_name text; made_person boolean := false; made_registry boolean := false; snap jsonb; mv jsonb; mid bigint; has_elo boolean;
begin
  if length(btrim(coalesce(p_evidence,''))) < 15 then raise exception 'EVIDENCE_REQUIRED'; end if;
  perform pg_advisory_xact_lock(hashtextextended('identity-v3',1));
  if exists (select 1 from gt_private.identity_merges_v1 where undone_at is null and (drop_go_id in (p_keep,p_drop) or keep_go_id = p_drop)) then raise exception 'ALREADY_MERGED'; end if;
  if exists (select 1 from public.gt_athletes where go_id = p_drop) then raise exception 'DROP_HAS_ACCOUNT'; end if;
  select * into d from public.gt_history_people where go_id = p_drop for update;
  if d.id is null then raise exception 'UNKNOWN_DROP'; end if;
  select * into k from public.gt_history_people where go_id = p_keep for update;
  select coalesce(k.full_name, (select full_name from gt_private.history_identity_registry_v1 where go_id = p_keep), (select full_name from public.gt_athletes where go_id = p_keep)) into k_name;
  if k_name is null then raise exception 'UNKNOWN_KEEP'; end if;
  if regexp_replace(k_name,'[\s\u200b-\u200d\ufeff]','','g') <> regexp_replace(d.full_name,'[\s\u200b-\u200d\ufeff]','','g') then raise exception 'NAME_MISMATCH'; end if;
  -- two entries in one division (or a game against each other) = two different people
  if k.id is not null and exists (select 1 from public.gt_history_matches x join public.gt_history_matches y on y.event_id = x.event_id and y.division = x.division
      where k.id in (x.player_a,x.player_b) and d.id in (y.player_a,y.player_b)) then raise exception 'SAME_DIVISION_CONFLICT'; end if;
  if k.id is not null and exists (select 1 from gt_private.result_legacy_athlete_links_v3 where person_id = k.id)
     and exists (select 1 from gt_private.result_legacy_athlete_links_v3 where person_id = d.id) then raise exception 'LEGACY_LINK_CONFLICT'; end if;
  has_elo := exists (select 1 from public.gt_elo_published_profiles_v1 where go_id = p_drop)
          or exists (select 1 from gt_elo_internal.athlete_scores where go_id = p_drop);
  if has_elo and (exists (select 1 from public.gt_elo_published_profiles_v1 where go_id = p_keep)
          or exists (select 1 from gt_elo_internal.athlete_scores where go_id = p_keep)) then raise exception 'ELO_CONFLICT'; end if;
  select * into dr from gt_private.history_identity_registry_v1 where go_id = p_drop;

  snap := jsonb_build_object(
    'people', (select jsonb_agg(to_jsonb(t)) from public.gt_history_people t where t.go_id in (p_keep,p_drop)),
    'registry', (select jsonb_agg(to_jsonb(t)) from gt_private.history_identity_registry_v1 t where t.go_id in (p_keep,p_drop)),
    'matches', (select jsonb_agg(to_jsonb(t) order by t.id) from public.gt_history_matches t where d.id in (t.player_a,t.player_b,t.winner) or k.id in (t.player_a,t.player_b,t.winner)),
    'standings', (select jsonb_agg(to_jsonb(t)) from gt_private.history_standings_v1 t where t.person_id in (d.id,k.id)),
    'observations', (select jsonb_agg(to_jsonb(t)) from gt_private.history_player_observations_v1 t where t.person_id in (d.id,k.id)),
    'result_standings', (select jsonb_agg(to_jsonb(t)) from gt_private.result_standings_v3 t where t.person_id in (d.id,k.id)),
    'identity_links', (select jsonb_agg(to_jsonb(t)) from gt_private.history_identity_links_v1 t where t.person_id in (d.id,k.id)),
    'legacy_links', (select jsonb_agg(to_jsonb(t)) from gt_private.result_legacy_athlete_links_v3 t where t.person_id in (d.id,k.id)),
    'elo_published', (select jsonb_agg(to_jsonb(t)) from public.gt_elo_published_profiles_v1 t where t.go_id in (p_keep,p_drop)));
  mv := jsonb_build_object(
    'drop_person', d.id,
    'matches', coalesce((select jsonb_agg(jsonb_build_object('id',id,'a',player_a = d.id,'b',coalesce(player_b = d.id,false),'w',coalesce(winner = d.id,false)) order by id) from public.gt_history_matches where d.id in (player_a,player_b,winner)),'[]'),
    'standings', coalesce((select jsonb_agg(jsonb_build_object('e',event_id,'d',division)) from gt_private.history_standings_v1 where person_id = d.id),'[]'),
    'observations', coalesce((select jsonb_agg(source_key) from gt_private.history_player_observations_v1 where person_id = d.id),'[]'),
    'result_standings', coalesce((select jsonb_agg(jsonb_build_object('e',event_id,'d',division)) from gt_private.result_standings_v3 where person_id = d.id),'[]'),
    'identity_links', coalesce((select jsonb_agg(jsonb_build_object('n',namespace,'i',identifier)) from gt_private.history_identity_links_v1 where person_id = d.id),'[]'),
    'legacy_links', coalesce((select jsonb_agg(athlete_id) from gt_private.result_legacy_athlete_links_v3 where person_id = d.id),'[]'),
    'elo', has_elo);

  if k.id is null then
    insert into public.gt_history_people(id,go_id,full_name) values (p_keep,p_keep,k_name) returning * into k; made_person := true;
  end if;
  if dr.go_id is not null and not exists (select 1 from gt_private.history_identity_registry_v1 where go_id = p_keep) then
    insert into gt_private.history_identity_registry_v1(go_id,full_name,legacy_id,source_rank,source_tab,ownership_status)
    values (p_keep,k_name,null,dr.source_rank,dr.source_tab,dr.ownership_status); made_registry := true;
  end if;
  update public.gt_history_matches set player_a = case when player_a = d.id then k.id else player_a end,
    player_b = case when player_b = d.id then k.id else player_b end, winner = case when winner = d.id then k.id else winner end
    where d.id in (player_a,player_b,winner);
  update gt_private.history_standings_v1 set person_id = k.id, go_id = p_keep where person_id = d.id;
  update gt_private.history_player_observations_v1 set person_id = k.id where person_id = d.id;
  update gt_private.result_standings_v3 set person_id = k.id where person_id = d.id;
  update gt_private.history_identity_links_v1 set person_id = k.id where person_id = d.id;
  update gt_private.result_legacy_athlete_links_v3 set person_id = k.id where person_id = d.id;
  if has_elo then perform gt_private.identity_merge_elo_v1(p_drop,p_keep); end if;
  delete from gt_private.history_identity_registry_v1 where go_id = p_drop;
  delete from public.gt_history_people where id = d.id;

  insert into gt_private.identity_merges_v1(keep_go_id,drop_go_id,full_name,evidence,snapshot,moved,merged_by)
  values (p_keep,p_drop,k_name,p_evidence,snap,mv || jsonb_build_object('made_person',made_person,'made_registry',made_registry,'keep_person',k.id),auth.uid()) returning id into mid;
  return jsonb_build_object('ok',true,'merge_id',mid,'keep',p_keep,'drop',p_drop,'matches',jsonb_array_length(mv->'matches'));
end $f$;

-- Moves one athlete's ELO rows (published + the stored run behind it) to another GO ID. One statement: the two score tables reference each other.
create or replace function gt_private.identity_merge_elo_v1(p_from text, p_to text)
returns void language plpgsql security definer set search_path to 'pg_catalog' as $f$
begin
  with e as (update gt_elo_internal.event_scores set go_id = p_to where go_id = p_from returning 1),
       a as (update gt_elo_internal.athlete_scores set go_id = p_to where go_id = p_from returning 1),
       m as (update gt_elo_internal.replay_matches set a_go = case when a_go = p_from then p_to else a_go end,
               b_go = case when b_go = p_from then p_to else b_go end, w_go = case when w_go = p_from then p_to else w_go end
             where p_from in (a_go,b_go,w_go) returning 1)
  update public.gt_elo_published_profiles_v1 set go_id = p_to where go_id = p_from;
end $f$;

create or replace function gt_private.identity_merge_undo_v1(p_merge_id bigint, p_reason text)
returns jsonb language plpgsql security definer set search_path to 'pg_catalog' as $f$
declare g gt_private.identity_merges_v1; dp text; kp text;
begin
  if length(btrim(coalesce(p_reason,''))) < 5 then raise exception 'REASON_REQUIRED'; end if;
  perform pg_advisory_xact_lock(hashtextextended('identity-v3',1));
  select * into g from gt_private.identity_merges_v1 where id = p_merge_id and undone_at is null for update;
  if g.id is null then raise exception 'NOT_FOUND'; end if;
  dp := g.moved->>'drop_person'; kp := g.moved->>'keep_person';
  insert into public.gt_history_people select r.* from jsonb_array_elements(g.snapshot->'people') x, jsonb_populate_record(null::public.gt_history_people,x) r where r.go_id = g.drop_go_id;
  if jsonb_typeof(g.snapshot->'registry') = 'array' then
    insert into gt_private.history_identity_registry_v1 select r.* from jsonb_array_elements(g.snapshot->'registry') x, jsonb_populate_record(null::gt_private.history_identity_registry_v1,x) r where r.go_id = g.drop_go_id;
  end if;
  -- only the rows that were moved; results added to the kept ID after the merge stay with it
  update public.gt_history_matches m set player_a = case when (x->>'a')::boolean and m.player_a = kp then dp else m.player_a end,
    player_b = case when (x->>'b')::boolean and m.player_b = kp then dp else m.player_b end,
    winner = case when m.winner = kp and (((x->>'a')::boolean and m.player_a = kp) or ((x->>'b')::boolean and m.player_b = kp)) then dp else m.winner end
    from jsonb_array_elements(g.moved->'matches') x where m.id = x->>'id';
  update gt_private.history_standings_v1 s set person_id = dp, go_id = g.drop_go_id from jsonb_array_elements(g.moved->'standings') x where s.person_id = kp and s.event_id = x->>'e' and s.division = x->>'d';
  update gt_private.history_player_observations_v1 s set person_id = dp from jsonb_array_elements_text(g.moved->'observations') x where s.person_id = kp and s.source_key = x;
  update gt_private.result_standings_v3 s set person_id = dp from jsonb_array_elements(g.moved->'result_standings') x where s.person_id = kp and s.event_id = x->>'e' and s.division = x->>'d';
  update gt_private.history_identity_links_v1 s set person_id = dp from jsonb_array_elements(g.moved->'identity_links') x where s.person_id = kp and s.namespace = x->>'n' and s.identifier = x->>'i';
  update gt_private.result_legacy_athlete_links_v3 s set person_id = dp from jsonb_array_elements_text(g.moved->'legacy_links') x where s.person_id = kp and s.athlete_id = x::uuid;
  if (g.moved->>'elo')::boolean then perform gt_private.identity_merge_elo_v1(g.keep_go_id,g.drop_go_id); end if;
  if (g.moved->>'made_person')::boolean and not exists (select 1 from public.gt_history_matches where kp in (player_a,player_b,winner))
     and not exists (select 1 from gt_private.history_player_observations_v1 where person_id = kp)
     and not exists (select 1 from gt_private.history_standings_v1 where person_id = kp)
     and not exists (select 1 from gt_private.history_identity_links_v1 where person_id = kp)
     and not exists (select 1 from gt_private.history_identity_remap_v1 where person_id = kp)
     and not exists (select 1 from public.gt_history_pair_matches where kp in (player_a1,player_a2,player_b1,player_b2)) then
    delete from public.gt_history_people where id = kp;
    if (g.moved->>'made_registry')::boolean then
      delete from gt_private.history_identity_registry_v1 r where r.go_id = g.keep_go_id
        and not exists (select 1 from gt_private.history_dan_crosswalk_v1 c where c.go_id = r.go_id)
        and not exists (select 1 from gt_private.history_event_summaries_v1 c where c.go_id = r.go_id);
    end if;
  end if;
  update gt_private.identity_merges_v1 set undone_at = now(), undone_by = auth.uid(), undo_reason = p_reason where id = g.id;
  return jsonb_build_object('ok',true,'restored',g.drop_go_id,'from',g.keep_go_id);
end $f$;

revoke all on function gt_private.identity_merge_v1(text,text,text), gt_private.identity_merge_elo_v1(text,text), gt_private.identity_merge_undo_v1(bigint,text) from public, anon, authenticated;

-- หน้าแอดมิน (เจ้าของระบบเท่านั้น)
create or replace function public.gt_admin_identity_merges_v1() returns jsonb language plpgsql stable security definer set search_path to 'pg_catalog' as $f$
begin
  if not public.gt_is_platform_admin_v1() then raise exception 'NOT_ALLOWED' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id',id,'keep',keep_go_id,'drop',drop_go_id,'name',full_name,'evidence',evidence,
    'matches',jsonb_array_length(moved->'matches'),'merged_at',merged_at,'undone_at',undone_at,'undo_reason',undo_reason) order by id desc) from gt_private.identity_merges_v1),'[]');
end $f$;
create or replace function public.gt_admin_identity_merge_undo_v1(p_id bigint, p_reason text) returns jsonb language plpgsql security definer set search_path to 'pg_catalog' as $f$
begin
  if not public.gt_is_platform_admin_v1() then raise exception 'NOT_ALLOWED' using errcode = '42501'; end if;
  return gt_private.identity_merge_undo_v1(p_id,p_reason);
end $f$;
-- ลิงก์โปรไฟล์ของรหัสที่รวมแล้ว → รหัสที่ใช้ต่อ (สาธารณะ: คืนแค่ GO ID)
create or replace function public.gt_merged_go_id_v1(p_go_id text) returns text language sql stable security definer set search_path to 'pg_catalog' as $f$
  select keep_go_id from gt_private.identity_merges_v1 where drop_go_id = p_go_id and undone_at is null
$f$;
revoke all on function public.gt_admin_identity_merges_v1(), public.gt_admin_identity_merge_undo_v1(bigint,text), public.gt_merged_go_id_v1(text) from public;
grant execute on function public.gt_admin_identity_merges_v1(), public.gt_admin_identity_merge_undo_v1(bigint,text) to authenticated;
revoke execute on function public.gt_admin_identity_merges_v1(), public.gt_admin_identity_merge_undo_v1(bigint,text) from anon;
grant execute on function public.gt_merged_go_id_v1(text) to anon, authenticated;
