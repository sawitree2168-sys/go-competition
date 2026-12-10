-- Additive identity layer. No existing result or GO ID is rewritten.
CREATE OR REPLACE FUNCTION gt_private.public_live_history_v1(p_go_ids text[])
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
 with requested as materialized (
   select distinct id from unnest(p_go_ids) id
   where id ~ '^GO[0-9-]{6,24}$' and cardinality(p_go_ids) <= 100
 ), eligible as materialized (
   select a.id, a.go_id, a.full_name, a.avatar_url
   from public.gt_athletes a
   where exists (
     select 1 from public.gt_registrations r join public.gt_tournaments t on t.id=r.tournament_id
     where r.athlete_id=a.id and r.registration_status in ('confirmed','withdrawn')
       and t.published and not t.pairing_preview
   )
 ), candidates as (
   select q.id go_id,a.id athlete_id,a.full_name,a.avatar_url,1 priority
   from requested q join eligible a on a.go_id=q.id
   union all
   select q.id,a.id,a.full_name,a.avatar_url,2
   from requested q join public.gt_history_people hp on hp.go_id=q.id
   join gt_private.history_athlete_person_v1() x on x.person_id=hp.id
   join eligible a on a.id=x.athlete_id
 ), best_priority as (
   select go_id,min(priority) priority from candidates group by go_id
 ), unique_identity as (
   select c.go_id,min(c.athlete_id::text)::uuid athlete_id
   from candidates c join best_priority b using(go_id,priority)
   group by c.go_id having count(distinct c.athlete_id)=1
 )
 select coalesce(jsonb_object_agg(u.go_id,jsonb_build_object(
   'athlete_id',a.id,'full_name',a.full_name,'photo',nullif(btrim(a.avatar_url),''),
   'rows',coalesce((select jsonb_agg(to_jsonb(g)) from public.gt_athlete_games_v1(a.id) g),'[]'::jsonb),
   'history',public.gt_history_profile_v1(u.go_id,null)
 )), '{}'::jsonb)
 from unique_identity u join eligible a on a.id=u.athlete_id
$function$;

create table gt_private.result_aliases_v3 (
 kind text not null check(kind in ('event','division','game')),
 source_key text not null, target_key text not null,
 evidence text not null check(length(btrim(evidence)) >= 5),
 approved_by uuid not null, approved_at timestamptz not null default now(),
 primary key(kind,source_key), check(source_key<>target_key)
);
alter table gt_private.result_aliases_v3 enable row level security;
revoke all on gt_private.result_aliases_v3 from public,anon,authenticated;
create table gt_private.result_imports_v3 (
 submission_id uuid not null references public.gt_photo_inbox_v1(id),
 revision text not null, event_id text not null, division text not null,
 approved_by uuid not null, approved_at timestamptz not null default now(),
 match_ids text[] not null, payload jsonb not null,
 primary key(submission_id,revision)
);
alter table gt_private.result_imports_v3 enable row level security;
revoke all on gt_private.result_imports_v3 from public,anon,authenticated;


-- Preserve existing name-based links for review; never discover new links by a name match.
create table gt_private.result_legacy_athlete_links_v3 (
 athlete_id uuid primary key, person_id text not null unique, basis text not null,
 reviewed_by uuid, reviewed_at timestamptz, evidence text
);
alter table gt_private.result_legacy_athlete_links_v3 enable row level security;
revoke all on gt_private.result_legacy_athlete_links_v3 from public,anon,authenticated;
insert into gt_private.result_legacy_athlete_links_v3(athlete_id,person_id,basis)
 select athlete_id,person_id,basis from gt_private.history_athlete_person_v1() where basis='unique_full_name';
create or replace function gt_private.history_athlete_person_v1()
returns table(athlete_id uuid,person_id text,basis text)
language sql stable security definer set search_path='pg_catalog' as $fn$
 select a.id,p.id,'go_id'::text from public.gt_athletes a join public.gt_history_people p on p.go_id=a.go_id
 union all select l.athlete_id,l.person_id,'legacy_name_pending_review'::text from gt_private.result_legacy_athlete_links_v3 l
 where not exists(select 1 from public.gt_athletes a join public.gt_history_people p on p.go_id=a.go_id where a.id=l.athlete_id)
$fn$;
revoke all on function gt_private.history_athlete_person_v1() from public,anon,authenticated;

