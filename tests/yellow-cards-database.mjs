// Runs supabase-migrations/gt_yellow_cards_v1.sql (and its rollback) on an in-memory Postgres with stub tables.
//   node tests/yellow-cards-database.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
await db.exec(`
create role anon; create role authenticated; create schema gt_private; create schema auth;
create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('t.uid', true), '')::uuid $$;
create table gt_tournaments(id uuid primary key, pairing_preview boolean default false, results_open_at timestamptz);
create table gt_divisions(id uuid primary key, tournament_id uuid);
create table gt_athletes(id uuid primary key);
create table gt_matches(id uuid primary key, tournament_id uuid, division_id uuid, pool_label text, round_number int, black_athlete_id uuid, white_athlete_id uuid, state text default 'pending', result_code text);
create table gt_match_audit_v1(id bigint generated always as identity, match_id uuid, division_id uuid, action text, before jsonb, after jsonb, actor uuid, actor_label text, created_at timestamptz default now());
create table gt_referee_access(tournament_id uuid, referee_name text, token text);
create function gt_private.referee_check(p_token text, p_code text, out acc gt_referee_access, out err text) returns record language plpgsql as $$ begin select * into acc from gt_referee_access where token = p_token; if not found then err := 'LINK_INVALID'; end if; end $$;
create function gt_private.results_locked_v1(p uuid) returns boolean language sql as $$ select coalesce((select results_open_at > now() from gt_tournaments where id = p), false) $$;
create function gt_can_manage_tournament_v1(p uuid) returns boolean language sql as $$ select coalesce(auth.uid() = '${id(9)}', false) and p = '${id(1)}' $$;
create function gt_require_tournament_staff_v1(p uuid) returns uuid language plpgsql stable as $$ begin if p is null or not gt_can_manage_tournament_v1(p) then raise exception 'STAFF_ONLY'; end if; return auth.uid(); end $$;
create function gt_referee_board_v1(p_token text, p_code text, p_division uuid) returns jsonb language plpgsql as $$ begin return jsonb_build_object('ok', true, 'tables', coalesce((select jsonb_agg(m.id) from gt_matches m), '[]'::jsonb)); end $$;
create function gt_staff_match_log_v1(p_division uuid) returns jsonb language plpgsql as $$ begin return jsonb_build_object('ok', true, 'matches', coalesce((select jsonb_agg(m.id) from gt_matches m), '[]'::jsonb)); end $$;
insert into gt_tournaments(id) values ('${id(1)}'), ('${id(2)}');
insert into gt_divisions values ('${id(11)}', '${id(1)}'), ('${id(12)}', '${id(1)}');
insert into gt_athletes select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid from generate_series(21, 24) n;
insert into gt_referee_access values ('${id(1)}', 'สมชาย', 'ref'), ('${id(2)}', 'คนอื่น', 'other');`);
const file = (f) => readFileSync(new URL(`../supabase-migrations/${f}`, import.meta.url), "utf8");
await db.exec(file("gt_yellow_cards_v1.sql")); await db.exec(file("gt_yellow_cards_v1.sql")); // safe to run twice

const one = async (q, a = []) => (await db.query(q, a)).rows[0]?.v;
const match = (n, round, black, white, div = 11) => db.query("insert into gt_matches(id,tournament_id,division_id,round_number,black_athlete_id,white_athlete_id) values ($1,$2,$3,$4,$5,$6)", [id(n), id(1), id(div), round, id(black), id(white)]);
const give = (m, side, seen, reason = "ใช้โทรศัพท์", token = "ref") => one("select gt_referee_yellow_card_v1($1,'1',$2,$3,$4,$5) v", [token, id(m), side, reason, seen]);
const board = async (div = 11) => (await one("select gt_referee_board_v1('ref','1',$1) v", [id(div)])).yellow;
const as = (u) => db.query("select set_config('t.uid', $1, false)", [u ? id(u) : ""]);

await match(31, 1, 21, 22); await match(41, 1, 21, 23, 12);
assert.deepEqual(await board(), { on: false, cards: [] });
assert.equal((await give(31, "black", 0)).error, "CARDS_OFF"); // off by default
await assert.rejects(db.query("select gt_staff_set_yellow_cards_v1($1, true)", [id(1)]), /STAFF_ONLY/);
await as(9); await db.query("select gt_staff_set_yellow_cards_v1($1, true)", [id(1)]); await as(null);

assert.equal((await give(31, "black", 0, "x")).error, "CARD_REASON");
assert.equal((await give(31, "black", 0, "ใช้โทรศัพท์", "other")).error, "NOT_THIS_EVENT");
assert.equal((await give(31, "black", 0)).no, 1);
assert.equal((await give(31, "black", 0)).error, "CARD_STALE"); // double tap
await match(32, 2, 22, 21); // colours swapped: the card follows the athlete, not the seat
assert.equal((await give(31, "black", 1)).error, "CARD_OLD_ROUND");
assert.equal((await give(32, "white", 1, "ส่งเสียงรบกวน")).no, 2);
await match(33, 3, 21, 24);
await db.query("update gt_matches set state='verified', result_code='black_win' where id=$1", [id(33)]);
assert.equal((await give(33, "black", 2)).no, 3);
assert.equal((await give(33, "black", 3)).error, "CARD_MAX");
assert.equal(await one("select result_code v from gt_matches where id=$1", [id(33)]), "black_win"); // results are never touched
assert.deepEqual((await board()).cards.map((c) => [c.no, c.round, c.by]), [[1, 1, "กรรมการ: สมชาย"], [2, 2, "กรรมการ: สมชาย"], [3, 3, "กรรมการ: สมชาย"]]);
assert.deepEqual((await board(12)).cards, []); // another division counts separately

const cards = (await board()).cards;
const undo = (c) => one("select gt_referee_yellow_card_undo_v1('ref','1',$1) v", [c]);
assert.equal((await undo(cards[0].id)).error, "CARD_NOT_LATEST");
assert.equal((await undo(cards[2].id)).ok, true);
assert.equal((await undo(cards[2].id)).error, "CARD_STALE");
assert.equal((await undo(cards[1].id)).error, "CARD_OLD_ROUND"); // earlier round: organiser only
await as(9);
assert.equal((await one("select gt_staff_yellow_card_undo_v1($1) v", [cards[1].id])).ok, true);
assert.equal((await one("select gt_staff_yellow_card_v1($1,'black','ทดสอบ',1) v", [id(33)])).no, 2);
assert.equal((await one("select gt_staff_match_log_v1($1) v", [id(11)])).yellow.cards.length, 2);
await db.query("select gt_staff_set_yellow_cards_v1($1, false)", [id(1)]);
assert.deepEqual(await board(), { on: false, cards: [] }); // hidden, not deleted
await db.query("select gt_staff_set_yellow_cards_v1($1, true)", [id(1)]);
assert.equal((await board()).cards.length, 2);
await db.query("update gt_tournaments set pairing_preview = true"); await db.query("delete from gt_matches");
assert.equal((await board()).cards.length, 0); // clearing test pairings clears test cards
assert.equal(await one("select has_table_privilege('anon','gt_yellow_cards_v1','select') v"), false);
assert.equal(await one("select has_function_privilege('anon','gt_staff_yellow_card_v1(uuid,text,text,integer)','execute') v"), false);
await db.exec(file("gt_yellow_cards_v1_rollback.sql"));
assert.equal((await one("select gt_referee_board_v1('ref','1',$1) v", [id(11)])).yellow, undefined);
console.log("yellow cards: database OK");
