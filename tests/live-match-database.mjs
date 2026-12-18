// Runs supabase-migrations/gt_live_match_status_v1.sql on an in-memory Postgres with stub tables.
//   node tests/live-match-database.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
await db.exec(`
create role anon; create role authenticated; create schema gt_private; create schema auth;
create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('t.uid', true), '')::uuid $$;
create table gt_tournaments(id uuid primary key, published boolean, pairing_preview boolean default false);
create table gt_divisions(id uuid primary key, tournament_id uuid, total_rounds smallint, pool_total_rounds jsonb default '{}');
create table gt_matches(id uuid primary key default gen_random_uuid(), tournament_id uuid, division_id uuid, pool_label text, round_number int, board_number int,
  black_athlete_id uuid, white_athlete_id uuid, winner_athlete_id uuid, state text, result_code text, result_margin text, verified_at timestamptz, created_at timestamptz default now(), black_checkin_at timestamptz, white_checkin_at timestamptz);
create table gt_byes(tournament_id uuid, division_id uuid, pool_label text, round_number int, athlete_id uuid, created_at timestamptz default now());
create table gt_registrations(division_id uuid, athlete_id uuid, registration_status text, pool_label text);
create table gt_announcements(tournament_id uuid, created_at timestamptz);
create table gt_round_clock_v1(division_id uuid, pool text, round int, started_at timestamptz);
create function gt_can_manage_tournament_v1(p uuid) returns boolean language sql as $$ select coalesce(auth.uid() = '${id(9)}', false) $$;
create function gt_require_tournament_staff_v1(p uuid) returns uuid language plpgsql as $$ begin if p is null or not gt_can_manage_tournament_v1(p) then raise exception 'STAFF_ONLY'; end if; return auth.uid(); end $$;
create function gt_private.organizer_area_require_v1() returns void language sql as $$ $$;
insert into gt_tournaments values ('${id(1)}', true, false), ('${id(2)}', false, false), ('${id(3)}', true, true);
insert into gt_divisions values ('${id(11)}', '${id(1)}', 5, '{"A": 4}');`);
const sql = readFileSync(new URL("../supabase-migrations/gt_live_match_status_v1.sql", import.meta.url), "utf8");
await db.exec(sql); await db.exec(sql); // safe to run twice

const status = async (t = 1) => (await db.query("select gt_public_live_status_v1($1) v", [id(t)])).rows[0]?.v ?? null;
const row = async (pool) => (await status()).rows.find((r) => r.pool === pool);
const fp = async () => (await db.query("select gt_division_live_v1($1) v", [id(11)])).rows[0].v;
const as = (u) => db.query("select set_config('t.uid', $1, false)", [u ? id(u) : ""]);
const add = (pool, round, board, state = "pending") => db.query(`insert into gt_matches(tournament_id,division_id,pool_label,round_number,board_number,state,verified_at) values ($1,$2,$3,$4,$5,$6,case when $6='verified' then clock_timestamp() end)`, [id(1), id(11), pool, round, board, state]);

assert.equal(await status(2), null); // unpublished
assert.equal(await status(3), null); // test mode
assert.deepEqual((await status()).rows, []);
for (let i = 1; i <= 4; i++) await add("A", 1, i, "verified");
for (let i = 1; i <= 4; i++) await add("A", 2, i, i === 3 ? "pending" : "verified");
await add("A", 2, 9, "void");
await db.query("insert into gt_byes values ($1,$2,'A',2,$3)", [id(1), id(11), id(50)]);
await add("B", 1, 1); await add("B", 1, 2, "submitted");
let a = await row("A");
assert.deepEqual([a.round, a.planned, a.total, a.reported, a.pending, a.byes, a.pending_board, a.confirmed], [2, 4, 4, 3, 1, 1, 3, false]);
let b = await row("B");
assert.deepEqual([b.round, b.planned, b.total, b.reported, b.review, b.pending], [1, 5, 2, 1, 1, 1]);

// permissions
const confirm = (v = true) => db.query("select gt_staff_confirm_round_v1($1,'A',2,$2) v", [id(11), v]).then((r) => r.rows[0].v);
const save = (p) => db.query("select gt_staff_set_live_settings_v1($1,$2) v", [id(1), p]).then((r) => r.rows[0].v);
await assert.rejects(confirm(), /STAFF_ONLY/); await assert.rejects(save({}), /STAFF_ONLY/);
for (const role of ["anon", "authenticated"]) {
  await db.exec(`set role ${role}`);
  for (const t of ["gt_live_status_settings_v1", "gt_round_confirm_v1"]) await assert.rejects(db.query(`select * from ${t}`), /permission denied/);
  await db.exec("reset role");
}
await db.exec("set role anon"); await assert.rejects(confirm(), /permission denied/); await assert.rejects(save({}), /permission denied/); await db.exec("reset role");

await as(9);
assert.equal((await confirm()).error, "ROUND_NOT_COMPLETE");
await db.query("update gt_matches set state='verified', verified_at=clock_timestamp() where state='pending' and pool_label='A'");
a = await row("A"); assert.deepEqual([a.pending, a.confirmed, a.pending_board], [0, false, null]);
let f = await fp();
assert.equal((await confirm()).ok, true); assert.equal((await row("A")).confirmed, true); assert.notEqual(await fp(), f);
await db.query("update gt_matches set verified_at=clock_timestamp() where pool_label='A' and round_number=2 and board_number=1");
assert.equal((await row("A")).confirmed, false); // corrected afterwards
await confirm(); await confirm(false); assert.equal((await row("A")).confirmed, false);
await add("A", 3, 1); a = await row("A"); assert.deepEqual([a.round, a.reported, a.byes], [3, 0, 0]); // old round cleared

// settings
f = await fp();
assert.equal((await save({ openchat_url: "https://evil.example/x", openchat_enabled: true })).error, "OPENCHAT_URL");
assert.equal((await save({ openchat_enabled: true })).ok, true); assert.equal((await status()).settings.openchat_url, null);
assert.equal((await save({ openchat_enabled: true, openchat_url: "https://line.me/ti/g2/abc", openchat_name: "กลุ่ม", show_table: false })).ok, true);
assert.notEqual(await fp(), f);
let s = await status(); assert.equal(s.settings.openchat_url, "https://line.me/ti/g2/abc"); assert.equal(s.rows.every((r) => r.pending_board === null), true);
await save({ openchat_enabled: false, openchat_url: "https://line.me/ti/g2/abc" }); assert.equal((await status()).settings.openchat_url, null); // hidden link not exposed
await save({ enabled: false }); assert.deepEqual((await status()).rows, []);
console.log("live match database: all checks passed");
process.exit(0);