create table gt_private.result_standings_v3 (
 event_id text not null, division text not null, person_id text not null,
 place int check(place>0), points numeric, sos numeric, sosos numeric, institution text,
 award text, award_confirmed boolean not null default false,
 submission_id uuid not null, revision text not null, approved_by uuid not null,
 primary key(event_id,division,person_id)
);
alter table gt_private.result_standings_v3 enable row level security;
revoke all on gt_private.result_standings_v3 from public,anon,authenticated;

-- Public projection only: never expose evidence, staff IDs, submission files or payout fields.
create function public.gt_results_context_v3(p_go_id text) returns jsonb
language sql stable security definer set search_path='pg_catalog' as $fn$
 with person as materialized (
  select a.id,a.go_id,a.full_name,a.avatar_url from public.gt_athletes a where a.go_id=p_go_id
    and p_go_id ~ '^GO[0-9-]{6,24}$'
 ), live as materialized (
  select m.id,m.tournament_id,m.division_id,m.round_number,m.pool_label,
   case when m.black_athlete_id=a.id then m.white_athlete_id else m.black_athlete_id end opponent_id
  from person a join public.gt_matches m on a.id in(m.black_athlete_id,m.white_athlete_id)
  join public.gt_tournaments t on t.id=m.tournament_id and t.published and not t.pairing_preview
  where m.state<>'void'
 ), eligible as materialized (
  select distinct d.id,d.name,d.tournament_id from person a join public.gt_registrations r on r.athlete_id=a.id
  join public.gt_divisions d on d.id=r.division_id
  join public.gt_tournaments t on t.id=d.tournament_id and t.published and not t.pairing_preview
  where r.registration_status in('confirmed','withdrawn')
 ), placements as materialized (
  select 'web:'||d.tournament_id event_id,d.name division,r.pool,r.pos place,
    (select count(*) from gt_private.cert_rows_v2(d.id) x where x.pool=r.pool) players,
    r.score points,r.wins,
    case when r.award->>'kind'='medal' then case r.award->>'medal' when 'gold' then 'เหรียญทอง' when 'silver' then 'เหรียญเงิน' when 'bronze' then 'เหรียญทองแดง' end
      else (select case when w.item='trophy' then 'ถ้วยรางวัล' when w.item='gold' then 'เหรียญทอง' when w.item='silver' then 'เหรียญเงิน' when w.item='bronze' then 'เหรียญทองแดง' when w.cash>0 then 'เงินรางวัล' else null end
        from public.gt_prize_rules_v1 w where w.place=r.pos and w.division_id=d.id and coalesce(w.pool,'') in(r.pool,'') order by (coalesce(w.pool,'')=r.pool) desc limit 1) end award,
    true award_confirmed
  from eligible d cross join lateral gt_private.cert_rows_v2(d.id) r join person a on a.id=r.athlete_id
  where coalesce((gt_private.cert_group_state_v2(d.id,r.pool)->>'complete')::boolean,false)
 )
 select jsonb_build_object(
  'athlete',(select jsonb_build_object('id',id,'go_id',go_id,'full_name',full_name,'photo',nullif(avatar_url,'')) from person),
  'event_aliases',coalesce((select jsonb_object_agg(source_key,target_key) from gt_private.result_aliases_v3 where kind='event'),'{}'::jsonb),
  'division_aliases',coalesce((select jsonb_object_agg(source_key,target_key) from gt_private.result_aliases_v3 where kind='division'),'{}'::jsonb),
  'game_aliases',coalesce((select jsonb_object_agg(source_key,target_key) from gt_private.result_aliases_v3 where kind='game'),'{}'::jsonb),
  'live_games',coalesce((select jsonb_agg(to_jsonb(l)||jsonb_build_object('opponent_go_id',o.go_id)) from live l left join public.gt_athletes o on o.id=l.opponent_id),'[]'::jsonb),
  'placings',coalesce((select jsonb_agg(to_jsonb(p)||jsonb_build_object('losses',null)) from placements p),'[]'::jsonb)
   ||coalesce((select jsonb_agg(jsonb_build_object('event_id',s.event_id,'division',s.division,'place',s.place,'points',s.points,'award',s.award,'award_confirmed',s.award_confirmed)) from gt_private.result_standings_v3 s join public.gt_history_people hp on hp.id=s.person_id where hp.go_id=p_go_id and s.place is not null),'[]'::jsonb),
  'game_meta',coalesce((select jsonb_object_agg(m.id,jsonb_build_object('pool_label',ev.payload->>'pool_label','division',coalesce(ev.payload->>'base_division',m.division),'source_division',m.division)) from public.gt_history_people hp join public.gt_history_matches m on hp.id in(m.player_a,m.player_b) join gt_private.history_match_evidence_v1 ev on ev.match_id=m.id where hp.go_id=p_go_id),'{}'::jsonb),
  'events',coalesce((select jsonb_agg(q) from (
    select e.id,e.title,e.event_date,e.event_year from public.gt_history_events e
     where exists(select 1 from gt_private.history_standings_v1 s where s.event_id=e.id and s.go_id=p_go_id)
       or exists(select 1 from public.gt_history_people hp join public.gt_history_matches m on hp.id in(m.player_a,m.player_b) where hp.go_id=p_go_id and m.event_id=e.id)
    union all select 'web:'||t.id,t.title,t.event_date,extract(year from t.event_date)::int from public.gt_tournaments t where t.id in(select tournament_id from eligible)
  )q),'[]'::jsonb)
 )
