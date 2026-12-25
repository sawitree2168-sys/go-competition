// node tests/name-check.mjs — ชื่อใกล้เคียง · ออกไอดีใหม่ · ผูก/แยกผลที่ยังไม่มีไอดี (ฐานข้อมูลจำลอง)
import assert from "node:assert/strict";
import fs from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { fuzzystrmatch } from "@electric-sql/pglite/contrib/fuzzystrmatch";
const d = new PGlite({ extensions: { fuzzystrmatch } });
await d.exec(`create schema gt_private;create schema extensions;create schema auth;create role anon;create role authenticated;create extension fuzzystrmatch schema extensions;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('t.uid',true),'')::uuid $$;
create table auth.users(id uuid primary key,last_sign_in_at timestamptz);
create table public.gt_athletes(id uuid primary key default gen_random_uuid(),go_id text unique,full_name text,claimed_by uuid,created_at timestamptz default now(),current_rank text);
create table public.gt_history_people(id text primary key,go_id text,full_name text);
create table public.gt_history_events(id text primary key,title text,event_date date,event_year int);
create table public.gt_history_matches(id text primary key,event_id text,division text,player_a text,player_b text,winner text);
create table gt_private.history_identity_registry_v1(go_id text primary key,full_name text,legacy_id text,source_rank text,source_tab text,ownership_status text,updated_at timestamptz);
create table gt_private.history_standings_v1(event_id text,division text,person_id text,go_id text,place int,players int);
create table gt_private.result_standings_v3(event_id text,division text,person_id text);
create table gt_private.history_player_observations_v1(source_key text primary key,person_id text);
create table gt_private.history_identity_links_v1(namespace text,identifier text,person_id text);
create table gt_private.history_identity_remap_v1(local_id text,person_id text);
create table gt_private.result_legacy_athlete_links_v3(athlete_id uuid,person_id text);
create table gt_private.athlete_name_history_v1(id bigserial,athlete_id uuid,old_name text,new_name text,source text,changed_by uuid,changed_at timestamptz default now(),reverted_at timestamptz);
create table gt_private.identity_merges_v1(id bigserial primary key,drop_go_id text,undone_at timestamptz);
create table gt_private.identity_questions_v1(id bigint generated always as identity primary key,keep_go_id text,other_go_id text,full_name text,events jsonb,review_only boolean default false,status text default 'open',answers jsonb,answered_at timestamptz,answered_by uuid,merge_id bigint,merge_error text,decided_at timestamptz,decided_by uuid,created_at timestamptz default now(),unique(keep_go_id,other_go_id));
create table gt_private.identity_answer_log_v1(id bigserial,question_id bigint,action text,answers jsonb,result text,by_user uuid);
create function gt_private.photo_name_key_v1(p text) returns text language sql immutable as $$ select nullif(lower(btrim(regexp_replace(regexp_replace(btrim(coalesce(p,'')),'^(เด็กชาย|เด็กหญิง|ด\\.ช\\.|ด\\.ญ\\.|นางสาว|น\\.ส\\.|นาย|นาง)\\s*','','i'),'\\s+',' ','g'))),'') $$;
create function gt_private.clean_name_v1(p text) returns text language sql immutable as $$ select regexp_replace(btrim(p),'\\s+',' ','g') $$;
create sequence s start 501;
create function gt_private.photo_new_person_v1(p_name text) returns text language plpgsql as $$ declare g text:='GO'||nextval('public.s')||'251226'; begin insert into gt_private.history_identity_registry_v1(go_id,full_name) values(g,p_name);insert into public.gt_history_people values(g,g,p_name);return g;end $$;
create function gt_private.identity_question_merged_v1(p bigint) returns boolean language sql as $$ select false $$;
create function gt_private.identity_merge_v1(a text,b text,c text) returns jsonb language sql as $$ select '{}'::jsonb $$;
create function gt_private.identity_merge_undo_v1(a bigint,b text) returns jsonb language sql as $$ select '{}'::jsonb $$;
create function public.gt_is_platform_admin_v1() returns boolean language sql as $$ select coalesce(current_setting('t.admin',true),'')='1' $$;
create function public.gt_my_identity_question_v1() returns jsonb language sql as $$ select null::jsonb $$;create function public.gt_admin_identity_questions_v1() returns jsonb language sql as $$ select null::jsonb $$;`);
const sql = (f) => fs.readFileSync(new URL(`../supabase-migrations/${f}.sql`, import.meta.url), "utf8");
const rename = sql("gt_athlete_rename_v1");
await d.exec(rename.slice(rename.indexOf("create or replace function gt_private.clean_person_name_v1"), rename.indexOf("-- ข้อมูลสำหรับหน้า")));
const named = (s) => (s.match(/^[\s\S]*?(?=-- ใบประกาศ: เพิ่มชื่ออังกฤษ)/) ?? [s])[0];
await d.exec("set check_function_bodies=off;" + named(sql("gt_athlete_names_en_v1")));
await d.exec(sql("gt_name_check_v1")); await d.exec(sql("gt_identity_local_v1"));
const q = async (t, p = []) => (await d.query(t, p)).rows;
const one = async (t, p = []) => Object.values((await q(t, p))[0])[0];
const fails = async (t, p, re) => { await assert.rejects(d.query(t, p), re); };

