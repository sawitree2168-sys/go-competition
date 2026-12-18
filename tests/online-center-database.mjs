// Runs gt_online_center_v1.sql (and its rollback) on an in-memory Postgres with the real result, live-status and ELO replay functions.
//   node tests/online-center-database.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
const file = (f) => readFileSync(new URL(`../supabase-migrations/${f}`, import.meta.url), "utf8");
const fnFrom = (sql, name) => { const i = sql.search(new RegExp(`create or replace function ${name.replace(".", "\\.")}\\(`, "i")); assert.ok(i >= 0, name); const tag = sql.slice(i).match(/\$[a-z]*\$/)[0]; const a = sql.indexOf(tag, i), b = sql.indexOf(tag, a + tag.length); return sql.slice(i, b + tag.length) + ";"; };
const db = new PGlite();
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const ON = id(1), OPEN = id(2), CLUB = id(3), NEW = id(4), ADMIN = id(90), ORG = id(91), PAIR = id(92), HELP = id(93), U = (n) => id(100 + n), A = (n) => id(200 + n);
await db.exec(`
create role anon; create role authenticated; create schema gt_private; create schema auth; create schema gt_elo_internal;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('t.uid', true), '')::uuid $$;
create table gt_tournaments(id uuid primary key, title text, event_date date, published boolean default true, pairing_preview boolean default false, results_open_at timestamptz);
create table gt_divisions(id uuid primary key, tournament_id uuid, name text, total_rounds smallint default 5, pool_total_rounds jsonb default '{}');
create table gt_athletes(id uuid primary key, go_id text, full_name text, claimed_by uuid);
create table gt_matches(id uuid primary key default gen_random_uuid(), tournament_id uuid, division_id uuid, pool_label text, round_number int, board_number int, black_athlete_id uuid, white_athlete_id uuid, winner_athlete_id uuid,
  state text default 'pending' check (state in ('pending','submitted','verified','void')), result_code text, result_margin text, result_note text, verified_at timestamptz, created_at timestamptz default now(), black_checkin_at timestamptz, white_checkin_at timestamptz);
create table gt_byes(tournament_id uuid, division_id uuid, pool_label text, round_number int, athlete_id uuid, created_at timestamptz default now());
create table gt_registrations(tournament_id uuid, division_id uuid, athlete_id uuid, registration_status text, pool_label text);
create table gt_web_applications(id uuid default gen_random_uuid(), tournament_id uuid, division_id uuid, full_name text, status text default 'pending', athlete_id uuid, academy_id uuid, submitted_by uuid);
create table gt_announcements(tournament_id uuid, created_at timestamptz);
create table gt_round_clock_v1(division_id uuid, pool text, round int, started_at timestamptz);
create table gt_match_audit_v1(id bigint generated always as identity, match_id uuid, division_id uuid, action text, before jsonb, after jsonb, actor uuid, actor_label text, created_at timestamptz default now());
create table gt_history_events(id text primary key, title text, event_date date);
create table gt_history_matches(id text, event_id text, division text);
create table gt_private.notifications_v1(id bigint generated always as identity, user_id uuid, go_id text, kind text, title text, body text, link text);
create function gt_private.notify_v1(p_users uuid[], p_go_ids text[], p_kind text, p_title text, p_body text, p_link text, p_submission uuid) returns int language sql as $$ insert into gt_private.notifications_v1(go_id,kind,title,body,link) select g,p_kind,p_title,p_body,p_link from unnest(p_go_ids) g; select 1 $$;
create function gt_is_platform_admin_v1() returns boolean language sql stable as $$ select coalesce(auth.uid() = '${ADMIN}', false) $$;
create function gt_private.can_manage_payouts_v1(p uuid) returns boolean language sql stable as $$ select coalesce(auth.uid() in ('${ADMIN}','${ORG}'), false) $$;
create function gt_can_manage_tournament_v1(p uuid) returns boolean language sql stable as $$ select coalesce(auth.uid() in ('${ADMIN}','${ORG}','${PAIR}'), false) $$;
create function gt_require_tournament_staff_v1(p uuid) returns uuid language plpgsql as $$ begin if p is null or not gt_can_manage_tournament_v1(p) then raise exception 'STAFF_ONLY'; end if; return auth.uid(); end $$;
create function gt_private.elo_admin_guard_v1() returns void language plpgsql as $$ begin if not gt_is_platform_admin_v1() then raise exception 'NOT_ADMIN'; end if; end $$;
create function gt_private.organizer_area_require_v1() returns void language sql as $$ $$;
create function gt_private.results_locked_v1(p uuid) returns boolean language sql stable as $$ select coalesce((select results_open_at > now() from gt_tournaments where id=p), false) $$;
create table gt_private.easy_accounts_v1(user_id uuid, display_name text); insert into gt_private.easy_accounts_v1 values ('${HELP}','ผู้ช่วย'),('${ORG}','ผู้จัด');
create table gt_referee_access(id int, tournament_id uuid, referee_name text);
create function gt_private.referee_check(p_token text, p_code text, out acc gt_referee_access, out err text) language plpgsql as $$ begin if p_token<>'good' then err:='LINK_INVALID'; return; end if; select * into acc from gt_referee_access; end $$;
create function gt_private.record_result_core(p_match uuid, p_result text, p_margin text, p_actor uuid, p_actor_label text) returns void language plpgsql security definer as $$ begin
  update gt_matches set result_code=p_result, winner_athlete_id=case p_result when 'black_win' then black_athlete_id when 'white_win' then white_athlete_id end, state='verified', verified_at=clock_timestamp() where id=p_match and state<>'void'; end $$;
create function gt_staff_record_result_v1(p_match uuid, p_result text, p_margin text) returns void language plpgsql security definer as $$ begin perform gt_require_tournament_staff_v1((select tournament_id from gt_matches where id=p_match)); perform gt_private.record_result_core(p_match,p_result,p_margin,auth.uid(),null); end $$;
create function gt_private.history_level_timeline_v1(p_go_id text) returns jsonb language sql stable security definer set search_path to 'public' as $$ select coalesce(jsonb_agg(m.division),'[]') from gt_history_matches m join public.gt_history_events e on e.id = m.event_id $$;
create table gt_elo_internal.replay_runs(run_id uuid primary key default gen_random_uuid(), fingerprint text, rules_version text, status text, created_at timestamptz default now(), match_count int, event_count int, athlete_count int, notes text, source_run_id uuid, params jsonb, created_by uuid, created_by_label text);
create table gt_elo_internal.replay_matches(run_id uuid, match_id text, event_id text, event_date date, division text, round_label text, seed int, a_go text, b_go text, w_go text, primary key(run_id,match_id));
create table gt_elo_internal.event_scores(run_id uuid, event_id text, event_date date, go_id text, before_q int, delta_q int, floor_adjustment_q int, after_q int, wins int, losses int);
create table gt_elo_internal.athlete_scores(run_id uuid, go_id text, seed_q int, first_event_id text, first_event_date date, score_q int);
create table gt_elo_internal.publication_history(id bigint generated always as identity primary key, run_id uuid, action text, reason text, actor_user uuid, athlete_count int);
insert into gt_tournaments(id,title,event_date) values ('${ON}','Online','2026-12-31'),('${OPEN}','Open','2027-01-05'),('${CLUB}','Club','2027-01-06'),('${NEW}','Unset','2027-01-07');
insert into gt_divisions(id,tournament_id,name) values ('${id(11)}','${ON}','1–2 คิว'),('${id(21)}','${OPEN}','1–2 คิว'),('${id(22)}','${OPEN}','เฟรนชิพ 9×9'),('${id(31)}','${CLUB}','3–4 คิว');
insert into gt_athletes select ('00000000-0000-4000-8000-'||lpad((200+n)::text,12,'0'))::uuid, 'GO00'||n, 'Player '||n, ('00000000-0000-4000-8000-'||lpad((100+n)::text,12,'0'))::uuid from generate_series(1,5) n;
insert into gt_history_events values ('old','Old',null),('x:online','History online',null),('x:open','History open',null);
insert into gt_history_matches values ('h1','old','5-6 คิว'),('h2','x:online','1-2 คิว');
insert into gt_elo_internal.replay_runs(run_id,fingerprint,rules_version,status) values ('${id(70)}','seed','v1','draft');
insert into gt_elo_internal.replay_matches values ('${id(70)}','m1','old','2026-05-01','3-4 คิว','1',650,'GO001','GO002','GO001'),('${id(70)}','m2','old','2026-05-01','9x9','2',10,'GO003','GO001','GO003');
insert into gt_elo_internal.publication_history(run_id,action,reason) values ('${id(70)}','publish','first');`);
await db.exec(file("gt_live_match_status_v1.sql"));
await db.exec(fnFrom(file("gt_elo_admin_control_v1.sql"), "gt_elo_internal.replay_build"));
const q = async (s, p = []) => (await db.query(s, p)).rows; const one = async (s, p) => Object.values((await q(s, p))[0] ?? { v: null })[0];
const as = (u) => db.query("select set_config('t.uid', $1, false)", [u ?? ""]);
const replay = () => one("select run_id from gt_elo_internal.replay_build($1,null,null,'t',null,null)", [id(70)]);
const scores = async (run) => JSON.stringify(await q("select go_id,score_q from gt_elo_internal.athlete_scores where run_id=$1 order by 1", [run]));
const r0 = await replay(), before = await scores(r0);
const defs = () => q("select p.proname, md5(p.prosrc) h from pg_proc p where proname in ('history_level_timeline_v1','gt_division_live_v1','gt_public_live_status_v1') order by 1");
const d0 = JSON.stringify(await defs());
const sql = file("gt_online_center_v1.sql");
await db.exec(sql); await db.exec(sql);