$fn$;
revoke all on function public.gt_results_context_v3(text) from public;
grant execute on function public.gt_results_context_v3(text) to anon,authenticated;

create function public.gt_results_contexts_v3(p_go_ids text[]) returns jsonb
language sql stable security invoker set search_path='pg_catalog' as $fn$
 select coalesce(jsonb_object_agg(id,public.gt_results_context_v3(id)||jsonb_build_object('history',public.gt_history_profile_v1(id,null))),'{}'::jsonb)
 from (select distinct id from unnest(p_go_ids[1:60])id where id ~ '^GO[0-9-]{6,24}$')q
$fn$;
revoke all on function public.gt_results_contexts_v3(text[]) from public;
grant execute on function public.gt_results_contexts_v3(text[]) to anon,authenticated;

create function public.gt_results_catalog_v3() returns jsonb
language plpgsql stable security definer set search_path='pg_catalog' as $fn$
begin
 if not public.gt_is_platform_admin_v1() then raise exception 'NOT_ALLOWED' using errcode='42501'; end if;
 return (select coalesce(jsonb_agg(q order by event_date desc nulls last),'[]'::jsonb) from (
  select e.id,e.title,e.event_date,array(select distinct m.division from public.gt_history_matches m where m.event_id=e.id order by m.division) divisions
  from public.gt_history_events e
  union all select 'web:'||t.id,t.title,t.event_date,array(select d.name from public.gt_divisions d where d.tournament_id=t.id order by d.name)
  from public.gt_tournaments t where t.published and not t.pairing_preview
 )q);
end $fn$;
revoke all on function public.gt_results_catalog_v3() from public,anon;
grant execute on function public.gt_results_catalog_v3() to authenticated;

create function public.gt_results_people_search_v3(p_query text) returns jsonb
language plpgsql stable security definer set search_path='pg_catalog' as $fn$
begin
 if not public.gt_is_platform_admin_v1() then raise exception 'NOT_ALLOWED' using errcode='42501'; end if;
 if length(btrim(p_query))<2 then return '[]'::jsonb; end if;
 return (select coalesce(jsonb_agg(q),'[]'::jsonb) from (
  select distinct on(go_id) go_id,full_name from (
   select go_id,full_name,1 pri from public.gt_athletes where go_id is not null
   union all select go_id,full_name,2 from public.gt_history_people where go_id is not null
  )p where full_name ilike '%'||replace(replace(p_query,'%',''), '_','')||'%' or go_id=p_query
  order by go_id,pri limit 20
 )q);
end $fn$;
revoke all on function public.gt_results_people_search_v3(text) from public,anon;
grant execute on function public.gt_results_people_search_v3(text) to authenticated;

