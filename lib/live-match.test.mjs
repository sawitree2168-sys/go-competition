import test from "node:test";
import assert from "node:assert/strict";
import { liveMessage, livePercent, openChatUrl, DEFAULT_REMINDER } from "./live-match.mjs";

const now = Date.parse("2026-12-18T05:00:00Z");
const opt = { now, eventDate: "2026-12-18" };
const row = (o = {}) => ({ round: 3, planned: 5, total: 20, reported: 10, review: 0, pending: 10, pending_board: null, started: false, confirmed: false, published_at: "2026-12-18T03:00:00Z", ...o });
const state = (o, s) => liveMessage(row(o), s, opt);

test("before the event", () => {
  assert.equal(liveMessage(null, undefined, opt).state, "not_started");
  assert.equal(liveMessage(row({ round: 1, reported: 0, pending: 20 }), undefined, { now, eventDate: "2026-12-19" }).state, "not_started");
});
test("new round, then playing", () => {
  const fresh = { reported: 0, pending: 20, published_at: "2026-12-18T04:55:00Z" };
  assert.match(state(fresh).text, /ประกาศผลจับคู่รอบที่ 3 เรียบร้อยแล้ว/);
  assert.equal(state({ ...fresh, started: true }).state, "playing");
  assert.equal(state(fresh, { notify_new_round: false }).state, "playing");
  assert.equal(state({ reported: 0, pending: 20 }).state, "playing");
});
test("3, 2, 1 left, each with its own switch", () => {
  assert.equal(state({ reported: 16, pending: 4 }).state, "playing");
  assert.match(state({ reported: 17, pending: 3 }).text, /เหลืออีก 3 คู่/);
  assert.match(state({ reported: 18, pending: 2 }).text, /เหลืออีก 2 คู่/);
  const one = state({ reported: 19, pending: 1, pending_board: 7 });
  assert.equal(one.text, "ขณะนี้รอผลการแข่งขันโต๊ะที่ 7");
  assert.equal(one.note, DEFAULT_REMINDER);
  assert.doesNotMatch(state({ reported: 19, pending: 1, pending_board: 7 }, { show_table: false }).text, /7/);
  for (const n of [1, 2, 3]) assert.equal(state({ reported: 20 - n, pending: n }, { [`notify_${n}`]: false }).state, "playing");
  assert.equal(state({ total: 3, reported: 0, pending: 3 }).state, "playing"); // small round just started
});
test("all reported is separate from confirmed; last round is finished", () => {
  const all = { reported: 20, pending: 0 };
  assert.equal(state(all).state, "all_reported");
  assert.equal(state({ ...all, confirmed: true }).state, "confirmed");
  assert.equal(state({ ...all, review: 1, confirmed: true, round: 5 }).state, "all_reported");
  assert.equal(state({ ...all, round: 5 }).state, "finished");
  assert.equal(liveMessage(row(all), undefined, { now, eventDate: "2026-12-05" }).state, "finished");
});
test("percent never shows 100 early", () => {
  assert.equal(livePercent({ total: 20, reported: 19 }), 95);
  assert.equal(livePercent({ total: 300, reported: 299 }), 99);
  assert.equal(livePercent({ total: 0, reported: 0 }), 100);
});
test("messages off; only LINE links", () => {
  assert.equal(state({}, { show_message: false }).text, null);
  assert.ok(openChatUrl("https://line.me/ti/g2/abc?utm_source=invitation"));
  for (const bad of ["javascript:alert(1)", "http://line.me/x", "https://line.me.evil.com/x", "https://evil.com/line.me/", ""]) assert.equal(openChatUrl(bad), null);
});
test("online events name the tables and ask for results on the site", () => {
  const r = row({ reported: 18, pending: 2, pending_boards: [3, 7] });
  const on = liveMessage(r, undefined, { ...opt, online: true });
  assert.equal(on.text, "ขณะนี้รอแจ้งผลโต๊ะที่ 3 และ 7");
  assert.match(on.note, /ผ่านเว็บไซต์/);
  assert.match(liveMessage(r, undefined, opt).text, /เหลืออีก 2 คู่/); // on-site unchanged
  assert.match(liveMessage(r, { show_table: false }, { ...opt, online: true }).text, /เหลืออีก 2 คู่/);
});
