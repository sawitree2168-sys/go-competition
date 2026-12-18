import test from "node:test";
import assert from "node:assert/strict";
import { eloBadge, splitOnline } from "./event-policy.mjs";
const p = (event, d = {}) => ({ elo: { event: { status: event }, ...Object.fromEntries(Object.entries(d).map(([k, status]) => [k, { status }])) } });
test("badge never guesses Rated", () => {
  assert.equal(eloBadge(null).status, "unconfirmed"); assert.equal(eloBadge(p("odd")).status, "unconfirmed"); assert.equal(eloBadge(p("rated"), "x").status, "unconfirmed");
  assert.equal(eloBadge(p("rated", { a: "rated" })).status, "rated"); assert.equal(eloBadge(p("pending")).status, "pending");
});
test("divisions that differ are shown one by one", () => {
  const x = p("rated", { a: "rated", b: "non_rated" });
  assert.equal(eloBadge(x).status, "mixed"); assert.equal(eloBadge(x, "b").status, "non_rated");
});
test("online games are split from on-site", () => {
  const r = splitOnline([{ tournament_id: "t1" }, { event_id: "h1" }, { event_id: "h2" }], { tournaments: ["t1"], history_events: ["h1"] });
  assert.deepEqual([r.online.length, r.onsite.length], [2, 1]);
});