create function public.gt_results_audit_v3() returns jsonb
language plpgsql stable security definer set search_path='pg_catalog' as $fn$
begin
 if not public.gt_is_platform_admin_v1() then raise exception 'NOT_ALLOWED' using errcode='42501'; end if;
 return jsonb_build_object('checked_at',now(),
  'events',(select count(*) from public.gt_history_events),
  'games',(select count(*) from public.gt_history_matches),
  'pending_summaries',(select coalesce(jsonb_agg(q),'[]'::jsonb) from(select event_title,status,count(*) rows from gt_private.history_event_summaries_v1 where status='source_summary_pending_rounds' group by 1,2)q),
  'unlinked_people',(select count(*) from public.gt_history_people p where p.go_id is null and exists(select 1 from public.gt_history_matches m where p.id in(m.player_a,m.player_b))),
  'unlinked_sample',(select coalesce(jsonb_agg(q),'[]'::jsonb) from(select p.id,p.full_name,count(distinct m.event_id) events from public.gt_history_people p join public.gt_history_matches m on p.id in(m.player_a,m.player_b) where p.go_id is null group by p.id limit 300)q),
  'missing_dates',(select coalesce(jsonb_agg(q),'[]'::jsonb) from(select id,title from public.gt_history_events where event_date is null)q),
  'duplicate_candidates',(select coalesce(jsonb_agg(q),'[]'::jsonb) from(select m.event_id,e.title,m.division,m.round_label,array_agg(m.id order by m.id) match_ids from public.gt_history_matches m join public.gt_history_events e on e.id=m.event_id where m.kind='played' group by m.event_id,e.title,m.division,m.round_label,least(m.player_a,m.player_b),greatest(m.player_a,m.player_b) having count(*)>1)q),
  'legacy_name_links',(select coalesce(jsonb_agg(jsonb_build_object('athlete_id',l.athlete_id,'person_id',l.person_id,'name',a.full_name,'go_id',p.go_id)),'[]'::jsonb) from gt_private.result_legacy_athlete_links_v3 l join public.gt_athletes a on a.id=l.athlete_id join public.gt_history_people p on p.id=l.person_id where l.reviewed_at is null),
  'duplicate_names',(select coalesce(jsonb_agg(q),'[]'::jsonb) from(select full_name,count(*) records from public.gt_athletes group by full_name having count(*)>1)q),
  'aliases',(select coalesce(jsonb_agg(jsonb_build_object('kind',kind,'source',source_key,'target',target_key,'evidence',evidence)),'[]'::jsonb) from gt_private.result_aliases_v3)
 );
end $fn$;
revoke all on function public.gt_results_audit_v3() from public,anon;
grant execute on function public.gt_results_audit_v3() to authenticated;