// ── ELO eligibility
const st = async (t, d = null) => one("select gt_private.elo_status_v1($1,$2)->>'status'", [t, d]);
const set = (t, p) => one("select gt_staff_set_event_policy_v1($1,$2)", [t, p]);
assert.equal(await st(OPEN), "unconfirmed");
await as(PAIR); await assert.rejects(set(OPEN, { venue_type: "onsite", entry_type: "open" }), /ORGANIZER_ONLY/);
await as(ORG);
assert.equal((await set(ON, { venue_type: "online", entry_type: "open", elo_requested: true, divisions: { [id(11)]: true } })).ok, true);
assert.equal(await st(ON, id(11)), "non_rated"); // the checkbox can't get round "online"
await set(OPEN, { venue_type: "onsite", entry_type: "open" });
assert.deepEqual([await st(OPEN, id(21)), await st(OPEN, id(22))], ["rated", "rated"]); // Friendship follows the event, not its name
await set(OPEN, { venue_type: "onsite", entry_type: "open", divisions: { [id(22)]: false } });
assert.deepEqual([await st(OPEN, id(21)), await st(OPEN, id(22))], ["rated", "non_rated"]);
assert.equal((await set(OPEN, { venue_type: "onsite", entry_type: "open", divisions: { [id(31)]: true } })).error, "INVALID_DIVISION");
await set(CLUB, { venue_type: "onsite", entry_type: "club" }); assert.equal(await st(CLUB, id(31)), "non_rated");
assert.equal((await set(CLUB, { venue_type: "onsite", entry_type: "club", elo_requested: true })).error, "REASON_REQUIRED");
await set(CLUB, { venue_type: "onsite", entry_type: "club", elo_requested: true, reason: "งานพิเศษ" }); assert.equal(await st(CLUB, id(31)), "pending");
await assert.rejects(one("select gt_admin_decide_elo_request_v1($1,true,'อนุมัติแล้ว')", [CLUB]), /NOT_ALLOWED/);
// a helper: approves only, never their own event, and can be removed
const helper = (u, on) => one("select gt_admin_set_elo_approver_v1($1,$2)", [u, on]); const decide = (yes, note = "ตรวจแล้ว") => one("select gt_admin_decide_elo_request_v1($1,$2,$3)", [CLUB, yes, note]);
await as(HELP); await assert.rejects(one("select gt_admin_elo_requests_v1()"), /NOT_ALLOWED/); await assert.rejects(helper(HELP, true), /NOT_ADMIN/);
await as(ADMIN); assert.equal((await helper(id(99), true)).error, "NOT_FOUND"); await helper(HELP, true); await helper(ORG, true); assert.equal((await one("select gt_admin_elo_approvers_v1()")).length, 2);
await as(ORG); assert.equal((await decide(true)).error, "OWN_REQUEST"); assert.equal(await st(CLUB), "pending");
await as(HELP); assert.equal((await one("select gt_admin_elo_requests_v1()")).length, 1); assert.equal((await decide(false)).ok, true); assert.equal(await st(CLUB), "non_rated");
await assert.rejects(one("select gt_admin_set_history_event_policy_v1('old','{}')"), /NOT_ADMIN/); await assert.rejects(set(CLUB, { venue_type: "onsite", entry_type: "open" }), /ORGANIZER_ONLY/);
await as(ADMIN); await helper(HELP, false); await helper(ORG, false); await as(HELP); await assert.rejects(decide(true), /NOT_ALLOWED/);
await as(ORG); await set(CLUB, { venue_type: "onsite", entry_type: "club", elo_requested: true, reason: "ขออีกครั้ง" }); assert.equal(await st(CLUB), "pending");
await as(ADMIN);
assert.equal((await one("select gt_admin_elo_requests_v1()")).length, 1);
assert.equal((await one("select gt_admin_decide_elo_request_v1($1,true,'อนุมัติแล้ว')", [CLUB])).ok, true); assert.equal(await st(CLUB, id(31)), "rated");
await as(ORG);
await set(CLUB, { venue_type: "onsite", entry_type: "club", elo_requested: true }); assert.equal(await st(CLUB), "rated"); // saving again keeps the approval
await set(CLUB, { venue_type: "onsite", entry_type: "club", elo_requested: false }); assert.equal(await st(CLUB), "non_rated");
assert.equal((await set(CLUB, { venue_type: "onsite", entry_type: "club", elo_requested: true })).error, "REASON_REQUIRED"); // must ask again
// change after people signed up
await db.query("insert into gt_web_applications(tournament_id,division_id,full_name,athlete_id) values ($1,$2,'Player 1',$3)", [OPEN, id(21), A(1)]);
let c = await set(OPEN, { venue_type: "onsite", entry_type: "open", elo_requested: false });
assert.deepEqual([c.error, c.applicants, await st(OPEN, id(21))], ["CONFIRM_REQUIRED", 1, "rated"]);
assert.equal((await set(OPEN, { venue_type: "onsite", entry_type: "open", elo_requested: false, confirm: true })).ok, true);
assert.equal(await one("select count(*)::int from gt_private.notifications_v1 where go_id='GO001' and kind='elo_status_changed'"), 1);
await set(OPEN, { venue_type: "onsite", entry_type: "open", confirm: true });
assert.ok((await one("select gt_staff_event_policy_v1($1)", [OPEN])).log.length >= 3);