await d.exec(`insert into auth.users values('00000000-0000-0000-0000-000000000001',now()),('00000000-0000-0000-0000-000000000002',now());
insert into public.gt_athletes(go_id,full_name,claimed_by) values('GO1','นรภัทร เสนียาภา','00000000-0000-0000-0000-000000000001'),('GO2','ธนกร มีมาก','00000000-0000-0000-0000-000000000002');
insert into gt_private.history_identity_registry_v1(go_id,full_name) values('GO3','Kitiphong Kamsook'),('GO4','ศิรกร ปัญญาวานิชกุล'),('GO5','ธนกร มีมา');
insert into public.gt_history_events values('e','งานทดสอบ','2026-09-26',2026);
insert into public.gt_history_people values('L1',null,'Norapatr Saneyarpar'),('L2',null,'ธนกร มีมา 5k'),('x','GO9','คู่แข่ง หนึ่ง'),('L3',null,'จริยา');
insert into public.gt_history_matches values('m1','e','A','L1','x','L1'),('m2','e','B','x','L2','x'),('m3','e','C','L3','x','x');
insert into gt_private.history_standings_v1 values('e','A','L1',null,1,8),('e','B','L2',null,3,8);insert into gt_private.history_player_observations_v1 values('k1','L1');`);
const as = (n) => d.exec(`select set_config('t.uid',${n ? `'00000000-0000-0000-0000-00000000000${n}'` : "''"},false)`);
const sim = async (n) => (await one("select public.gt_name_similar_v1($1)", [n])).map((x) => x.go_id + ":" + x.how);

// similar names
assert.deepEqual(await sim("Norapatr Saneyarpar"), ["GO1:sound"]);
assert.deepEqual(await sim("กิติพงศ์ คำสุข"), ["GO3:sound"]);
assert.deepEqual(await sim("ศิระกร ปัญญาวานิชกุล"), ["GO4:spelling"]);
assert.deepEqual(await sim("ปัญญาวานิชกุล ศิรกร"), ["GO4:swapped"]);
assert.deepEqual(await sim("สมหญิง รักเรียน"), []);
// a new ID only after "not me" to every similar name
const blocked = await one("select public.gt_new_person_v1('ศิระกร ปัญญาวานิชกุล')"); assert.equal(blocked.error, "SIMILAR");
assert.equal((await one("select public.gt_new_person_v1('ศิระกร ปัญญาวานิชกุล',false,array['GO4'])")).ok, true);
await fails("select public.gt_new_person_v1('John Smith')", [], /ภาษาไทย/);
assert.equal((await one("select public.gt_new_person_v1('John Smith',true)")).ok, true);
await fails("select public.gt_name_help_v1('ก ข ค ง','12')", [], /เบอร์โทร/);
assert.equal((await one("select public.gt_name_help_v1('ศิระกร ปัญญาวานิชกุล','081-234-5678')")).ok, true);
await fails("select public.gt_admin_name_help_v1()", [], /NOT_ALLOWED/);