-- A retry of the same approved payload is a no-op. A new revision never overwrites an existing game.
create function public.gt_photo_review_v3(p_id uuid,p_draft jsonb,p_action text,p_note text default '',p_expected_updated_at timestamptz default null) returns jsonb
language plpgsql security definer set search_path='pg_catalog' as $fn$
declare old public.gt_photo_inbox_v1; ev public.gt_history_events; g jsonb; a text; b text; w text; code text; k text; rn text; dv text; bid text; mid text; rev text; existing public.gt_history_matches; ids text[]:='{}'; cnt int:=0; added int:=0; goid text; nm text; side text; one_id text; chosen text; live_id uuid; base_dv text; pool text; st jsonb; pid text; prior gt_private.result_standings_v3;
begin
 if not public.gt_is_platform_admin_v1() then raise exception 'NOT_ALLOWED' using errcode='42501'; end if;
 if p_action<>'approve' then return public.gt_photo_review_v1(p_id,p_draft,p_action,p_note); end if;
 if jsonb_typeof(p_draft)<>'object' or octet_length(p_draft::text)>100000 then raise exception 'BAD_DRAFT'; end if;
 select * into old from public.gt_photo_inbox_v1 where id=p_id and status<>'uploading' for update;
 if not found then raise exception 'NOT_FOUND'; end if;
 if jsonb_typeof(old.files) is distinct from 'array' or jsonb_array_length(old.files)=0 then raise exception 'SOURCE_REQUIRED'; end if;
 chosen:=p_draft->>'event_id';dv:=btrim(p_draft->>'division');
 if nullif(chosen,'') is null or nullif(dv,'') is null then raise exception 'EVENT_REQUIRED'; end if;
 base_dv:=dv;pool:=nullif(btrim(p_draft->>'pool_label'),'');
 if length(coalesce(pool,''))>32 then raise exception 'BAD_POOL'; end if;
 if pool is not null then dv:=dv||' · สาย '||pool;end if;
 if chosen like 'web:%' then
  live_id:=substring(chosen from 5)::uuid;
  select 'site:'||t.id,t.title,extract(year from t.event_date)::int,t.event_date,'verified','site' into ev from public.gt_tournaments t where t.id=live_id and t.published and not t.pairing_preview;
  if ev.id is null then raise exception 'EVENT_REQUIRED'; end if;
  -- Explicit admin selection links this historical supplement to the existing live Event ID.
  insert into public.gt_history_events(id,title,event_year,event_date,date_status,source_url) values(ev.id,ev.title,ev.event_year,ev.event_date,ev.date_status,ev.source_url) on conflict(id) do nothing;
  insert into gt_private.result_aliases_v3(kind,source_key,target_key,evidence,approved_by) values('event',ev.id,chosen,'admin selected existing event in submission '||p_id,auth.uid()) on conflict do nothing;
 else select * into ev from public.gt_history_events where id=chosen; end if;
 if exists(select 1 from public.gt_history_matches m where m.event_id=ev.id and m.division<>base_dv and lower(regexp_replace(translate(m.division,'–—×','--x'),'\s','','g'))=lower(regexp_replace(translate(base_dv,'–—×','--x'),'\s','','g'))) then raise exception 'DIVISION_NAME_CONFLICT'; end if;
 if ev.id is null or ev.event_date is null or ev.event_date>current_date then raise exception 'EVENT_REQUIRED'; end if;
 if nullif(p_draft->>'date','')::date is distinct from ev.event_date then raise exception 'EVENT_DATE_CONFLICT'; end if;
 if jsonb_typeof(p_draft->'games') is distinct from 'array' then raise exception 'SELECT_GAMES'; end if;
 if pool is not null then insert into gt_private.result_aliases_v3(kind,source_key,target_key,evidence,approved_by) values('division',ev.id||'|'||dv,base_dv,'explicit pool label in submission '||p_id,auth.uid()) on conflict do nothing;end if;
 rev:=md5(p_draft::text);bid:='photo-v3:'||p_id||':'||rev;
 if exists(select 1 from gt_private.result_imports_v3 where submission_id=p_id and revision=rev) then return jsonb_build_object('ok',true,'approved_games',0,'already_imported',true); end if;
 if p_expected_updated_at is null or old.updated_at is distinct from p_expected_updated_at then raise exception 'STALE_SUBMISSION'; end if;
 perform pg_advisory_xact_lock(hashtextextended(ev.id||'|'||dv,33));
 insert into gt_private.history_central_batches_v1(id,payload_hash,summary) values(bid,rev,jsonb_build_object('event_id',ev.id,'division',dv,'source','admin approved parent photo')) on conflict do nothing;
 for g in select value from jsonb_array_elements(p_draft->'games') loop
  if coalesce((g->>'selected')::boolean,false) is not true then continue; end if;
  rn:=g->>'round';code:=g->>'result';
  if rn !~ '^[0-9]{1,2}$' or rn::int not between 1 and 30 or code is null or code not in('black_win','white_win','draw','black_win_forfeit','white_win_forfeit','double_forfeit','bye') then raise exception 'CHECK_PLAYERS_AND_RESULT'; end if;
  rn:=(rn::int)::text;
  a:=null;b:=null;
  foreach side in array array['black','white'] loop
   one_id:=g->>(side||'_id');
   if side='white' and code='bye' then continue; end if;
   if one_id ~ '^GO[0-9-]{6,24}$' then goid:=one_id;
   else select x.go_id into goid from public.gt_athletes x where x.id::text=one_id; end if;
   if goid is null then raise exception 'UNRESOLVED_IDENTITY'; end if;
   select p.id into one_id from public.gt_history_people p where p.go_id=goid;
   if one_id is null then
    select x.full_name into nm from public.gt_athletes x where x.go_id=goid;
    if nm is null then raise exception 'UNRESOLVED_IDENTITY'; end if;
    insert into public.gt_history_people(id,go_id,full_name) values(goid,goid,nm) on conflict(id) do nothing;
    one_id:=goid;
   end if;
   if side='black' then a:=one_id; else b:=one_id; end if;
  end loop;
  if a is null or (code<>'bye' and (b is null or a=b)) then raise exception 'CHECK_PLAYERS_AND_RESULT'; end if;
  k:=case when code='bye' then 'bye' when code='double_forfeit' then 'not_played' when code like '%forfeit' then 'walkover' else 'played' end;
  w:=case when code like 'black_win%' or code='bye' then a when code like 'white_win%' then b else null end;
  select * into existing from public.gt_history_matches m where m.event_id=ev.id and m.division=dv and m.round_label=rn and ((m.player_a=a and m.player_b is not distinct from b) or (m.player_a=b and m.player_b=a)) limit 1;
  if found then
   if existing.kind<>k or existing.winner is distinct from w or existing.result<>(case when code='draw' then 'draw' else 'decisive' end) then raise exception 'CONFLICTING_RESULT'; end if;
   ids:=array_append(ids,existing.id);cnt:=cnt+1;continue;
  end if;
  if exists(select 1 from public.gt_history_matches m where m.event_id=ev.id and m.division=dv and m.round_label=rn and (a in(m.player_a,m.player_b) or b in(m.player_a,m.player_b))) then raise exception 'CONFLICTING_OPPONENT'; end if;
  if live_id is not null and exists(select 1 from public.gt_matches m join public.gt_divisions d on d.id=m.division_id where m.tournament_id=live_id and d.name=base_dv and coalesce(m.pool_label,'')=coalesce(pool,'') and m.round_number=rn::int and m.state<>'void' and exists(select 1 from public.gt_athletes x where x.id in(m.black_athlete_id,m.white_athlete_id) and x.go_id in(select p.go_id from public.gt_history_people p where p.id in(a,b)))) then raise exception 'RESULT_ALREADY_IN_LIVE_EVENT'; end if;
  mid:='photo-v3:'||md5(ev.id||'|'||dv||'|'||rn||'|'||least(a,coalesce(b,''))||'|'||greatest(a,coalesce(b,'')));
  insert into public.gt_history_matches(id,event_id,player_a,player_b,winner,result,kind,division,round_label,board_label,source_url,import_batch,counts_for_stats)
  values(mid,ev.id,a,b,w,case when code='draw' then 'draw' else 'decisive' end,k,dv,rn,nullif(g->>'board',''),'parent-photo',bid,true);
  insert into gt_private.history_match_evidence_v1(match_id,payload) values(mid,jsonb_build_object('submission_id',p_id,'revision',rev,'source_game_key',g->>'key','result_code',code,'pool_label',pool,'base_division',base_dv,'approved_by',auth.uid())) on conflict(match_id) do nothing;
  ids:=array_append(ids,mid);cnt:=cnt+1;added:=added+1;
 end loop;
 if cnt=0 then raise exception 'SELECT_GAMES'; end if;
 for st in select value from jsonb_array_elements(coalesce(p_draft->'standings','[]')) loop
  pid:=null;
  select p.id into pid from public.gt_history_people p where p.go_id=st->>'player_id' or exists(select 1 from public.gt_athletes a where a.id::text=st->>'player_id' and a.go_id=p.go_id);
  if pid is null or not exists(select 1 from public.gt_history_matches m where m.event_id=ev.id and m.division=dv and pid in(m.player_a,m.player_b)) then raise exception 'UNRESOLVED_STANDING'; end if;
  if nullif(st->>'place','')::int<=0 then raise exception 'INVALID_STANDING';end if;
  select * into prior from gt_private.result_standings_v3 s where s.event_id=ev.id and s.division=dv and s.person_id=pid;
  if found and ((prior.place is not null and nullif(st->>'place','')::int is not null and prior.place<>nullif(st->>'place','')::int)
    or(prior.points is not null and nullif(st->>'points','')::numeric is not null and prior.points<>nullif(st->>'points','')::numeric)) then raise exception 'CONFLICTING_STANDING';end if;
  insert into gt_private.result_standings_v3(event_id,division,person_id,place,points,sos,sosos,institution,award,award_confirmed,submission_id,revision,approved_by)
  values(ev.id,dv,pid,nullif(st->>'place','')::int,nullif(st->>'points','')::numeric,nullif(st->>'sos','')::numeric,nullif(st->>'sosos','')::numeric,nullif(st->>'institution',''),nullif(st->>'award',''),coalesce((st->>'award_confirmed')::boolean,false),p_id,rev,auth.uid())
  on conflict(event_id,division,person_id) do update set place=coalesce(result_standings_v3.place,excluded.place),points=coalesce(result_standings_v3.points,excluded.points),sos=coalesce(result_standings_v3.sos,excluded.sos),sosos=coalesce(result_standings_v3.sosos,excluded.sosos),institution=coalesce(result_standings_v3.institution,excluded.institution),award=coalesce(result_standings_v3.award,excluded.award),award_confirmed=result_standings_v3.award_confirmed or excluded.award_confirmed;
 end loop;
 -- Scoped refresh and validation finish in the same transaction; an exception rolls everything back.
 perform gt_private.refresh_history_standings_division_v1(ev.id,dv);
 insert into gt_private.result_imports_v3(submission_id,revision,event_id,division,approved_by,match_ids,payload) values(p_id,rev,ev.id,dv,auth.uid(),ids,p_draft);
 update public.gt_photo_inbox_v1 set draft=p_draft,history_event_id=ev.id,
  imported_divisions=array(select distinct x from unnest(coalesce(old.imported_divisions,'{}')||base_dv)x),
  status='pending',workflow_status=case when coalesce((p_draft->>'source_complete')::boolean,false) and not exists(select 1 from jsonb_array_elements(p_draft->'games')x where not coalesce((x->>'selected')::boolean,false))
   and cardinality(old.divisions)>0 and not exists(select 1 from unnest(old.divisions)x where x<>all(coalesce(old.imported_divisions,'{}')||base_dv)) then 'imported' else 'processing' end,
  admin_note=left(p_note,1000),reviewed_by=auth.uid(),updated_at=now() where id=p_id;
 insert into gt_private.photo_review_log_v1(submission_id,actor,action,before_data,after_data) values(p_id,auth.uid(),'approve_v3',to_jsonb(old),jsonb_build_object('draft',p_draft,'match_ids',ids,'new_games',added));
 return jsonb_build_object('ok',true,'approved_games',cnt,'new_games',added,'event_id',ev.id);
