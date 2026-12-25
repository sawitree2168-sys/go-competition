import test from "node:test";
import assert from "node:assert/strict";
import { levelFor, progressFor, glowFor, SUPPORTER_LEVELS } from "./supporters.mjs";
test("levels start exactly at each threshold", () => {
  assert.equal(levelFor(99), null);
  for (const l of SUPPORTER_LEVELS) { assert.equal(levelFor(l.min).n, l.n); assert.equal(levelFor(l.min - 1)?.n ?? 0, l.n - 1); }
});
test("progress to the next level", () => {
  assert.deepEqual((({ left, percent }) => ({ left, percent }))(progressFor(850)), { left: 150, percent: 85 });
  assert.equal(progressFor(1150).level.n, 4);
  assert.equal(progressFor(25000).next, null);
});
test("light grows with level", () => { const w = (n) => Number(/, 0 0 (\d+)px/.exec(glowFor(n))[1]); for (let n = 2; n < 9; n++) assert.ok(w(n) > w(n - 1)); });
