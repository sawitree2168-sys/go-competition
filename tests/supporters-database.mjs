// Runs gt_supporters_v1.sql in a throw-away in-memory database. Never touches the real one.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
const db = new PGlite();
const U = "11111111-1111-4111-8111-111111111111", V = "22222222-2222-4222-8222-222222222222", A = "99999999-9999-4999-8999-999999999999";
await db.exec(`create role anon; create role authenticated; create schema auth; create schema storage; create schema gt_private;
grant usage on schema auth, storage to anon, authenticated;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('t.uid', true), '')::uuid $$;
create function public.gt_is_platform_admin_v1() returns boolean language sql stable as $$ select auth.uid() = '${A}' $$;
create table public.gt_athletes(id uuid primary key, full_name text, claimed_by uuid, go_id text, created_at timestamptz);
create table storage.objects(bucket_id text, name text); alter table storage.objects enable row level security; grant select, insert on storage.objects to authenticated;
create table gt_private.easy_accounts_v1(user_id uuid primary key, using_default boolean not null default true);
insert into public.gt_athletes values ('${U}', 'นักกีฬา ก', '${U}', 'GO1', now());`);
const sql = await readFile(new URL("../supabase-migrations/gt_supporters_v1.sql", import.meta.url), "utf8");
const sql2 = await readFile(new URL("../supabase-migrations/gt_supporters_v2.sql", import.meta.url), "utf8");
const sql4 = await readFile(new URL("../supabase-migrations/gt_supporters_v4.sql", import.meta.url), "utf8");
const sql3 = await readFile(new URL("../supabase-migrations/gt_supporters_v3.sql", import.meta.url), "utf8");
await db.exec("create function gt_private.sync_token_ok_v1(p_token text) returns boolean language sql as $$ select p_token = 'server' $$");
await db.exec(sql); await db.exec(sql2); await db.exec(sql2); await db.exec(sql3); await db.exec(sql3); await db.exec(sql4); await db.exec(sql4); // safe to run twice
const as = async (uid, q, p = []) => { await db.exec(`set t.uid = '${uid ?? ""}'; set role ${uid ? "authenticated" : "anon"}`); try { return (await db.query(q, p)).rows; } finally { await db.exec("reset role"); } };
const no = (p, re) => assert.rejects(p, re);
const slip = (u, n) => `supporter/${u}/${String(n).padStart(8, "0")}-0000-4000-8000-000000000000.png`, qr = "supporter-qr/00000000-0000-4000-8000-000000000000.png";
const put = (uid, name) => as(uid, "insert into storage.objects values ('gt-payment-slips', $1)", [name]);
const send = (uid, amt, n, h = n, name = "ผู้สนับสนุน ก", anon = false) => as(uid, "select gt_supporter_send_v1($1,$2,$3,$4,$5)", [amt, slip(uid, n), String(h).repeat(64).slice(0, 64), name, anon]);
const review = (id, act, amt = null) => as(A, "select gt_supporter_review_v1($1,$2,$3,'')", [id, act, amt]);
const pub = async () => (await as(null, "select gt_supporters_public_v1() r"))[0].r;
const mine = async (u) => (await as(u, "select gt_my_supporter_v1() r"))[0].r;
const admin = async () => (await as(A, "select gt_supporter_admin_v1() r"))[0].r;
const badge = async () => (await as(null, `select gt_supporter_badge_v1('${U}') r`))[0].r;