// ── ELO gate: same scores as before for old events, nothing ineligible gets in
assert.equal(await scores(await replay()), before);
const add = (ev, div, m) => db.query("insert into gt_elo_internal.replay_matches values ($1,$2,$3,'2026-06-01',$4,'1',650,'GO001','GO002','GO001')", [id(70), m, ev, div]);
await assert.rejects(add("x:open", "1-2 คิว", "n0"), /ELO_NOT_ELIGIBLE/); // unknown type waits
await as(ADMIN);
const hist = (e, p) => one("select gt_admin_set_history_event_policy_v1($1,$2)", [e, p]);
await hist("x:online", { tournament_id: ON, note: "งานออนไลน์" }); await hist("x:open", { tournament_id: OPEN, note: "งานเปิด" });
await assert.rejects(add("x:online", "1–2 คิว", "n1"), /ELO_NOT_ELIGIBLE/);
await add("x:open", "1-2 คิว", "n2");
await as(ORG); await set(OPEN, { venue_type: "onsite", entry_type: "open", divisions: { [id(22)]: false }, confirm: true }).then((x) => assert.equal(x.error, "ELO_ALREADY_PUBLISHED"));
await as(ADMIN); await set(OPEN, { venue_type: "onsite", entry_type: "open", divisions: { [id(22)]: false }, confirm: true, reason: "แก้สิทธิ์รุ่น" }).then((x) => assert.equal(x.ok, true));
await assert.rejects(add("x:open", "เฟรนชิพ 9x9", "n3"), /ELO_NOT_ELIGIBLE/); // "×" vs "x": not sure which division, so it waits
assert.equal((await hist("old", { venue_type: "online", elo_allowed: true, note: "พบว่าเป็นออนไลน์" })).in_published_elo, true);
await assert.rejects(replay(), /ELO_NOT_ELIGIBLE/);
await assert.rejects(db.query("insert into gt_elo_internal.publication_history(run_id,action,reason) values ($1,'publish','again')", [id(70)]), /ELO_NOT_ELIGIBLE/);
await hist("old", { elo_allowed: true, note: "ชุดเดิม" });
assert.deepEqual(await one("select gt_private.history_level_timeline_v1('x')"), ["5-6 คิว"]); // online never sets the level