end $fn$;
revoke all on function public.gt_photo_review_v3(uuid,jsonb,text,text,timestamptz) from public,anon;
grant execute on function public.gt_photo_review_v3(uuid,jsonb,text,text,timestamptz) to authenticated;

create table gt_private.result_identity_reviews_v3 (
 source_person text primary key, target_person text not null, go_id text not null,
 source_name text not null, evidence text not null, scopes jsonb not null,
 approved_by uuid not null, approved_at timestamptz not null default now()
);
alter table gt_private.result_identity_reviews_v3 enable row level security;
revoke all on gt_private.result_identity_reviews_v3 from public,anon,authenticated;

create function public.gt_results_link_person_v3(p_person text,p_go_id text,p_expected_name text,p_evidence text) returns jsonb
language plpgsql security definer set search_path='pg_catalog' as $fn$
declare src public.gt_history_people; target text; nm text; scopes jsonb; dv record;
begin
 if not public.gt_is_platform_admin_v1() then raise exception 'NOT_ALLOWED' using errcode='42501'; end if;
 if length(btrim(coalesce(p_evidence,'')))<15 then raise exception 'EVIDENCE_REQUIRED'; end if;
 perform pg_advisory_xact_lock(hashtextextended('identity-v3',1));
 select * into src from public.gt_history_people where id=p_person for update;
 if src.id is null or src.go_id is not null or src.full_name is distinct from p_expected_name then raise exception 'STALE_IDENTITY'; end if;
 select id into target from public.gt_history_people where go_id=p_go_id;
 if target is null then
  select full_name into nm from public.gt_athletes where go_id=p_go_id;
  if nm is null then raise exception 'UNKNOWN_GO_ID'; end if;
  insert into public.gt_history_people(id,go_id,full_name) values(p_go_id,p_go_id,nm);target:=p_go_id;
 end if;
 if target=p_person or exists(select 1 from public.gt_history_matches m where p_person in(m.player_a,m.player_b) and target in(m.player_a,m.player_b)) then raise exception 'IDENTITY_CONFLICT'; end if;
 select coalesce(jsonb_agg(q),'[]'::jsonb) into scopes from(select distinct event_id,division from public.gt_history_matches where p_person in(player_a,player_b))q;
 insert into gt_private.result_identity_reviews_v3(source_person,target_person,go_id,source_name,evidence,scopes,approved_by)
 values(p_person,target,p_go_id,src.full_name,p_evidence,scopes,auth.uid());
 update gt_private.result_standings_v3 set person_id=target where person_id=p_person;
 update public.gt_history_matches set player_a=case when player_a=p_person then target else player_a end,
  player_b=case when player_b=p_person then target else player_b end,winner=case when winner=p_person then target else winner end
 where p_person in(player_a,player_b,winner);
 for dv in select * from jsonb_to_recordset(scopes)as x(event_id text,division text) loop
  perform gt_private.refresh_history_standings_division_v1(dv.event_id,dv.division);
 end loop;
 return jsonb_build_object('ok',true,'go_id',p_go_id,'scopes',scopes);
