process.on('uncaughtException',e=>{console.error({message:e.message,code:e.code,detail:e.detail});process.exit(1);});
process.on('unhandledRejection',e=>{console.error({message:e.message,code:e.code,detail:e.detail});process.exit(1);});
import {PGlite} from '@electric-sql/pglite';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const db=new PGlite();
await db.exec(`create role anon;create role authenticated;create schema gt_private;create schema auth;
create function auth.uid() returns uuid language sql as $$select '11111111-1111-1111-1111-111111111111'::uuid$$;
create function public.gt_is_platform_admin_v1() returns boolean language sql as $$select coalesce(current_setting('test.admin',true),'true')='true'$$;
create table gt_athletes(id uuid primary key,go_id text,full_name text,avatar_url text);
create table gt_tournaments(id uuid primary key,title text,event_date date,published boolean,pairing_preview boolean);
create table gt_divisions(id uuid primary key,tournament_id uuid,name text,award_scheme text);
create table gt_registrations(athlete_id uuid,division_id uuid,registration_status text,tournament_id uuid);
create table gt_matches(id uuid primary key,tournament_id uuid,division_id uuid,round_number int,pool_label text,black_athlete_id uuid,white_athlete_id uuid,state text);
create table gt_history_people(id text primary key,go_id text,full_name text);
create table gt_history_events(id text primary key,title text,event_year int,event_date date,date_status text,source_url text);
create table gt_history_matches(id text primary key,event_id text,division text,player_a text,player_b text,winner text,result text,kind text,round_label text,board_label text,source_url text,import_batch text,counts_for_stats boolean);
create table gt_prize_rules_v1(division_id uuid,place int,pool text,item text,cash int);
create table gt_photo_inbox_v1(id uuid primary key,status text,draft jsonb,history_event_id text,imported_divisions text[],divisions text[],workflow_status text,admin_note text,reviewed_by uuid,updated_at timestamptz,files jsonb);
create table gt_private.history_standings_v1(go_id text,event_id text,division text,person_id text,place int,players int,points numeric,wins int,losses int,sos numeric,sosos numeric,primary key(event_id,division,person_id));
create table gt_private.history_event_summaries_v1(event_title text,status text);
create table gt_private.history_central_batches_v1(id text primary key,payload_hash text,summary jsonb);
create table gt_private.history_match_evidence_v1(match_id text primary key,payload jsonb);
create table gt_private.photo_review_log_v1(submission_id uuid,actor uuid,action text,before_data jsonb,after_data jsonb);
create function gt_private.cert_rows_v2(uuid) returns table(pool text,athlete_id uuid,pos int,score numeric,wins int,award jsonb) language sql as $$select ''::text,null::uuid,0,0::numeric,0,'{}'::jsonb where false$$;
create function gt_private.cert_group_state_v2(uuid,text) returns jsonb language sql as $$select '{"complete":true}'::jsonb$$;
create function gt_private.prize_winners_v2(uuid) returns table(athlete_id uuid,division_id uuid,pool text,item text,cash int) language sql as $$select null::uuid,null::uuid,''::text,''::text,0 where false$$;
create function gt_private.refresh_history_standings_division_v1(text,text) returns integer language plpgsql as $$begin if current_setting('test.fail_refresh',true)='true' then raise exception 'TEST_REFRESH_FAILURE';end if;return 0;end$$;
create function public.gt_photo_review_v1(uuid,jsonb,text,text) returns jsonb language sql as $$select '{}'::jsonb$$;
`);
await db.exec(`
create function gt_private.history_athlete_person_v1() returns table(athlete_id uuid,person_id text,basis text) language sql as $$select null::uuid,''::text,''::text where false$$;
create function public.gt_athlete_games_v1(uuid) returns table(x int) language sql as $$select 1 where false$$;
create function public.gt_history_profile_v1(text,int) returns jsonb language sql as $$select null::jsonb$$;
`);
await db.exec(`
create function gt_private.history_walllist_v1(eid text,dv text) returns jsonb language sql set search_path='public' as $$
 select jsonb_build_object('event',jsonb_build_object('id',eid),'division',dv,'rows',coalesce((select jsonb_agg(q) from(
  select hp.go_id,hp.full_name,row_number()over(order by hp.id) place,0 points,0 wins,0 losses,0 sos,0 sosos,
   coalesce((select jsonb_agg(jsonb_build_object('round',m.round_label,'outcome','win','token','1+','opponent',op.full_name,'opponent_go_id',op.go_id)) from gt_history_matches m left join gt_history_people op on op.id=case when m.player_a=hp.id then m.player_b else m.player_a end where m.event_id=eid and m.division=dv and hp.id in(m.player_a,m.player_b)),'[]'::jsonb) rounds
  from gt_history_people hp where exists(select 1 from gt_history_matches m where m.event_id=eid and m.division=dv and hp.id in(m.player_a,m.player_b))
 )q),'[]'::jsonb))$$;
create function public.gt_history_walllist_v1(text,text default null) returns jsonb language sql as $$select gt_private.history_walllist_v1($1,$2)$$;
`);
const sql=fs.readFileSync(new URL('../supabase/migrations/20261210125516_results_identity_and_profile_v3.sql',import.meta.url),'utf8');
try{await db.exec(sql);}catch(e){console.error({message:e.message,code:e.code,detail:e.detail,position:e.position});process.exit(1);}
await db.exec(fs.readFileSync(new URL('../supabase/migrations/20261210133410_results_award_rule_provenance_v3.sql',import.meta.url),'utf8'));
console.log('Both migrations compile in isolated PostgreSQL');
const rollback=fs.readFileSync(new URL('./results-v3-rollback.sql',import.meta.url),'utf8');
await db.exec(rollback);
assert.equal((await db.query("select to_regprocedure('public.gt_results_context_v3(text)') f")).rows[0].f,null);
await db.exec(sql);
await db.exec(fs.readFileSync(new URL('../supabase/migrations/20261210133410_results_award_rule_provenance_v3.sql',import.meta.url),'utf8'));
console.log('Empty-schema rollback and reapply passed');
const refresh=(await db.query("select pg_get_functiondef('gt_private.refresh_history_standings_division_v1(text,text)'::regprocedure) def")).rows[0].def;
await db.exec(refresh.replace('begin\n',"begin\n if current_setting('test.fail_refresh',true)='true' then raise exception 'TEST_REFRESH_FAILURE';end if;\n"));
/* console.log((await db.query(`select gt_results_context_v3('GO123456') context, gt_results_audit_v3() audit`)).rows[0]); */