// ── sign-up and playing-site ID
const apply = (a, t = ON) => db.query("insert into gt_web_applications(tournament_id,division_id,full_name,athlete_id) values ($1,$2,'P',$3)", [t, id(11), a]);
await as(null); await assert.rejects(apply(A(1)), /LOGIN_REQUIRED/); await apply(A(2), OPEN); // on-site unchanged
await as(U(1)); await assert.rejects(apply(A(2)), /OWN_PROFILE_REQUIRED/);
const handle = (h) => one("select gt_my_set_event_handle_v1($1,$2)", [ON, h]);
assert.equal((await handle("one")).error, "NOT_REGISTERED"); await apply(A(1));
assert.equal((await handle("<b>")).error, "HANDLE"); assert.equal((await handle(" one ")).handle, "one"); assert.equal((await handle("two")).error, "LOCKED");
await as(U(2)); await apply(A(2)); assert.equal((await handle("ONE")).error, "TAKEN"); await handle("two");
await as(ORG);
const fix = (h, why) => one("select gt_staff_set_event_handle_v1($1,$2,$3,$4)", [ON, A(2), h, why]);
assert.equal((await fix("two2", "")).error, "REASON_REQUIRED"); assert.equal((await fix("two2", "พิมพ์ผิด")).ok, true);