end $fn$;
revoke all on function public.gt_results_link_person_v3(text,text,text,text) from public,anon;
grant execute on function public.gt_results_link_person_v3(text,text,text,text) to authenticated;

create function public.gt_results_wall_identities_v3(p_event_id text,p_division text) returns jsonb
language sql stable security definer set search_path='pg_catalog' as $fn$
 select coalesce(jsonb_agg(jsonb_build_object('full_name',source_name,'go_id',go_id,'verified',true)),'[]'::jsonb)
 from gt_private.result_identity_reviews_v3 r where exists(select 1 from jsonb_array_elements(r.scopes)s where s->>'event_id'=p_event_id and s->>'division'=p_division)
$fn$;
revoke all on function public.gt_results_wall_identities_v3(text,text) from public;
grant execute on function public.gt_results_wall_identities_v3(text,text) to anon,authenticated;

-- Source standings override only fields actually supplied by the administrator from the original wall list.
create function public.gt_results_wall_v3(p_event_id text,p_division text default null) returns jsonb
language plpgsql stable security definer set search_path='pg_catalog' as $fn$
declare wall jsonb; ranks jsonb; rows jsonb; one jsonb; cell jsonb; standing gt_private.result_standings_v3; cols jsonb; outrows jsonb:='[]'; opponent_place text;
begin
 wall:=public.gt_history_walllist_v1(p_event_id,p_division);
 if wall is null then return null;end if;
 if not exists(select 1 from gt_private.result_standings_v3 where event_id=p_event_id and division=wall->>'division') then return wall;end if;
 select jsonb_object_agg(hp.go_id,s.place) into ranks from gt_private.result_standings_v3 s join public.gt_history_people hp on hp.id=s.person_id where s.event_id=p_event_id and s.division=wall->>'division' and s.place is not null;
 for one in select value from jsonb_array_elements(wall->'rows') loop
  select st.* into standing from gt_private.result_standings_v3 st join public.gt_history_people hp on hp.id=st.person_id where st.event_id=p_event_id and st.division=wall->>'division' and hp.go_id=one->>'go_id';
  one:=one||jsonb_build_object('place_label',case when standing.place is not null then standing.place::text else null end,'source_place',standing.place)
    ||case when standing.place is not null then jsonb_build_object('place',standing.place) else '{}'::jsonb end
    ||case when standing.points is not null then jsonb_build_object('points',standing.points) else '{}'::jsonb end
    ||case when standing.sos is not null then jsonb_build_object('sos',standing.sos) else '{}'::jsonb end
    ||case when standing.sosos is not null then jsonb_build_object('sosos',standing.sosos) else '{}'::jsonb end
    ||case when standing.institution is not null then jsonb_build_object('institution',standing.institution) else '{}'::jsonb end;
  cols:='[]';
  for cell in select value from jsonb_array_elements(coalesce(one->'rounds','[]')) loop
   if cell->>'outcome' in('win','loss','draw') and cell->>'opponent' is not null then
    opponent_place:=ranks->>(cell->>'opponent_go_id');
    cell:=cell||jsonb_build_object('token',coalesce(opponent_place,'•')||case cell->>'outcome' when 'win' then '+' when 'loss' then '−' else '=' end);
   end if;
   cols:=cols||jsonb_build_array(cell);
  end loop;
  outrows:=outrows||jsonb_build_array(one||jsonb_build_object('rounds',cols));
 end loop;
 select jsonb_agg(x order by (x->>'source_place')::int nulls last,n) into outrows from jsonb_array_elements(outrows)with ordinality r(x,n);
 return wall||jsonb_build_object('rows',outrows,'ranking_mode','source');