const A='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',B='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',S='cccccccc-cccc-cccc-cccc-cccccccccccc';
await db.query(`insert into gt_athletes values($1,'GO123456','Player A',null),($2,'GO654321','Player B',null)`,[A,B]);
await db.exec(`insert into gt_history_people values('p1','GO123456','Player A'),('p2','GO654321','Player B');
insert into gt_history_events values('test:event','Existing Event',2026,'2026-01-01','verified','source');`);
await db.query(`insert into gt_photo_inbox_v1(id,status,divisions,imported_divisions,updated_at,files) values($1,'pending',array['คิว'],'{}','2026-01-02','[{"path":"private-proof"}]')`,[S]);
const draft={event_id:'test:event',event:'Existing Event',date:'2026-01-01',division:'คิว',source_complete:true,games:[{key:'source-row-1',round:1,black_id:A,white_id:'GO654321',result:'black_win',selected:true}]};
const stamp=async()=>((await db.query('select updated_at::text t from gt_photo_inbox_v1 where id=$1',[S])).rows[0].t);
const approve=async(d,t)=>((await db.query('select gt_photo_review_v3($1,$2::jsonb,$3,$4,$5::timestamptz) result',[S,JSON.stringify(d),'approve','Checked original photo',t])).rows[0].result);
const count=async()=>Number((await db.query('select count(*) n from gt_history_matches')).rows[0].n);
draft.standings=[{player_id:'GO123456',place:'19',points:'3',sos:'12.5',sosos:'44',institution:'Source School',award:'เหรียญทอง',award_confirmed:true}];
const first=await approve(draft,await stamp());assert.equal(first.new_games,1);assert.equal(await count(),1);
assert.equal((await db.query('select workflow_status s from gt_photo_inbox_v1 where id=$1',[S])).rows[0].s,'imported');
const sourceWall=(await db.query("select gt_results_wall_v3('test:event','คิว') wall")).rows[0].wall;
assert.equal(sourceWall.rows.find(p=>p.go_id==='GO123456').place,19);assert.equal(sourceWall.rows.find(p=>p.go_id==='GO123456').points,3);
assert.equal(sourceWall.rows.find(p=>p.go_id==='GO654321').place_label,null,'missing source rank stays unknown');
assert.equal((await db.query("select place from gt_private.history_standings_v1 where go_id='GO123456'")).rows[0].place,19,'all consumers receive the original source rank');
const retry=await approve(draft,'2026-01-02');assert.equal(retry.already_imported,true);assert.equal(await count(),1);
const now=await stamp();
await assert.rejects(()=>approve({...draft,games:[{...draft.games[0],result:'white_win'}]},now),/CONFLICTING_RESULT/);
assert.equal(await count(),1);
await assert.rejects(()=>approve({...draft,games:[{...draft.games[0],round:2}]},'2020-01-01'),/STALE_SUBMISSION/);
await assert.rejects(()=>approve({...draft,games:[{...draft.games[0],round:2,white_id:'GO999999'}]},now),/UNRESOLVED_IDENTITY/);
assert.equal(await count(),1,'unknown people never create a GO ID');
await db.exec(`set test.fail_refresh='true'`);
await assert.rejects(()=>approve({...draft,games:[{...draft.games[0],round:2}]},now),/TEST_REFRESH_FAILURE/);
assert.equal(await count(),1,'failed refresh must roll back the imported game and batch');
await db.exec(`set test.fail_refresh='false'`);
await approve({...draft,games:[{...draft.games[0],round:2,result:'draw'}]},await stamp());
const draw=(await db.query("select result,winner,kind from gt_history_matches where round_label='2'")).rows[0];
assert.deepEqual(draw,{result:'draw',winner:null,kind:'played'});
await approve({...draft,source_complete:false,games:[{...draft.games[0],round:3,result:'bye',white_id:''}]},await stamp());
assert.equal((await db.query("select kind from gt_history_matches where round_label='3'")).rows[0].kind,'bye');
assert.equal((await db.query('select workflow_status s from gt_photo_inbox_v1 where id=$1',[S])).rows[0].s,'processing');
await db.exec(`set test.admin='false'`);
await assert.rejects(()=>db.query('select gt_results_audit_v3()'),/NOT_ALLOWED/);
await assert.rejects(()=>approve(draft,now),/NOT_ALLOWED/);
await assert.rejects(()=>db.query("select gt_results_link_person_v3('local:1','GO123456','Old','Insufficient proof')"),/NOT_ALLOWED/);
await db.exec(`set test.admin='true'`);
await db.exec(`insert into gt_history_people values('local:1',null,'Old spelling');insert into gt_history_matches(id,event_id,division,round_label,player_a,player_b,winner,result,kind,counts_for_stats) values('old-game','test:event','คิว','4','local:1','p2','local:1','decisive','played',true);`);
await db.query("select gt_results_link_person_v3('local:1','GO123456','Old spelling','Checked school and dan number in original photo')");
assert.equal((await db.query("select player_a,winner from gt_history_matches where id='old-game'")).rows[0].player_a,'p1');
assert.equal((await db.query("select player_a,winner from gt_history_matches where id='old-game'")).rows[0].winner,'p1');
assert.equal((await db.query("select gt_results_wall_identities_v3('test:event','คิว') r")).rows[0].r[0].verified,true);
assert.equal((await db.query('select count(*) n from gt_athletes')).rows[0].n,2,'identity review never creates an athlete account');
// Explicitly selecting a live Event creates only an alias-backed supplement, never another counted Event.
const T='dddddddd-dddd-dddd-dddd-dddddddddddd';
await db.query(`insert into gt_tournaments values($1,'Live Event','2026-01-01',true,false)`,[T]);
await approve({...draft,standings:[],event_id:'web:'+T},await stamp());
assert.equal((await db.query("select target_key from gt_private.result_aliases_v3 where kind='event'")).rows[0].target_key,'web:'+T);
await db.exec('set role anon');
await assert.rejects(()=>db.query('select gt_results_audit_v3()'),/permission denied/);
await assert.rejects(()=>db.query('select * from gt_private.result_imports_v3'),/permission denied/);
await db.query("select gt_results_context_v3('GO123456')");
await db.exec('reset role');
console.log('Database V3: import retry/conflict/stale edit, explicit identity, draw/bye, atomic refresh rollback, live Event alias, and public/admin permissions passed');
await assert.rejects(()=>db.exec(rollback),/V3_DATA_EXISTS/);
await db.exec('rollback');
console.log('Rollback refuses to discard imported results or identity evidence');
await db.close();