// questions for results without an ID
assert.equal(await one("select gt_private.identity_ask_local_v1('L1')"), 1);
assert.equal(await one("select gt_private.identity_ask_local_v1('L2')"), 2);
assert.equal(await one("select gt_private.identity_ask_local_v1('L3')"), 0); // ชื่ออย่างเดียว ไม่พอถาม
await as(1);
let mine = await one("select public.gt_my_identity_question_v2()"); assert.equal(mine.other_name, "Norapatr Saneyarpar");
const matches = () => q("select * from public.gt_history_matches order by id");
const before = JSON.stringify([await matches(), await q("select * from gt_private.history_standings_v1 order by division")]);
const ans = (id, a) => one("select public.gt_answer_identity_question_v1($1,$2)", [id, a]);
assert.equal((await ans(mine.id, ["yes"])).status, "yes");
assert.equal((await matches())[0].winner, "GO1"); assert.equal((await q("select go_id from gt_private.history_standings_v1 where division='A'"))[0].go_id, "GO1");
assert.equal((await ans(mine.id, ["unsure"])).status, "review"); // เปลี่ยนคำตอบ = ย้อนกลับครบ
assert.equal(JSON.stringify([await matches(), await q("select * from gt_private.history_standings_v1 order by division")]), before);
assert.equal((await ans(mine.id, ["sibling"])).status, "no"); // พี่น้อง = ไอดีใหม่ให้เจ้าของผล
const fresh = (await matches())[0].winner; assert.match(fresh, /^GO5/);
assert.equal((await ans(mine.id, ["yes"])).status, "yes"); // กลับมาใช่ = ไอดีใหม่ถูกถอน
assert.equal((await matches())[0].winner, "GO1"); assert.equal((await q("select 1 from gt_private.history_identity_registry_v1 where go_id=$1", [fresh])).length, 0);
// two candidates: one "no" is not enough to issue an ID; another person cannot take a joined result
await as(2); mine = await one("select public.gt_my_identity_question_v2()");
assert.equal((await ans(mine.id, ["no"])).status, "no"); assert.equal((await matches())[1].player_b, "L2");
await fails("select public.gt_answer_identity_question_v1($1,array['yes'])", [(await q("select id from gt_private.identity_questions_v1 where keep_go_id='GO5'"))[0].id], /NOT_FOUND/);
await d.exec("select set_config('t.admin','1',false)");
const other = (await q("select id from gt_private.identity_questions_v1 where keep_go_id='GO5'"))[0].id;
assert.equal((await one("select public.gt_admin_identity_decide_v1($1,true)", [other])).status, "same");
assert.equal((await matches())[1].player_b, "GO5"); assert.equal((await ans(mine.id, ["yes"])).status, "review");
assert.equal((await one("select public.gt_admin_identity_decide_v1($1,false)", [other])).status, "different");
assert.equal((await matches())[1].player_b, "L2"); // อีกคนยังรอครูตัดสิน จึงยังไม่ออกไอดี
assert.equal((await one("select public.gt_admin_identity_decide_v1($1,false)", [mine.id])).status, "different");
assert.match((await matches())[1].player_b, /^GO5\d/);
assert.equal((await one("select public.gt_admin_identity_questions_v2()")).length, 3);
assert.equal((await one("select public.gt_admin_identity_questions_v1()")).length, 0);
const help = (await one("select public.gt_admin_name_help_v1()"))[0];
assert.equal((await one("select public.gt_admin_name_help_decide_v1($1,'GO4')", [help.id])).go_id, "GO4");
console.log("name-check: all passed");