end $fn$;
revoke all on function public.gt_results_wall_v3(text,text) from public;
grant execute on function public.gt_results_wall_v3(text,text) to anon,authenticated;

CREATE OR REPLACE FUNCTION gt_private.refresh_history_standings_division_v1(p_event_id text, p_division text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare n int;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_event_id || chr(31) || p_division, 0));
  delete from gt_private.history_standings_v1 where event_id = p_event_id and division = p_division;
  insert into gt_private.history_standings_v1(event_id, division, person_id, go_id, place, players, points, wins, losses, sos, sosos)
  select d.event_id, d.division, p.id, r->>'go_id', (r->>'place')::int, jsonb_array_length(w->'rows'),
         (r->>'points')::numeric, (r->>'wins')::int, (r->>'losses')::int, (r->>'sos')::numeric, (r->>'sosos')::numeric
  from (select distinct event_id, division from public.gt_history_matches where event_id = p_event_id and division = p_division) d
  cross join lateral (select gt_private.history_walllist_v1(d.event_id, d.division) w) x
  cross join lateral jsonb_array_elements(x.w->'rows') with ordinality r(r, ord)
  join lateral (
    select pp.id from public.gt_history_people pp
    where (r->>'go_id' is not null and pp.go_id = r->>'go_id')
       or (r->>'go_id' is null and pp.full_name = r->>'full_name'
           and exists (select 1 from public.gt_history_matches mm where mm.event_id = d.event_id and mm.division = d.division and pp.id in (mm.player_a, mm.player_b)))
    limit 1) p on true
  on conflict do nothing;
  get diagnostics n = row_count;
  update gt_private.history_standings_v1 s set place=coalesce(r.place,s.place),points=coalesce(r.points,s.points),sos=coalesce(r.sos,s.sos),sosos=coalesce(r.sosos,s.sosos)
  from gt_private.result_standings_v3 r where s.event_id=p_event_id and s.division=p_division and r.event_id=s.event_id and r.division=s.division and r.person_id=s.person_id;
  return n;
end $function$;