assert.deepEqual(await pub(), { open: false, supporters: [] });
await put(U, slip(U, 1)); await no(send(U, 300, 1), /ยังไม่เปิดรับ/);
await no(put(U, slip(V, 1)), /row-level security/); await no(put(U, qr), /row-level security/);
await no(as(A, "select gt_supporter_settings_save_v1(true,'')"), /QR/);
await put(A, qr); await no(as(U, "select gt_supporter_settings_save_v1(true,'',$1)", [qr]), /เฉพาะผู้ดูแล/);
await as(A, "select gt_supporter_settings_save_v1(true,'บัญชีทดสอบ',$1)", [qr]);
assert.equal((await mine(U)).qr_path, qr); assert.equal((await mine(U)).display_name, "นักกีฬา ก");
await no(send(U, 0, 1), /จำนวนเงิน/); await no(send(U, 300, 2), /ไม่พบไฟล์/);
await no(as(V, "select gt_supporter_send_v1(300,$1,$2,'ข',false)", [slip(U, 1), "1".repeat(64)]), /ไม่พบไฟล์/);
await send(U, 300, 1); await put(U, slip(U, 2)); await no(send(U, 300, 2, 1), /ส่งมาแล้ว/);
assert.equal((await mine(U)).total, 0); assert.equal(await badge(), null); assert.equal((await pub()).supporters.length, 0);
let g = (await admin()).gifts[0];
await no(as(U, "select gt_supporter_review_v1($1,'confirm',300,'')", [g.id]), /เฉพาะผู้ดูแล/); await no(as(U, "select gt_supporter_admin_v1()"), /เฉพาะผู้ดูแล/);
await no(as(null, "select gt_supporter_admin_v1()"), /permission denied/); await no(as(U, "select * from gt_supporter_gifts_v1"), /permission denied/);
await no(review(g.id, "confirm"), /ยอดที่เงินเข้า/); await review(g.id, "confirm", 850); await no(review(g.id, "confirm", 850), /เปลี่ยนแปลงแล้ว/);
assert.equal((await mine(U)).total, 850); assert.equal(await badge(), 3);
assert.deepEqual((await pub()).supporters, [{ name: "ผู้สนับสนุน ก", level: 3 }]);
await send(U, 300, 2); g = (await admin()).gifts[0]; await review(g.id, "confirm", 300); assert.equal(await badge(), 4);
await review(g.id, "undo"); assert.equal(await badge(), 3); await review(g.id, "reject"); assert.equal((await mine(U)).total, 850);
await as(U, "select gt_supporter_set_name_v1('ผู้สนับสนุน ก', true)"); assert.equal(await badge(), null); assert.equal((await pub()).supporters[0].name, "ไม่ประสงค์ออกนาม");
await put(V, slip(V, 3)); await send(V, 100, 3, 1, "ข"); assert.equal((await admin()).gifts[0].same_slip, true);
assert.deepEqual((await as(V, "select name from storage.objects order by 1")).map((r) => r.name), [qr, slip(V, 3)].sort());
// slip privacy: own slip yes, others never, and nothing while the shared default password is in use
await as(U, "select gt_supporter_set_name_v1('ผู้สนับสนุน ก', false)");
assert.equal((await as(null, "select gt_supporter_badge_by_go_v1('go1 ') r"))[0].r, 3);
const seen = async (u) => (await as(u, "select name from storage.objects where name like 'supporter/%'")).map((r) => r.name);
assert.ok((await mine(U)).gifts[0].slip_path.startsWith(`supporter/${U}/`)); assert.ok((await seen(U)).length > 0 && (await seen(U)).every((n) => n.includes(U)));
await no(as(null, "select name from storage.objects"), /permission denied/);
await db.query("insert into gt_private.easy_accounts_v1 values ($1, true)", [U]);
assert.deepEqual(await seen(U), []); const m = await mine(U); assert.equal(m.locked, true); assert.deepEqual(m.gifts, []); assert.equal(m.total, 0); assert.equal(m.qr_path, null);
await put(U, slip(U, 7)); await no(send(U, 100, 7), /ตั้งรหัสผ่าน/); assert.equal(await badge(), 3);
await db.query("insert into gt_private.easy_accounts_v1 values ($1, true)", [A]);
await no(admin(), /รหัสเริ่มต้น/); await no(as(A, "select gt_supporter_settings_save_v1(true,'x')"), /รหัสเริ่มต้น/); await no(review(g.id, "undo"), /รหัสเริ่มต้น/);
await db.exec("create policy old_wide on storage.objects for select to authenticated using (auth.uid() = '" + A + "')"); assert.deepEqual(await seen(A), []);
await db.query("update gt_private.easy_accounts_v1 set using_default = false"); assert.ok((await seen(A)).length > 2); assert.ok((await seen(U)).length > 0); await send(U, 100, 7);
// automatic checking
const W = "33333333-3333-4333-8333-333333333333";
const claim = async (u, id, tok = "server") => (await as(u, "select gt_supporter_auto_claim_v1($1,$2) r", [tok, id]))[0].r;
const result = async (u, id, p, tok = "server") => (await as(u, "select gt_supporter_auto_result_v1($1,$2,$3) r", [tok, id, p]))[0].r;
const fresh = async (n) => { await put(W, slip(W, n)); return (await send(W, 300, n, n % 10, "ค"))[0].gt_supporter_send_v1.id; };
const ok = (ref, amount, more = {}) => ({ code: "ok", ref, amount, at: new Date().toISOString(), matched: true, ...more });
let a = await fresh(31);
assert.equal(await claim(W, a), null); // switched off
await no(as(W, "select gt_supporter_set_auto_v1(true)"), /เฉพาะผู้ดูแล/); await as(A, "select gt_supporter_set_auto_v1(true)");
await no(claim(W, a, "guess"), /not allowed/); await no(result(W, a, ok("R1", 5000), "guess"), /not allowed/); await no(claim(null, a), /permission denied/);
assert.equal(await claim(V, a), null); assert.equal((await result(W, a, ok("R0", 9))).status, "pending"); // someone else; and no result without a claim
assert.ok(await claim(W, a)); assert.equal(await claim(W, a), null); // one check a minute
assert.equal((await result(W, a, ok("R1", 499.75))).status, "confirmed"); assert.equal((await mine(W)).total, 499); // real amount, not the 300 typed in
let b = await fresh(32); await claim(W, b); let x = await result(W, b, ok("R1", 499)); assert.equal(x.status, "rejected"); assert.match(x.note, /เคยใช้/);
b = await fresh(39); await claim(W, b); assert.equal((await result(W, b, { code: "quota" })).status, "pending"); assert.equal((await result(W, b, { code: "dup", ref: "NEW" })).status, "pending"); assert.equal((await result(W, b, { code: "dup", ref: "R1" })).status, "rejected");
b = await fresh(33); await claim(W, b); assert.equal((await result(W, b, ok("R2", 500, { matched: false }))).status, "rejected");
b = await fresh(34); await claim(W, b); assert.equal((await result(W, b, ok("R3", 500, { at: "2026-01-01T00:00:00Z" }))).status, "pending"); assert.match((await admin()).gifts.find((y) => y.id === b).auto_result, /3 วัน/);
b = await fresh(35); await claim(W, b); assert.equal((await result(W, b, { code: "error" })).status, "pending"); assert.equal((await result(W, b, { code: "not_found" })).status, "rejected");
assert.equal((await mine(W)).total, 499); assert.equal((await admin()).gifts.find((y) => y.id === a).by_system, true);
await review(a, "undo"); await db.exec("update gt_supporter_gifts_v1 set auto_checked_at = null"); assert.equal(await claim(W, a), null); assert.equal((await mine(W)).total, 0);
for (const n of [36]) { b = await fresh(n); await review(b, "reject"); }
await db.exec("insert into gt_supporter_gifts_v1(user_id,amount,slip_path,slip_hash,status) select '" + W + "',1,'x'||i,repeat('e',64),'rejected' from generate_series(1,3) i");
await put(W, slip(W, 38)); await no(send(W, 300, 38, 8), /10 ครั้ง/);
for (const [t, n] of [[99,0],[100,1],[299,1],[300,2],[500,3],[1000,4],[3000,5],[5000,6],[10000,7],[19999,7],[20000,8]]) assert.equal((await db.query("select gt_private.supporter_level_v1($1) n", [t])).rows[0].n, n);
console.log("supporters database: all checks passed");