// ── players' results
for (const [n, b, w] of [[51, 1, 2], [52, 3, 4]]) await db.query("insert into gt_matches(id,tournament_id,division_id,round_number,board_number,black_athlete_id,white_athlete_id) values ($1,$2,$3,1,$4,$5,$6)", [id(n), ON, id(11), n - 50, A(b), A(w)]);
await db.query("insert into gt_matches(id,tournament_id,division_id,round_number,board_number,black_athlete_id,white_athlete_id) values ($1,$2,$3,1,1,$4,$5)", [id(53), OPEN, id(21), A(1), A(2)]);
assert.equal((await fix("three", "พิมพ์ผิด")).error, "LOCKED");
const report = (m, won, url = null) => one("select gt_my_report_result_v1($1,$2,$3)", [id(m), won, url]);
const m51 = () => q("select state,winner_athlete_id,result_code from gt_matches where id=$1", [id(51)]).then((r) => r[0]);
const live = () => one("select gt_public_live_status_v1($1)->'rows'->0", [ON]);
assert.deepEqual((await live()).pending_boards, [1, 2]);
await as(null); assert.equal((await report(51, true)).error, "LOGIN_REQUIRED");
await as(U(3)); assert.equal((await report(51, true)).error, "NOT_YOUR_MATCH");
await as(U(1)); assert.equal((await report(53, true)).error, "NOT_ONLINE"); assert.equal((await report(51, true, "https://evil.example/game/1")).error, "GAME_URL");
assert.equal((await report(51, true, "https://online-go.com/game/123?x=1")).status, "waiting_review");
assert.deepEqual(await m51(), { state: "submitted", winner_athlete_id: null, result_code: null }); // nothing unchecked is public
let l = await live(); assert.deepEqual([l.reported, l.review, l.pending, l.pending_boards], [1, 1, 1, [2]]);
await as(U(2)); await report(51, true);
await assert.rejects(one("select gt_staff_match_reports_v1($1)", [id(11)]), /STAFF_ONLY/);
await as(PAIR); let reps = await one("select gt_staff_match_reports_v1($1)", [id(11)]); assert.deepEqual([reps[0].agreement, reps[0].claim], ["conflict", null]);
assert.equal((await one("select gt_staff_return_report_v1($1,'ตรวจอีกครั้ง')", [id(51)])).ok, true); assert.equal((await m51()).state, "pending");
await as(U(2)); let mine = (await one("select gt_my_online_matches_v1($1)", [ON]))[0]; assert.deepEqual([mine.my_colour, mine.opponent.handle, mine.my_report.returned, mine.can_report], ["white", "one", true, true]);
await report(51, false, "https://online-go.com/game/123"); await as(U(1)); await report(51, true);
await db.query("insert into gt_referee_access values (1,$1,'ref')", [ON]);
assert.equal((await one("select gt_referee_match_reports_v1('good','1',$1)", [id(11)])).reports[0].agreement, "agreed");
assert.equal((await one("select gt_referee_match_reports_v1('good','1',$1)", [id(21)])).error, "NOT_THIS_EVENT"); assert.equal((await one("select gt_referee_match_reports_v1('bad','1',$1)", [id(11)])).error, "LINK_INVALID");
const fp = () => one("select gt_division_live_v1($1)", [id(11)]); const f0 = await fp();
assert.equal((await one("select gt_my_set_room_v1($1,'https://online-go.com/game/view/55')", [id(51)])).room_url, "https://online-go.com/game/55"); assert.notEqual(await fp(), f0);
const pub = () => one("select gt_public_online_matches_v1($1)", [id(11)]);
assert.deepEqual((await pub())[id(51)], { platform: "ogs", black_handle: "one", white_handle: "two2", room_url: "https://online-go.com/game/55", record_url: null });
await as(PAIR); await db.query("select gt_staff_record_result_v1($1,'black_win',null)", [id(51)]); // existing confirm step
assert.equal((await pub())[id(51)].record_url, "https://online-go.com/game/123"); assert.equal((await m51()).winner_athlete_id, A(1));
await as(U(1)); assert.equal((await report(51, false)).error, "ALREADY_CONFIRMED");
await db.query("update gt_tournaments set results_open_at = now() + interval '1 day' where id=$1", [ON]); await as(U(3)); assert.equal((await report(52, true)).error, "RESULTS_NOT_OPEN");
await as(ORG); assert.equal((await set(ON, { venue_type: "onsite", entry_type: "open", confirm: true })).error, "RESULTS_EXIST"); // can't turn online results into rated ones

// ── public API and direct access
await as(null); await db.exec("set role anon");
const badge = await one("select gt_public_event_policy_v1($1)", [[ON, CLUB, NEW]]); assert.deepEqual([badge[ON].elo.event.status, badge[CLUB].elo.event.status, badge[NEW].elo.event.status], ["non_rated", "non_rated", "unconfirmed"]);
assert.deepEqual(await one("select gt_public_online_events_v1()"), { tournaments: [ON], history_events: ["x:online"] });
for (const t of ["gt_event_policy_v1", "gt_division_elo_v1", "gt_event_handles_v1", "gt_match_links_v1", "gt_match_reports_v1"]) await assert.rejects(db.query(`select * from ${t}`), /permission denied/);
for (const f of [`gt_my_report_result_v1('${id(51)}',true,null)`, `gt_staff_set_event_policy_v1('${ON}','{}')`, `gt_admin_decide_elo_request_v1('${ON}',true,'xxxxx')`, `gt_staff_match_reports_v1('${id(11)}')`, `gt_admin_set_elo_approver_v1('${HELP}',true)`, `gt_staff_return_report_v1('${id(51)}','')`]) await assert.rejects(db.query(`select ${f}`), /permission denied/);
await db.exec("reset role"); await db.exec("set role authenticated");
for (const t of ["gt_event_policy_v1", "gt_match_reports_v1", "gt_event_handles_v1"]) await assert.rejects(db.query(`insert into ${t} default values`), /permission denied/);
await db.exec("reset role");

// ── rollback leaves the old functions exactly as they were
await as(null); await db.exec(file("gt_online_center_v1_rollback.sql"));
assert.equal(JSON.stringify(await defs()), d0); assert.equal(await scores(await replay()).then(Boolean), true);
assert.equal((await m51()).state, "verified");
console.log("online center database: all checks passed"); process.exit(0);
